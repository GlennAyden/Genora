// Only use resolved production imports. Test infrastructure and mocked modules
// are not evidence of application behavior, even when a fixture is asserted.
const support=/(?:^|\/)(?:__tests__|__mocks__|__fixtures__|tests|fixtures?|test-setup|test-utils)(?:\/|\.)/i
const library=/^@testing-library\/(?:react|react-native|preact|solid)$/
export function testBindings({code,pairs,literals,bindings:locals},imports,context){
 const paths=new Map(),mocks=new Set(),bindings=new Map(),ui=new Map()
 for(const {specifier,path} of imports)if(path&&!support.test(path))
  paths.set(specifier,paths.has(specifier)&&paths.get(specifier)!==path?null:path)
 for(const m of code.matchAll(/\b(?:vi|jest)\.(?:mock|doMock|unstable_mockModule)\s*\(\s*(?:import\s*\(\s*)?["\x60]/g))
  mocks.add(literals.get(m.index+m[0].length-1))
 // Use the resolved file and original export across aliases. A spy on an
 // object affects that object, not every sibling exported by its module.
 const blocked=new Map(),byName=new Map(locals.map(v=>[v.name,v]))
 for(const m of code.matchAll(/\b(?:vi|jest)\s*\.\s*(?:spyOn\s*\(\s*([\w$]+)\s*,\s*|mocked\s*\(\s*([\w$]+)(?:\s*\.\s*([\w$]+))?\s*\)\s*\.\s*mock\w+\s*\()/g)){
  const entry=byName.get(m[1]||m[2])
  if(!entry)continue
  const {original,spec}=entry,source=paths.get(spec)
  if(!source){mocks.add(spec);continue}
  let symbol=original
  if(symbol==='*'){
   const at=m.index+m[0].length,value=literals.get(at)
   symbol=m[1]?(/^[\w$]+$/.test(value||'')&&/^\s*[,)]/.test(code.slice(at+value.length+2,at+value.length+130))?value:null):m[3]
   if(!symbol){
    mocks.add(spec)
    if(context)context.dynamicMock=true
    continue
   }
  }
  if(!blocked.has(source))blocked.set(source,new Set())
  blocked.get(source).add(symbol)
 }
 const replaced=new Set([...mocks].map(spec=>paths.get(spec)).filter(Boolean))
 for(const {spec,name,original} of locals){
  const source=paths.get(spec)
  if(mocks.has(spec)||replaced.has(source)||blocked.get(source)?.has(original))continue
  if(library.test(spec)&&['screen','render'].includes(original))ui.set(name,original)
  if(spec==='react'&&['*','default','createElement'].includes(original))
   ui.set(name,original==='createElement'?'element':'react')
  if(source)bindings.set(name,bindings.has(name)?null:{source,symbol:original,local:name,blocked:blocked.get(source)})
 }
 // Keep the helper local to UI tracing. Calling it must never become a
 // direct assertion on the props builder, child component or service.
 if((code.includes('createElement')||code.includes('<'))&&ui.size){
  const renderers=new Map([...ui].filter(([,role])=>role==='render').map(([name])=>[name,{symbol:'render'}]))
  if(renderers.size)for(const [name,wrapper] of returningHelpers({code,pairs},renderers,true)){
   if(!wrapper||ui.has(name)||bindings.has(name))continue
   const root=wrapper.root||elementRoot(code,pairs,wrapper.open,wrapper.close,ui)||jsxRoot(code,pairs,wrapper.open,wrapper.close)
   if(root&&!wrapper.params.has(root.factory)&&!wrapper.params.has(root.name))ui.set(name,{root})
  }
 }
 if(context){
  context.sources=new Set([...bindings.values()].filter(Boolean).map(b=>b.source))
  // An awaited literal module member is an import hint only. A later
  // assignment can replace it, so do not create an assertion binding.
  if(context.repository)for(const m of code.matchAll(/\(\s*await\s+import\s*\(\s*("\s*")\s*\)\s*\)\s*\.\s*[A-Za-z_$][\w$]*/g)){
   const spec=literals.get(m.index+m[0].indexOf('"')),source=paths.get(spec)
   if(source&&!mocks.has(spec)&&!replaced.has(source))context.sources.add(source)
  }
 }
 return {bindings,ui}
}

const arrowHead=/\bconst\s+([\w$]+)\s*=\s*(?:async\s*)?(\([^()]{0,512}\)|[\w$]+)\s*=>\s*(?:await\s+)?([\w$]+)\s*\(/y

// One unambiguous top-level helper, one returned import. A UI-only helper
// may also return a deferred rerender of exactly the same root.
export function returningHelpers({code,pairs},bindings,ui=false){
 const helpers=new Map()
 const head=/\bfunction\s+([\w$]+)\s*\(([^()]{0,512})\)\s*(?::\s*[\w$<>.]+\s*)?\{\s*return[ \t]+(?:await\s+)?([\w$]+)\s*\(/y
 const view=/\bfunction\s+([\w$]+)\s*\(([^()]{0,512})\)\s*\{\s*const\s+([\w$]+)\s*=\s*([\w$]+)\s*\(/y
 const arrows=new Map()
 for(let at=0;at<code.length;at++){
  if(pairs.has(at)){at=pairs.get(at);continue}
  if(code[at]!=='f'&&code[at]!=='c')continue
  const arrow=code[at]==='c'
  head.lastIndex=view.lastIndex=arrowHead.lastIndex=at
  const match=arrow?arrowHead.exec(code):head.exec(code)||(ui&&view.exec(code))
  if(!match)continue
  const [,name,parameters]=match,callee=match.at(-1),binding=bindings.get(callee)
  const open=at+match[0].length-1,close=pairs.get(open)
  const params=new Set(parameters.match(/[\w$]+/g))
  if(!binding||binding.symbol==='*'||bindings.has(name)||params.has(callee)||!close||close-open>2048)continue
  let root
  if(arrow){
   if(!/^(?:\s*;|\s*$|[ \t]*\r?\n\s*(?:const|let|function|describe|it|test|beforeEach|beforeAll)\b)/.test(code.slice(close+1)))continue
   arrows.set(name,at+match[0].indexOf(name,5))
  }else{
   const end=pairs.get(code.indexOf('{',at+match[0].indexOf(')')))
   if(!end||close>=end||end-close>2048)continue
   const tail=code.slice(close+1,end)
   if(match.length===5){
    const rerender=/^\s*;?\s*return[ \t]+\(\s*\)\s*=>\s*([\w$]+)\.rerender\s*\(/.exec(tail)
    if(!rerender||rerender[1]!==match[3])continue
    const next=close+rerender[0].length,stop=pairs.get(next)
    if(!stop||stop>=end||!/^\s*;?\s*$/.test(code.slice(stop+1,end)))continue
    root=jsxRoot(code,pairs,open,close)
    if(!root||root.name!==jsxRoot(code,pairs,next,stop)?.name)continue
   }else if(!/^\s*;?\s*$/.test(tail))continue
  }
  helpers.set(name,helpers.has(name)?null:{binding,open,close,params,root,call:at+match[0].lastIndexOf(callee)})
 }
 // Conservatively exclude module arrows passed as callbacks, reassigned or
 // shadowed in a sibling scope. Only plain calls may use this shortcut.
 if(arrows.size)for(const hit of code.matchAll(/(?<![.\w$])[\w$]+/g)){
  const name=hit[0]
  if(!arrows.has(name)||hit.index===arrows.get(name))continue
  if(hit.index<=helpers.get(name)?.close||!/^\s*\(/.test(code.slice(hit.index+name.length,hit.index+name.length+64)))
   helpers.delete(name)
 }
 return helpers
}

// A single immutable arrow inside this test may forward one imported call.
// Confine it to the enclosing block and never cross a test or a second binding.
export function localReturns({code,pairs},slice,start,bindings,shadowed){
 const results=new Map()
 if(!slice.includes('=>')||!slice.includes('const'))return results
 const heads=new RegExp(arrowHead.source,'g')
 const stack=[],uses=new Map()
 let cursor=start
 for(const token of slice.matchAll(/(?<![.\w$])[\w$]+/g)){
  if(!uses.has(token[0]))uses.set(token[0],[])
  uses.get(token[0]).push(token.index)
 }
 for(const m of slice.matchAll(heads)){
  const [,name,params,callee]=m,binding=bindings.get(callee)
  if(!binding||binding.symbol==='*'||shadowed.has(callee)||bindings.has(name)||
   params.match(/[\w$]+/g)?.includes(callee)||results.size>=32)continue
  const at=start+m.index,open=at+m[0].length-1,close=pairs.get(open)
  if(!close||close-open>2048||!/^\s*(?:;|})/.test(code.slice(close+1,close+129)))continue
  for(;cursor<at;cursor++){
   while(stack.length&&stack.at(-1)<=cursor)stack.pop()
   if(code[cursor]==='{'&&pairs.has(cursor))stack.push(pairs.get(cursor))
  }
  const end=stack.at(-1)
  if(!end||end>start+slice.length||close>=end)continue
  // Reject any use other than this declaration and plain calls, including
  // shadowing by callback parameters or a later assignment.
  let unique=true
  for(const index of uses.get(name)||[]){
   if(index===m.index+m[0].indexOf(name,5))continue
   const offset=start+index
   if(offset<=close||offset>=end||!/^\s*\(/.test(slice.slice(index+name.length,index+name.length+64))||
    /\bfunction\s*$/.test(slice.slice(Math.max(index-40,0),index))){unique=false;break}
  }
  if(unique)results.set(name,{binding,open,close,call:at+m[0].lastIndexOf(callee),end})
 }
 return results
}

// Self-closing JSX plus optional render options. Skip prop expressions as
// balanced units so a nested child or wrapper cannot become the subject.
function jsxRoot(code,pairs,open,close){
 const hit=/^\s*<([A-Z][\w$]*)(?=[\s/])/.exec(code.slice(open+1,Math.min(open+256,close)))
 if(!hit)return
 for(let i=open+1+hit[0].length;i<close;i++){
  if(pairs.has(i)){i=pairs.get(i);continue}
  if(code[i]!=='>')continue
  if(code[i-1]!=='/')return
  const tail=code.slice(i+1,close),options=/^\s*,\s*\{/.exec(tail)
  const end=options?pairs.get(i+options[0].length):i
  if(end<close&&/^\s*,?\s*$/.test(code.slice(end+1,close)))return {name:hit[1]}
  return
 }
}

function elementRoot(code,pairs,open,close,ui){
 const hit=/^\s*([\w$]+)(\s*\.\s*createElement)?\s*\(\s*([A-Z][\w$]*)\s*(?=[,)])/.exec(code.slice(open+1,Math.min(open+256,close)))
 if(!hit||ui.get(hit[1])!==(hit[2]?'react':'element'))return
 const end=pairs.get(open+1+hit[0].indexOf('('))
 if(end<close&&/^\s*,?\s*$/.test(code.slice(end+1,close)))return {name:hit[3],factory:hit[1]}
}

// A screen query can identify the subject only with one root render in the
// declaration. Multiple renders remain independent file-level observations.
export function renderContext({code,pairs},start,end,bindings,ui,shadowed){
 const renders=[],queries=new Set()
 if(!ui.size)return {renders,queries}
 let count=0
 for(const hit of code.slice(start,end).matchAll(/(?<![.\w$])([\w$]+)\s*(?:\.\s*((?:get|query|find)(?:All)?By\w+)\s*)?\(/g)){
  const [,name,query]=hit
  if(shadowed.has(name))continue
  const at=start+hit.index,open=at+hit[0].length-1,close=pairs.get(open)
  if(!close||close>end)continue
  if(query&&ui.get(name)==='screen')queries.add(at)
  const role=ui.get(name)
  if(query||role!=='render'&&!role?.root)continue
  count++
  const element=role.root||elementRoot(code,pairs,open,close,ui)
  if(element&&shadowed.has(element.factory))continue
  const root=element?.name||/^\s*<([A-Z][\w$]*)(?=[\s/>])/.exec(code.slice(open+1,Math.min(open+256,close)))?.[1]
  const binding=root&&bindings.get(root)
  if(binding&&binding.symbol!=='*'&&!shadowed.has(binding.local))renders.push({...binding,at})
 }
 if(count!==1||!renders.length||/\b(?:unmount|cleanup|rerender)\s*\(/.test(code.slice(start,end)))queries.clear()
 return {renders,queries}
}
