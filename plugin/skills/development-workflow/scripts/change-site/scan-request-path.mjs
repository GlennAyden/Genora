// A URL may have one dynamic path segment. Never evaluate template
// expressions, substitute runtime data or infer selectors from a query variable.
const name=/^[A-Za-z_$][\w$]{0,95}$/
const member=/^[A-Za-z_$][\w$]{0,95}(?:\.[A-Za-z_$][\w$]{0,95}){0,5}$/
const prefix=/^\/api\/[A-Za-z0-9_/-]*\/$/
export function templatePath(raw){
 const match=/^(\$\{([A-Za-z_$][\w$]{0,95})\}\/|\/api\/[A-Za-z0-9_/-]*\/)\$\{([^{}]+)\}((?:\/[A-Za-z0-9_-]+){0,5})$/.exec(raw)
 if(!match||!member.test(match[3]))return
 return match[2]?{routeRef:match[2],suffix:'/:id'+match[4]}:{route:match[1]+':id'+match[4]}
}

// Resolve immutable local declarations only when there is no competing
// binding, assignment, parameter or destructuring in the same module.
export function requestPaths({words:w,values,match,lines,templates},routes,imports){
 const offsets=new Map(),blocks=[],locals=new Map(),invalid=new Set()
 const inScope=(binding,i)=>binding&&binding.offset<i&&i<binding.end
 for(let i=0;i<w.length;i++){
  while(blocks.length&&blocks.at(-1)<=i)blocks.pop()
  const key=w[i],stop=match.get(i)
  if(key==='{'&&stop>i)blocks.push(stop)
  const destructured=['{','['].includes(key)&&['const','let','var'].includes(w[i-1])
  if(stop>i&&(destructured||key==='('&&(w[stop+1]==='=>'||w[i-2]==='function'||w[i-1]==='catch'))){
   // A parameter can hide a declaration even in a nested callback.
   let braces=key==='{'?1:0
   for(let j=i+1;j<stop&&j<i+256;j++){
    if(w[j]==='{')braces++
    if(w[j]==='}')braces--
    if(!name.test(w[j])||braces&&w[j+1]===':')continue
    if(['(',',','{','['].includes(w[j-1])||braces&&w[j-1]===':')invalid.add(w[j])
   }
  }
  if(!name.test(key)||['.','?.'].includes(w[i-1]))continue
  if(!offsets.has(key))offsets.set(key,[])
  offsets.get(key).push(i)
  if(['const','function'].includes(w[i-1])&&!imports.has(key)&&!locals.has(key)){
   locals.set(key,{offset:i,end:blocks.at(-1)??w.length})
  }else if(['const','function','let','var','class'].includes(w[i-1])||w[i+1]==='=>'||
   w[i+1]==='='&&w[i+2]!=='='||w[i+1]==='+'&&w[i+2]==='+')invalid.add(key)
 }
 const local=(key,i)=>!invalid.has(key)&&inScope(locals.get(key),i)?locals.get(key).offset:undefined
 const positions=key=>offsets.get(key)||[]
 function reference(key,i){
  if(invalid.has(key))return
  if(imports.get(key)<i||routes.get(key)&&routes.get(key).offset===local(key,i))return {routeRef:key}
 }
 function path(start,end){
  const raw=values.get(start)
  if(end===start+1){
   const tpl=templates.get(start)
   if(tpl)return !tpl.routeRef||reference(tpl.routeRef,start)?tpl:undefined
   if(raw!==undefined){
    const route=raw.split(/[?#]/)[0]
    if(route.startsWith('/')&&!route.startsWith('//'))return {route,raw}
    return
   }
   return reference(w[start],start)
  }
  let base,part=start+2
  if(w[start+1]!=='+')return
  if(prefix.test(raw||''))base={route:raw+':id'}
  else{
   if(values.get(part)!=='/'||w[part+1]!=='+')return
   const ref=reference(w[start],start)
   if(ref)base={...ref,suffix:'/:id'}
   else if(/^\/api\/[A-Za-z0-9_/-]+$/.test(raw||''))base={route:raw+'/:id'}
   else return
   part+=2
  }
  if(w[end-4]==='+'&&values.get(end-3)==='?'&&w[end-2]==='+'&&name.test(w[end-1]))end-=4
  if(w[part]==='encodeURIComponent'&&w[part+1]==='('&&match.get(part+1)===end-1){part+=2;end--}
  if((end-part)%2!==1||end-part>11)return
  for(let k=part;k<end;k++)if((k-part)%2?w[k]!=='.':!name.test(w[k]))return
  return base
 }
 function resolve(start,end,decl){
  if(end<=start||end-start>96)return []
  if(!decl&&end===start+1&&name.test(w[start])&&!routes.has(w[start])){
   const at=local(w[start],start)
   if(at&&w[at-1]==='const'&&w[at+1]==='='){
    let stop=at+2
    while(stop<start&&stop<at+98&&w[stop]!==';'&&
     !(lines[stop]>lines[stop-1]&&/^(?:const|let|function|return|useEffect|export)$/.test(w[stop])))stop++
    if(stop<at+98&&(w[stop]===';'||lines[stop]>lines[stop-1]))return resolve(at+2,stop,lines[at])
    return []
   }
  }
  function option(from,to,choice){
   const route=path(from,to)
   if(!route)return []
   return [{...route,...(decl?{declaration:decl}:{}),...choice}]
  }
  if(w[start+1]!=='?'||!name.test(w[start]))return option(start,end)
  let sep=start+2
  while(sep<end&&w[sep]!==':')sep++
  if(sep>=end)return []
  const test={guard:w[start],conditionLine:lines[start]}
  const yes=option(start+2,sep,{...test,positive:true}),no=option(sep+1,end,{...test,positive:false})
  if(!yes.length&&!(sep===start+3&&w[start+2]==='null')||!no.length&&!(end===sep+2&&w[sep+1]==='null'))return []
  return [...yes,...no]
 }
 return {resolve,local,positions,invalid}
}
