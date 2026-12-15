import {testBindings,returningHelpers,localReturns,renderContext} from './scan-test-context.mjs'

// Static JS/TS observations only. Never evaluate test tables, render generated
// titles or include literals or expressions from the project in a report.
export function scriptCode(source,keep,mask){
 if(source.includes('\0'))throw Error('Binary file')
 // A JSX prop followed by } /> can precede a closing tag on this line.
 // Neither slash delimits a regex. Keep ordinary />.../ patterns masked.
 return source.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|(?<=(?:[(=:,!?&|;\[{}]|\breturn|\bthrow|=>)\s{0,32})\/(?![*/]|(?<=\}\s{0,32}\/)>)(?:\\[^\r\n]|\[(?:\\[^\r\n]|[^\]\\\r\n])*\]|[^\\/\[\r\n])+\/[dgimsuvy]*|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|\x60(?:\\[\s\S]|[^\x60\\])*(?:\x60|$)/g,
  mask||(token=>keep.test(token)?token:token.startsWith('/')?' ':'""'))
}

const script=/\.[cm]?[jt]sx?$/i
function* namedImports(code,literals){
 for(const m of code.matchAll(/\bimport\s+(?!type\b)([^;'"()\x60]{1,2048}?)\s+from\s*"/g)){
  const spec=literals.get(m.index+m[0].length-1)
  if(!spec)continue
  const head=m[1].trim()
  let named=false
  for(const part of head.split(',')){
   named||=part.includes('{')
   const token=part.replace(/[{}]/g,'').trim()
   if(!token||/^type\s/.test(token))continue
   const names=token.split(/\s+as\s+/)
   if(/^[\w$]+$/.test(names.at(-1)))yield {spec,name:names.at(-1),original:!named&&names[0]!=='*'?'default':names[0]}
  }
 }
}
export function analyze(source){
 const literals=new Map()
 const code=scriptCode(source,null,(token,start)=>{
  if(token.startsWith('/'))return token.replace(/[^\r\n]/g,' ')
  const value=token.slice(1,-1)
  if(token.length>1&&token.at(-1)===token[0]&&!(token.startsWith('\x60')&&/\$\{/.test(value))&&!/\\[^'"\\\x60]/.test(value))
   literals.set(start,value.replace(/\\(['"\\\x60])/g,'$1'))
  return token.replace(/[^\r\n]/g,' ').replace(/^ | $/g,token[0]==='\x60'?'\x60':'"')
 })
 const pairs=new Map(),stack=[],closing={'(':')','[':']','{':'}'}
 for(let i=0;i<code.length;i++){
  if(closing[code[i]])stack.push(i)
  else if(stack.length&&closing[code[stack.at(-1)]]===code[i])pairs.set(stack.pop(),i)
 }
 const tests=[],bindings=[...namedImports(code,literals)]
 const runners=new Set(['test','it','specify'])
 for(const {spec,name,original} of bindings)
  if(/^(?:node:test|vitest|@jest\/globals|@playwright\/test)$/.test(spec)&&/^(?:test|it|specify)$/.test(original))runners.add(name)
 const loops=loopTables(code,pairs),scopes=[]
 const calls=code.matchAll(/(?:^|[;{}]|(?<=\)))[ \t]*(?:await\s+)?([\w$]+)(?:\.(?:skip|only|todo|concurrent|sequential))*(\.each\b)?(?:<[^;\r\n]{1,128}>)?\s*(?=[(\x60])/gm)
 let line=1,cursor=0,loopDepth=0
 for(const match of calls){
  if(!runners.has(match[1]))continue
  const boundary=/^[;{}]/.test(match[0])
  const single=!boundary&&loops.get(match.index+match[0].search(/\S/))
  if(!boundary&&code[match.index-1]===')'&&!single)continue
  let open=match.index+match[0].length,rows
  if(match[2]){
   if(code[open]==='('){
    const end=pairs.get(open)
    if(!end)continue
    rows=tableRows(code,pairs,open,end)
    open=end+1
   }else{
    open=code.indexOf('\x60',open+1)+1
    if(!open)continue
    rows=null // tagged template interpolation may be generated at runtime
   }
   while(/\s/.test(code[open]))open++
  }
  if(code[open]!=='('||!pairs.has(open))continue
  let start=open+1
  while(/\s/.test(code[start]))start++
  for(;cursor<start;cursor++){
   if(code[cursor]==='\n')line++
   if(code[cursor]==='{'){
    scopes.push(cursor)
    if(loops.has(cursor))loopDepth++
   }
   if(code[cursor]==='}'&&loops.has(scopes.pop()))loopDepth--
  }
  let title=literals.get(start)?.trim()
  let after=start+1
  if(title)after=code.indexOf(code[start],after)+1
  while(/\s/.test(code[after]))after++
  // Playwright test.skip(condition, reason) and test.skip() are runtime
  // annotations. A titled skipped test (including test.skip.each) is a case.
  if(/\.skip\b/.test(match[0])&&rows===undefined&&!title){
   const args=code.slice(start,pairs.get(open))
   if(!/=>|\bfunction\b/.test(args)||tests.at(-1)?.end>open)continue
  }
  // Only a declaration directly inside a loop is repeated. A loop in
  // the assertion callback does not parameterize the surrounding test.
  const loop=single||loops.get(scopes.at(-1))
  if(loop)rows=rows!==undefined||loopDepth>(single?0:1)?null:loop.rows
  // Only the exact, simple template may identify the declaration. Do not
  // evaluate expressions, enumerate titles, or expose any data row.
  let boundTemplate=false
  if(loop&&rows>0&&!title&&code[start]==='\x60'){
   const end=code.indexOf('\x60',start+1)
   if(end>start&&end-start<=512&&/^\s*,/.test(code.slice(end+1,end+65))){
    const raw=source.slice(start+1,end).trim()
    const refs=[...raw.matchAll(/\$\{([A-Za-z_$][\w$]*)\}/g)]
    if(refs.length&&refs.every(m=>loop.names.includes(m[1]))&&
       !/[\\\x60\r\n{}]/.test(raw.replace(/\$\{[\w$]+\}/g,''))){
     title=raw
     after=end+1
     while(/\s/.test(code[after]))after++
     boundTemplate=true
    }
   }
  }
  tests.push({start,line,rows,...(boundTemplate?{boundTemplate}:{}),end:pairs.get(open),skip:/\.(?:skip|todo)\b/.test(match[0]),
   name:title&&[',',')'].includes(code[after])?title:undefined})
 }
 return {code,pairs,literals,tests,bindings}
}

// Match a declaration binding and the boundary of its iterable without
// evaluating names, array members, template titles or user code.
function loopTables(code,pairs){
 const loops=new Map()
 const skip=i=>{while(/\s/.test(code[i]))i++;return i}
 for(const match of code.matchAll(/\bfor\s*\(\s*(?:const|let|var)\b\s*/g)){
  const end=pairs.get(code.indexOf('(',match.index))
  if(!end)continue
  let i=match.index+match[0].length
  const binding=i
  if(code[i]==='['||code[i]==='{')i=(pairs.get(i)??end)+1
  else while(/[\w$]/.test(code[i]||''))i++
  i=skip(i)
  if(i>=end||!code.startsWith('of',i)||/[\w$]/.test(code[i+2]))continue
  const block=skip(end+1)
  const rows=tableRows(code,pairs,i+1,end)
  const pattern=code.slice(binding,i).trim()
  const names=/^(?:[\w$]+|\[\s*[\w$]+(?:\s*,\s*[\w$]+)*\s*\])$/.test(pattern)?pattern.match(/[\w$]+/g):[]
  loops.set(block,{rows,names})
 }
 return loops
}

// Report literal array cardinality, not the number of runs. A spread or
// computed table has unknown length. Nested arrays form one input apiece.
function tableRows(code,pairs,open,end){
 let i=open+1
 while(/\s/.test(code[i]))i++
 const close=pairs.get(i)
 if(code[i]!=='['||!close||close>=end||!/^\s*(?:as\s+const\s*)?,?\s*$/.test(code.slice(close+1,end)))return null
 let count=0,started=false
 for(i++;i<close;i++){
  if(/\s/.test(code[i]))continue
  if(code[i]===','){
   if(!started)return null
   started=false
  }else{
   if(!started){
    if(code.startsWith('...',i))return null
    count++
    started=true
   }
   if(pairs.has(i))i=pairs.get(i)
  }
 }
 return count
}

export function testDeclarations(source,templates=new Map()){
 const positions=new Map()
 for(const {name,start,line,rows,boundTemplate} of analyze(source).tests){
  if(!name)continue
  const target=rows===undefined||boundTemplate?positions:templates
  if(!target.has(name))target.set(name,[])
  target.get(name).push(rows===undefined?{line,start}:{line,start,rows})
 }
 return positions
}

const assertions=/\b(?:expect(?:\.soft)?|assert(?:\.\w+)?)\s*\(/g
function assertionCalls(code,pairs){
 const hits=[]
 for(const m of code.matchAll(assertions)){
  const end=pairs.get(m.index+m[0].length-1)
  if(!end)continue
  let stop=end,matcher
  if(m[0].startsWith('expect')){
   const tail=/^\s*\.\s*(?:(?:not|resolves|rejects)\s*\.\s*)*(\w+)\s*\(/.exec(code.slice(end+1,end+160))
   if(!tail)continue
   stop=pairs.get(end+tail[0].length)??end
   if(/^to(?:Be(?:Defined|Undefined|Null|Truthy|Falsy|GreaterThan|LessThan)?|Have(?:Property|Length|BeenCalled(?:With)?)|Match(?:Object)?|Equal|Contain|Throw|StrictEqual)$/.test(tail[1]))
    matcher=tail[0].replace(/[\s(]/g,'').slice(1)
  }else{
   matcher=m[0].match(/^assert\.(?:ok|equal|strictEqual|notEqual|deepEqual|deepStrictEqual|throws|rejects)\b/)?.[0]
  }
  hits.push({start:m.index,args:m.index+m[0].length,end,stop,matcher})
 }
 return hits
}
export function testSignals(path,body){
 const counts={declarations:0,parameterized:0,staticRows:0,dynamicTables:0,assertions:0,mocks:0}
 if(!script.test(path)||body.includes('\0'))return counts
 const {code,tests,pairs}=analyze(body)
 counts.declarations=tests.length
 for(const {rows} of tests)if(rows!==undefined){
  counts.parameterized++
  if(rows===null)counts.dynamicTables++
  else counts.staticRows+=rows
 }
 counts.assertions=assertionCalls(code,pairs).length
 counts.mocks=(code.match(/\b(?:vi|jest|mock)\.(?:mock|doMock|fn|spyOn|mockModule)\s*\(/g)||[]).length
 return counts
}

const ignored=/^(?:true|false|null|undefined|new|const|let|var|async|await|this|as|any|return|typeof|function|jest|vi|mock|expect|assert|objectContaining|arrayContaining)$/
const sensitive=/(?:password|passwd|secret|token|credential|private|bearer|signature|api_?key|session_?key|access_?key)/i
const identifier=s=>/^[a-zA-Z_$][\w$]{0,63}$/.test(s)&&!sensitive.test(s)&&!ignored.test(s)
const names=part=>new Set(part.match(/(?<![.\w$])[$A-Za-z_][\w$]*/g)?.filter(identifier)||[])
const fields=part=>Array.from(part.matchAll(/(?:\.\s*|(?<![\w$])(?=[\w$]+\s*:))([a-zA-Z_$][\w$]*)/g),m=>m[1]).filter(identifier)
const compact=values=>[...new Set(values)].slice(0,16)

// A code must be a bounded enum in a code or reason comparison, never just
// an uppercase string appearing somewhere in a test or a fixture.
function firstArgumentEnd(code,pairs,hit){
 if(hit.stop===hit.end)for(let i=hit.args;i<hit.end;i++){
  if(code[i]===',')return i
  if(pairs.has(i))i=pairs.get(i)
 }
 return hit.end
}
function machineCodes({code,literals,pairs},hit){
 const found=[]
 const {args,stop}=hit,at=firstArgumentEnd(code,pairs,hit)
 const subject=code.slice(args,Math.min(at,args+256))
 const text=code.slice(at,Math.min(stop,at+2048))
 for(const q of text.matchAll(/["\x60]/g)){
  const value=literals.get(at+q.index)
  if(!value||!/^[A-Z][A-Z0-9]{1,23}(?:_[A-Z][A-Z0-9]{0,20}){1,5}$/.test(value)||!identifier(value)||/\d{5}/.test(value))continue
  const prefix=text.slice(Math.max(0,q.index-128),q.index)
  if(/\b(?:code|errorCode|reason|error)\s*:\s*$/.test(prefix)||
    (/\b(?:code|errorCode|reason|error)\s*$/.test(subject)&&/(?:\.(?:toBe|toEqual|toStrictEqual)\s*\(|^,)\s*$/.test(prefix)))
   found.push(value)
 }
 return compact(found)
}

// Restrict data flow to this declaration. Assignments carry return values
// through simple aliases, response.json() and destructured spy arguments.
function observations({code,pairs,literals},{bindings,helpers,ui},start,end,selectAction){
 // Return only selectors verified against the matching project operation.
 // An arbitrary string from a fixture never becomes a public action.
 function matchAction(symbol,source,from,to){
  if(!selectAction||to-from>2048)return
  const text=code.slice(from,to)
  const values=[...text.matchAll(/\baction\s*:\s*["\x60]/g)]
  if(values.length!==1||/\.\.\./.test(text))return
  const hit=values[0]
  return selectAction(source,symbol,literals.get(from+hit.index+hit[0].length-1))
 }
 const payloads=new Map()
 const slice=code.slice(start,end),events=[],shadowed=new Set(),spies=new Set(),objects=new Map()
 const params=/^\s*(?:"[^"]*"|\x60[^\x60]*\x60)\s*,\s*(?:async\s*)?(?:function\s*)?\(?([^()]{0,180}?)\)?\s*(?:=>|\{)/.exec(slice)
 if(params)for(const n of names(params[1]))shadowed.add(n)
 for(const m of slice.matchAll(/\bfunction\s+([\w$]+)\s*\(/g))shadowed.add(m[1])
 for(const assignment of slice.matchAll(/\b(?:const|let|var)\s+([\w$]+|\{[^{}]{1,180}\})(?:\s*:[^=;\n]{1,96})?\s*=\s*(?:await\s+)?([\w$]+|[({])/g)){
  const targets=names(assignment[1]),at=start+assignment.index
  for(const n of targets)shadowed.add(n)
  const rhs=at+assignment[0].length-assignment[2].length
  if(assignment[2]==='{'&&pairs.has(rhs)){
   payloads.set(assignment[1],[rhs,pairs.get(rhs)])
   objects.set(assignment[1],fields(code.slice(rhs,Math.min(pairs.get(rhs),rhs+512))))
   continue
  }
  if(/^(?:jest|vi)\.fn\s*\(/.test(code.slice(rhs,rhs+48)))for(const n of targets)spies.add(n)
  // Follow a local decoder applied to a response, not an unrelated call
  // anywhere in the assertion's test or a value from another declaration.
  const decoded=/^(?:readJson|parseJson|decodeResponse)\s*\(\s*([\w$]+)\s*\)/i.exec(code.slice(rhs,rhs+128))
  events.push({at,rhs,targets,from:decoded?.[1]||assignment[2],
   result:assignment[0].startsWith('const')&&targets.has(assignment[1])?assignment[1]:undefined})
 }
 const arrows=localReturns({code,pairs},slice,start,bindings,shadowed)
 const assignments=new Map(events.map(ev=>[ev.rhs,ev]))
 let inputEnd=-1
 for(const hit of slice.matchAll(/(?<![.\w$])([\w$]+)(?:\.(\w+))?\s*\(/g)){
  const arrow=arrows.get(hit[1]),helper=arrow||helpers.get(hit[1]),binding=helper?.binding||bindings.get(hit[1])
  if(!binding||!arrow&&shadowed.has(hit[1]))continue
  const at=start+hit.index,open=at+hit[0].length-1,close=pairs.get(open)
  if(!close||close>end||at<inputEnd||!!hit[2] !== (binding.symbol==='*'))continue
  const symbol=hit[2]||binding.symbol
  if(binding.blocked?.has(symbol)||!identifier(symbol)||!identifier(binding.local))continue
  inputEnd=close
  const left=helper?.open??open,right=helper?.close??close
  const input=code.slice(left+1,Math.min(left+1024,right))
  const vars=helper?new Set():names(input)
  const output=assignments.get(at)
  if(output)output.from=null
  const ref=!helper&&payloads.get(input.trim())
  const action=ref&&ref[0]<at?matchAction(symbol,binding.source,...ref):matchAction(symbol,binding.source,left+1,right)
  const result=output?.result&&/^[ \t]*(?:;|\r?\n|})/.test(code.slice(close+1,close+80))?output.result:undefined
  events.push({at,open,close,call:helper?.call,result,source:binding.source,local:binding.local,symbol,action,
   inputs:compact([...fields(input),...[...vars].flatMap(n=>objects.get(n)||[]),...vars]),
   targets:new Set([...(output?.targets||[]),...[...vars].filter(n=>spies.has(n))])})
 }
 return {events:events.sort((a,b)=>b.at-a.at),...renderContext({code,pairs},start,end,bindings,ui,shadowed)}
}

// For expect(read(draft.id).status), only the return field is checked.
// The same variable can also be an independent operand outside the call.
function subjectView(code,pairs,events,start,stop){
 const limit=Math.min(stop,start+1024)
 let cursor=start,view=''
 for(let i=events.length-1;i>=0;i--){
  const {at,open,close}=events[i]
  if(at>=limit)break
  if(at<cursor||!open||close>=stop)continue
  view+=code.slice(cursor,open)+'()'
  cursor=close+1
  // A lookup key in e.g. read(ids).has(id) is another input.
  const tail=/^\s*\)*\s*(?:\?\.|\.)\s*(?:has|get|includes)\s*\(/.exec(code.slice(cursor,Math.min(limit,cursor+80)))
  if(tail){
   const end=pairs.get(cursor+tail[0].length-1)
   if(end<stop){view+=tail[0]+')';cursor=end+1}
  }
 }
 return view+code.slice(cursor,limit)
}

function* tracedCalls(code,pairs,{events,renders,queries},hit){
 // In assert.equal(actual, expected) the second argument is a reference
 // value, not another subject under test.
 const stop=firstArgumentEnd(code,pairs,hit)
 const subject=code.slice(hit.args,Math.min(stop,hit.args+1024))
 const queryAt=hit.args+/^[\s(]*(?:await\s+)?/.exec(subject)[0].length
 if(queries.has(queryAt)&&renders[0].at<hit.start){
  yield {ev:{...renders[0],inputs:[]},basis:'asserted render'}
  return
 }
 const view=subjectView(code,pairs,events,hit.args,stop)
 const observed=names(view),all=view===subject?observed:names(subject)
 for(const ev of events){
  if(ev.at>=stop)continue
  const direct=ev.at>=hit.args
  const active=direct||[...ev.targets].some(n=>observed.has(n))
  if(!active&&(all===observed||![...ev.targets].some(n=>all.has(n))))continue
  if(!ev.source){
   if(ev.from){all.add(ev.from);if(active)observed.add(ev.from)}
   continue
  }
  // Inputs describe setup. Following every input backwards would attribute
  // an assertion on a result or spy to every fixture used by that function.
  yield {ev,view,inputOnly:!active,basis:direct&&!ev.call?'asserted call':'asserted dependency',assertedResult:ev.result===subject.trim()}
 }
}

// The result of a race can be checked as a group. Neither a status nor a
// rejection reason identifies which call produced it. Keep these rerun hints
// separate from single-call assertions, even when both calls share a line.
function settledChecks({code,pairs,literals},events,start,end,line,hits,k,lineOf,context){
 const slice=code.slice(start,end)
 if(!slice.includes('allSettled')||slice.length>65536)return
 const head=/^\s*(?:"[^"]*"|\x60[^\x60]*\x60)\s*,\s*async\s*\(\s*\)\s*=>\s*\{/.exec(slice)
 if(!head)return
 const calls=new Map(events.filter(e=>e.source&&!e.call).map(e=>[e.at,e]))
 const group=/\bconst\s+([\w$]+)\s*=\s*await\s+Promise\.allSettled\s*\(\s*\[/y
 const stop=pairs.get(start+head[0].length-1)
 if(!stop||stop>=end)return
 for(let at=start+head[0].length;at<stop;at++){
  if(pairs.has(at)){at=pairs.get(at);continue}
  if(code[at]!=='c')continue
  group.lastIndex=at
  const match=group.exec(code)
  if(!match)continue
  const arrayEnd=pairs.get(group.lastIndex-1),result=match[1]
  if(!arrayEnd||arrayEnd-at>4096)continue
  const close=/^\s*,?\s*\)/.exec(code.slice(arrayEnd+1,arrayEnd+81))
  if(!close)continue
  let i=group.lastIndex,memberCount=0,first
  while(i<arrayEnd){
   while(/\s/.test(code[i]))i++
   if(i===arrayEnd)break
   const call=calls.get(i)
   if(!call||call.close>=arrayEnd||memberCount===32)break
   first??=call
   if(first.symbol!==call.symbol||first.source!==call.source)break
   memberCount++
   i=call.close+1
   while(/\s/.test(code[i]))i++
   if(i!==arrayEnd&&code[i]!==',')break
   if(i!==arrayEnd)i++
  }
  if(i!==arrayEnd||memberCount<2)continue
  let cursor=arrayEnd+1+close[0].length
  while(k<hits.length&&hits[k].start<cursor)k++
  for(;k<hits.length&&hits[k].start<stop;k++){
   const hit=hits[k]
   if(!hit.matcher||hit.stop>=stop||hit.end-hit.args>512||
      !/^\s*;?\s*$/.test(code.slice(cursor,hit.start))||!code.startsWith('expect',hit.start))break
   const subject=code.slice(hit.args,hit.end).trim()
   if(subject!==result&&subject!==result+'.length'){
    const filter=/^([\w$]+)\.(?:filter|find)\(\s*([\w$]+)\s*=>\s*\2\.status\s*===\s*(["\x60])\s*\3\s*\)$/.exec(subject)
    if(!filter||filter[1]!==result)break
    const value=literals.get(code.indexOf(filter[3],hit.args))
    if(value!=='fulfilled'&&value!=='rejected')break
   }
   const rows=context.aggregateChecks??=[]
   if(rows.length>=96){context.aggregatesTruncated=true;return}
   rows.push({source:first.source,symbol:first.symbol,line,callLine:lineOf(first.at),
    assertionLine:lineOf(hit.start),basis:'aggregate check',memberCount})
   cursor=hit.stop+1
  }
 }
}

// One observation per import and assertion. Titles, argument values and
// expressions are not persisted. Static hints never imply a passing test.
export function assertionSignals(path,body,{imports=[],selectAction,limits,context}={}){
 if(!script.test(path)||body.includes('\0')||!imports.length)return []
 const parsed=analyze(body),{code,tests,pairs}=parsed,scope=testBindings(parsed,imports,context)
 if(!scope.bindings.size)return []
 scope.helpers=returningHelpers(parsed,scope.bindings)
 const hits=assertionCalls(code,pairs),rows=[],lineStarts=[0]
 const aggregates=context&&code.includes('allSettled')&&
  !parsed.bindings.some(b=>b.name==='Promise'||b.name==='expect'&&!/^(vitest|@jest\/globals|@playwright\/test)$/.test(b.spec))&&
  !/\b(?:const|let|var|class|function)\s+(?:Promise|expect)\b|\bPromise\.allSettled\s*=/.test(code)
 for(let i=0;i<body.length;i++)if(body[i]==='\n')lineStarts.push(i+1)
 const lineOf=pos=>{
  let lo=0,hi=lineStarts.length
  while(lo<hi){const mid=(lo+hi)>>1;if(lineStarts[mid]<=pos)lo=mid+1;else hi=mid}
  return lo
 }
 let last=0,k=0,remaining=250000
 for(const {start,end,skip,line} of tests){
  if(start<last)continue
  last=end
  while(k<hits.length&&hits[k].start<start)k++
  if(skip||k===hits.length||hits[k].start>=end)continue
  const facts=observations(parsed,scope,start,end,selectAction)
  if(aggregates)settledChecks(parsed,facts.events,start,end,line,hits,k,lineOf,context)
  for(const {at,local,source,symbol} of facts.renders)if(context&&identifier(local)&&identifier(symbol)){
   if((context.renders??=[]).length<96)context.renders.push({source,symbol,line,callLine:lineOf(at)})
   else if(limits)limits.truncated=true
  }
  if(!facts.events.some(e=>e.source)&&!facts.queries.size)continue
  while(k<hits.length&&hits[k].start<end){
   // Bound backward tracing even for generated tests with thousands of calls.
   remaining-=facts.events.length+1
   if(remaining<0||rows.length>=1024){if(limits)limits.truncated=true;return rows}
   const hit=hits[k++],seen=new Set()
   for(const {ev,basis,assertedResult,view,inputOnly} of tracedCalls(code,pairs,facts,hit)){
    const {source,local,symbol,inputs}=ev
    if(!identifier(local)||!identifier(symbol))continue
    if(inputOnly){
     if(context){
      const dependencies=context.inputDependencies??=[]
      if(dependencies.length<96)dependencies.push({source,symbol,line,callLine:lineOf(ev.call??ev.at),
       ...(ev.call?{helperLine:lineOf(ev.at)}:{}),assertionLine:lineOf(hit.start)})
      else context.inputsTruncated=true
     }
     continue
    }
    if(seen.has(local+'#'+symbol))continue
    seen.add(local+'#'+symbol)
    const codes=machineCodes(parsed,hit)
    const asserted=compact(fields((view?.slice(0,512)??code.slice(hit.args,Math.min(hit.end,hit.args+512)))+
     ' '+code.slice(hit.end+1,Math.min(hit.stop,hit.end+512))).filter(n=>!/^(?:to[A-Z]|not$|resolves$|rejects$)/.test(n)))
    const tokens=[...new Set([symbol,local,...codes,...asserted,...inputs])].slice(0,32)
    const status=asserted.includes('status')&&/^\s*\.to(?:Be|Equal|StrictEqual)\s*\(\s*([1-5]\d\d)\s*\)/.exec(code.slice(hit.end+1,hit.stop+1))
    rows.push({...(ev.action?{action:ev.action}:{}),...(hit.matcher?{matcher:hit.matcher}:{}),...(status?{status:Number(status[1])}:{}),
     ...(assertedResult?{assertedResult:true}:{}),...(ev.call?{helperLine:lineOf(ev.at)}:{}),
     line,assertionLine:lineOf(hit.start),callLine:lineOf(ev.call??ev.at),source,symbol,local,basis,tokens,inputs,fields:asserted,codes})
   }
  }
 }
 return rows
}

export function semanticTestLinks(path,body,{imports=[],anchors=new Map(),assertions}={}){
 const links=new Map()
 for(const {source,line,basis} of assertions??assertionSignals(path,body,{imports})){
  for(const featureId of anchors.get(source)||[]){
   const old=links.get(featureId)
   if(!old||basis==='asserted call'&&old.basis!=='asserted call')
    links.set(featureId,{featureId,basis,source,line})
  }
 }
 return [...links.values()]
}
