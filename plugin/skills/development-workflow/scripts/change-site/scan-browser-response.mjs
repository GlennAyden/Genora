import {analyze} from './scan-test-signals.mjs'
import {templatePath} from './scan-request-path.mjs'

// A test that waits for a specific HTTP response can be a rerun candidate.
// No literal arguments, user data, hosts, query strings or fixture values are
// returned. The caller must still match the method and route to one operation.
const routeShape=/^\/api(?:\/(?:[a-z][a-z0-9_-]{0,47}|:id)){1,12}$/
const unsafe=/(?:password|bearer|secret|token|credential|private[-_]?key)/i
const routeLiteral=/^["\x60]\s*["\x60]/
function predicate({body,code,literals,pairs},open,fragments){
 const close=pairs.get(open)
 if(!close||close-open>1536)return
 const args=code.slice(open+1,close)
 const head=/^\s*(?:\(\s*([\w$]+)\s*\)|([\w$]+))\s*=>\s*([\w$]+)\.url\(\)\s*(?:\.endsWith\(\s*|===\s*(?:origin\s*\+\s*)?)/.exec(args)
 if(!head||(head[1]||head[2])!==head[3])return
 const suffix=head[0].includes('.endsWith('),literal=routeLiteral.exec(args.slice(head[0].length))
 if(!literal)return
 const at=open+1+head[0].length
 let route=literals.get(at)
 if(route===undefined&&code[at]==='\x60')route=templatePath(body.slice(at+1,at+literal[0].length-1))?.route
 if(!route)return
 const rest=args.slice(head[0].length+literal[0].length)
 const tail=/^\s*(?:\+\s*([\w$]+)\s*)?(\)?)\s*&&\s*([\w$]+)\.request\(\)\.method\(\)\s*===\s*("\s*")\s*,?\s*$/.exec(rest)
 if(!tail||!!tail[2]!==suffix||tail[3]!==head[3])return
 if(tail[1]){
  const fragment=fragments.get(tail[1])
  if(!fragment||route.includes(':id')||tail[1]===head[3])return
  route+=fragment
 }
 const method=literals.get(close-rest.length+rest.indexOf('"'))
 if(!/^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)||!routeShape.test(route)||unsafe.test(route))return
 return {route,method}
}

const wait=/^const\s+([\w$]+)\s*=\s*(await\s+)?page\.waitForResponse\s*\(/
const alias=/^const\s+([\w$]+)\s*=\s*await\s+([\w$]+)\s*;/
const fragment=/^const\s+([\w$]+)\s*=\s*("\s*")\s*\+\s*[\w$]+\s*;/
const assertion=/^expect\s*\(\s*(?:\(\s*await\s+([\w$]+)\s*\)|([\w$]+))\s*\.\s*(ok|status)\(\)\s*(?:,\s*await\s+([\w$]+)\.text\(\)\s*)?\)\s*\.to(?:Be|Equal|StrictEqual)\(\s*(true|false|[1-5]\d\d)\s*\)/
const step=/^(?:await\s+)?test\.step\(\s*["\x60]\s*["\x60]\s*,\s*async\s*\(\s*\)\s*=>\s*\{/
const fixture=/^["\x60]\s*["\x60]\s*,\s*async\s*\(\s*\{\s*([\w$,\s]+)\}\s*\)\s*=>\s*\{/

// Keep only unambiguous immutable bindings in one test. A block may inherit
// an outer path fragment, never a result from a sibling callback or test.
function conflicts(slice){
 const seen=new Set(),blocked=new Set()
 for(const m of slice.matchAll(/\b(const|let|var|class|function)\s+([\w$]+|\{[^{}]{1,360}\})/g)){
  for(const name of m[2].match(/[\w$]+/g)||[]){
   if(m[1]!=='const'||seen.has(name)||m[2]!==name)blocked.add(name)
   seen.add(name)
  }
 }
 for(const m of slice.matchAll(/(?<![.\w$])([\w$]+)\s*=(?![=>])/g)){
  if(!/\bconst\s*$/.test(slice.slice(Math.max(0,m.index-48),m.index)))blocked.add(m[1])
 }
 for(const special of ['page','expect','origin'])if(seen.has(special))blocked.add(special)
 return blocked
}

export function browserResponses(path,body,limits={}){
 if(!body.includes('waitForResponse')||!body.includes('expect')||body.includes('\0')||!/\.[cm]?[jt]sx?$/i.test(path))return []
 const parsed=analyze(body),{code,tests,pairs,literals,bindings}=parsed
 if(bindings.some(b=>['test','expect'].includes(b.name)&&(b.original!==b.name||!/^@playwright\/test$|(?:^|\/)(?:browser-)?fixtures?$/.test(b.spec))))return []
 const rows=[]
 let last=0,cursor=0,line=1
 function lineOf(at){
  for(;cursor<at;cursor++)if(code[cursor]==='\n')line++
  return line
 }
 for(const test of tests){
  if(test.start<last||test.skip)continue
  last=test.end
  const title=fixture.exec(code.slice(test.start,Math.min(test.start+2048,test.end)))
  if(!title||!title[1].split(',').some(name=>name.trim()==='page'))continue
  const block=test.start+title[0].length-1
  if(!pairs.has(block)||pairs.get(block)>=test.end)continue
  const blocked=conflicts(code.slice(block,test.end))
  if(blocked.has('page')||blocked.has('expect')||blocked.has('origin'))continue
  function visit(open,fragments,depth){
   const end=pairs.get(open),pending=new Map(),ready=new Map()
   if(depth>8||!end||end>test.end)return
   for(let i=open+1;i<end;i++){
    if(limits.truncated)return
    if(pairs.has(i)){i=pairs.get(i);continue}
    if(!'cate'.includes(code[i])||/[\w$.]/.test(code[i-1]))continue
    const text=code.slice(i,Math.min(i+1536,end))
    const group=/^try\s*\{/.exec(text)||step.exec(text)
    if(group){
     const child=i+group[0].length-1
     visit(child,new Map(fragments),depth+1)
     i=pairs.get(child)??end
     continue
    }
    const head=wait.exec(text)
    if(head&&!blocked.has(head[1])){
     const left=i+head[0].length-1,right=pairs.get(left)
     if(!right||right>end||!/^[ \t]*(?:;|\r?\n|$)/.test(code.slice(right+1,end)))continue
     const request=predicate({...parsed,body},left,fragments)
     if(request)(head[2]?ready:pending).set(head[1],{...request,line:test.line,callLine:lineOf(i),basis:'browser response'})
     continue
    }
    const part=fragment.exec(text)
    if(part&&!blocked.has(part[1])){
     const prefix=literals.get(i+part[0].indexOf('"'))
     if(/^\/[a-z][a-z0-9_-]{0,47}\/$/.test(prefix||''))fragments.set(part[1],prefix+':id')
     continue
    }
    const resolved=alias.exec(text)
    if(resolved&&!blocked.has(resolved[1])&&pending.has(resolved[2]))ready.set(resolved[1],pending.get(resolved[2]))
    const check=assertion.exec(text)
    if(!check||check[4]&&check[4]!==check[2]||(check[3]==='status')!==/^\d/.test(check[5]))continue
    const ref=check[1]?pending.get(check[1]):ready.get(check[2])
    if(!ref)continue
    if(rows.length>=64){limits.truncated=true;return}
    rows.push({...ref,assertionLine:lineOf(i)})
   }
  }
  visit(block,new Map(),0)
  if(limits.truncated)break
 }
 return rows
}
