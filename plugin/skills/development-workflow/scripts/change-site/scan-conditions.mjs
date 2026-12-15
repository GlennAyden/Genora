// Compact constraints for static traces. Only a literal selector or a boolean
// forwarded from that selector can exclude a branch. Unknowns stay possible.
import {selectedContext,selectorKey,selectorValue} from './scan-request.mjs'
import {actionSchemas} from './scan-selector-schema.mjs'
export {selectedContext}
const isName=x=>!!x&&/^[a-zA-Z_$][\w$]*$/.test(x)
export function selectedAction(op){
 return selectedContext(op).action
}
export function feasible(item,action,flags={},request={}){
 return (item.when||[]).every(({value,field,not,selector,allowed})=>{
  const actual=field?(Object.hasOwn(flags,field)?flags[field]:undefined):
   !selector||selector==='action'?action??request?.action:request?.[selector]
  if(actual===undefined)return true
  if(allowed)return allowed.includes(actual)
  return (field?actual:actual===value)!==!!not
 })
}
export function conditions({words:w,match,values,lines}){
 const controls=new Map(),endings=[],blocks=[],active=new Set()
 const schema=actionSchemas({words:w,match,values,lines})
 const scopes=new WeakMap()
 let current,binding
 // Only the first argument is forwarded. Bind it to the declaration, not
 // to every object that happens to share one of its property names.
 function firstParameter(i,fn){
  for(let j=i-1;j>=0&&j>=i-256&&lines[j]>=fn.line;j--){
   if(w[j]!==fn.symbol)continue
   let start=j+1
   if(['const','let','var'].includes(w[j-1])&&w[start]==='='){
    start+=w[start+1]==='async'?2:1
    if(isName(w[start])&&w[start+1]==='=>')return w[start]
    if(w[match.get(start)+1]!=='=>')return
   }else if(w[j-1]!=='function')continue
   if(w[start]==='('&&match.get(start)<i&&isName(w[start+1]))return w[start+1]
  }
 }
 function trackBinding(i){
  const name=binding.parameter
  if(!name)return
  const block=blocks.at(-1)??w.length
  if(w[i]==='=>'){
   const start=w[i-1]===')'?match.get(i-1):i-1
   if(start===undefined||i-start>256||w.slice(start,i).includes(name)){
    const stop=w[i+1]==='{'?match.get(i+1):block
    binding.shadow=Math.max(binding.shadow,stop??block)
   }
  }
  if(w[i]==='catch'&&w[i+2]===name&&w[i+4]==='{')
   binding.shadow=Math.max(binding.shadow,match.get(i+4)??block)
  if(['const','let','var'].includes(w[i])&&w[i+1]===name)
   binding.shadow=Math.max(binding.shadow,block)
  if(w[i]===name&&i>=binding.shadow){
   const next=w[i+1]==='.'?i+3:i+1
   if(w[next]==='='&&w[next+1]!=='=')binding.parameter=undefined
  }
 }
 function flag(start,end){
  let not=false
  while(start<end){
   if(w[start]==='!'){not=!not;start++;continue}
   if(w[start]==='('&&match.get(start)===end-1){start++;end--;continue}
   break
  }
  if(start>=binding.shadow&&end===start+3&&w[start]===binding.parameter&&
    ['.','?.'].includes(w[start+1])&&isName(w[start+2]))
   return {field:w[start+2],...(not?{not:true}:{})}
 }
 function note(fn,selector,value){
  if(!selector||selector==='action'){
   if(!(fn.selectors||[]).includes(value))(fn.selectors??=[]).push(value)
  }else{
   const list=(fn.requestSelectors??={})[selector]??=[]
   if(!list.includes(value))list.push(value)
  }
 }
 const put=(from,to,guard)=>{
  if(to<=from)return
  if(!controls.has(from))controls.set(from,[])
  controls.get(from).push({...guard,stop:to,...(guard.test?.field?{owner:binding}:{})})
 }
 const reverse=term=>({...term,not:!term.not})
 function compare(i,key='action'){
  if(!['!','='].includes(w[i+1])||w[i+2]!=='=')return
  const end=i+(w[i+3]==='='?4:3)
  const value=values.get(end)
  if(selectorValue(value))return {value,...(key!=='action'?{selector:key}:{}),...(w[i+1]==='!'?{not:true}:{}),end}
 }
 function alias(index){
  const record=current.get(w[index])
  if(record&&record.stop>index)return record
 }
 function operand(index){
  if(!isName(w[index]))return
  const ref=alias(index)
  if(ref?.key)return {key:ref.key,end:index}
  let j=index
  while(j<index+12&&['.','?.'].includes(w[j+1])&&isName(w[j+2]))j+=2
  if(w[j]==='get'&&w[j+1]==='('&&w[j+3]===')'&&selectorKey(values.get(j+2))&&
    (w[j-2]==='searchParams'||ref?.query))return {key:values.get(j+2),end:j+3}
  if(w[j]==='action'||selectorKey(w[j])&&j!==index&&
    ['input','body','data','payload','query','params'].includes(w[j-2]))return {key:w[j],end:j}
 }
 function expression(start){
  const neg=w[start]==='!'
  const i=start+Number(neg)
  const cached=alias(i)?.test
  if(cached)return {...(neg?reverse(cached):cached),end:i}
  if(neg)return
  const expr=operand(i)
  if(expr)return compare(expr.end,expr.key)
 }
 function register(fn,allowed){
  for(const v of allowed)note(fn,'action',v)
  fn.schemaActions=[...new Set([...(fn.schemaActions||[]),...allowed])]
 }
 const complete=end=>!w[end+1]||[';',')','}'].includes(w[end+1])||
  lines[end+1]>lines[end]&&!['&&','||','?','.','?.','!','='].includes(w[end+1])
 function remember(i,fn){
  const stop=blocks.at(-1)??w.length
  const name=w[i+1],index=i+3
  current.set(name,{stop})
  const validation=schema(i)
  if(validation){
   if(validation.safe)current.set(name,{stop,allowed:validation.allowed})
   else{
    register(fn,validation.allowed)
    put(validation.end+1,stop,{line:lines[i],fields:['action'],prior:true,test:{allowed:validation.allowed,selector:'action'}})
   }
   return
  }
  const test=expression(index)
  if(test&&complete(test.end)){
   const {end,...guard}=test
   current.set(name,{stop,test:guard})
   note(fn,test.selector,test.value)
   return
  }
  const ref=operand(index)
  if(ref&&complete(ref.end))current.set(name,{stop,key:ref.key})
  for(let j=index;j<index+16&&w[j]&&w[j]!==';'&&lines[j]===lines[index];j++)
   if(w[j]==='searchParams'&&w[j-1]==='.'&&complete(j))current.set(name,{stop,query:true})
 }
 function statement(start){
  if(w[start]==='{'&&match.has(start))return match.get(start)+1
  let j=start
  for(;j<Math.min(w.length,start+512);j++){
   if(w[j]===';')return j+1
   if(w[j]==='}'||j>start&&lines[j]>lines[j-1]&&['if','return','throw','const','else'].includes(w[j]))break
   if(match.get(j)>j)j=match.get(j)
  }
  return j
 }
 function terminal(a,b){
  if(w[a]!=='{')return ['throw','return'].includes(w[a])
  for(let j=a+1;j<b-1&&j<a+512;j++){
   if(['return','throw'].includes(w[j])&&[';','{','}'].includes(w[j-1]))return true
   if(match.get(j)>j)j=match.get(j)
  }
  return false
 }
 // Each top-level conjunct is necessary, but its inverse alone cannot
 // explain the else path. Disjunctions inside a sibling group are local.
 function constraints(start,end,fn){
  if(end-start>512)return {}
  while(w[start]==='('&&match.get(start)===end-1){start++;end--}
  const parts=[]
  for(let j=start;j<end;j++){
   if(match.get(j)>j){j=match.get(j);continue}
   if(['||','?',',','=>'].includes(w[j]))return {}
   if(w[j]==='='&&!['=','!','<','>'].includes(w[j-1])&&w[j+1]!=='=')return {}
   if(w[j]==='&&'){parts.push([start,j]);start=j+1}
  }
  parts.push([start,end])
  const tests=[]
  for(let [a,b] of parts){
   while(w[a]==='('&&match.get(a)===b-1){a++;b--}
   const term=expression(a)
   if(term?.end===b-1){
    const {end:_,...test}=term
    note(fn,test.selector,test.value)
    tests.push(test)
   }else{
    const field=flag(a,b)
    if(field)tests.push(field)
   }
  }
  return {tests,exact:parts.length===1&&tests.length===1}
 }
 function branch(i,line,fn){
  const end=match.get(i+1),from=end+1,stop=statement(from)
  const names=w.slice(i+2,Math.min(end,i+32))
  const fields=[...new Set(names.filter(x=>isName(x)&&!['null','false','true','undefined','typeof','await'].includes(x)))].slice(0,5)
  const cond={line,fields}
  const {tests=[],exact}=constraints(i+2,end,fn)
  if(!tests.length)put(from,stop,cond)
  for(const test of tests)put(from,stop,{...cond,test})
  const alternative=w[stop]==='else'
  const opposite={line,fields,...(exact?{test:reverse(tests[0])}:{})}
  const tail=alternative?statement(stop+1):stop
  if(alternative)put(stop+1,tail,opposite)
  if(terminal(from,stop)&&blocks.length){
   const validation=names.length===4&&names[0]==='!'&&names[2]==='.'&&names[3]==='success'&&alias(i+3)
   if(validation?.allowed){
    register(fn,validation.allowed)
    opposite.test={allowed:validation.allowed,selector:'action'}
   }
   put(tail,blocks.at(-1),{...opposite,prior:true})
  }
 }
 function cases(i,line,fn){
  const end=match.get(i+1),stop=match.get(end+1)
  if(!stop||w[end-1]!=='action')return
  let start,term,fall=false,otherwise=false
  const terminalCases=[]
  for(let j=end+2;j<=stop&&j<i+2048;j++){
   if(match.get(j)>j){j=match.get(j);continue}
   if(w[j]!=='case'&&w[j]!=='default'&&j!==stop)continue
   if(start&&term&&!fall)put(start,j,{line,fields:['action'],test:{value:term}})
   if(start&&otherwise&&!fall)for(const value of terminalCases)
    put(start,j,{line,fields:['action'],test:{value,not:true}})
   if(start){
    const exit=w.slice(start,j).some(x=>['return','break','throw'].includes(x))
    if(exit&&term)terminalCases.push(term)
    fall=!exit
   }
   otherwise=w[j]==='default'
   start=j+(otherwise?2:3)
   term=w[j]==='case'&&selectorValue(values.get(j+1))?values.get(j+1):undefined
   if(term&&!(fn.selectors||[]).includes(term))(fn.selectors??=[]).push(term)
  }
 }
 function ternary(i,fn){
  let term
  for(let k=Math.max(i-20,0);k<i;k++){
   if(k&&!['=',':','(','[','{',',',';','return','=>'].includes(w[k-1]))continue
   const hit=expression(k)
   if(hit?.end===i-1){
    const {end,...test}=hit
    note(fn,test.selector,test.value)
    term=test
    break
   }
   term=flag(k,i)
   if(term)break
  }
  if(!term)return
  // Keep each alternative inside its parent expression. A following
  // argument in Promise.all (or a later statement) is unconditional.
  let j=i+1
  while(j<i+512&&w[j]&&![':',',',';','?','}',')',']'].includes(w[j]))j=match.get(j)>j?match.get(j)+1:j+1
  if(w[j]!==':')return
  let end=j+1
  for(;end<j+512&&w[end]&&![':',',',';','?','}',')',']'].includes(w[end]);end++){
   if(end>j+1&&lines[end]>lines[end-1]&&!['.','?.'].includes(w[end])&&w[end-1]!=='await')break
   if(match.get(end)>end)end=match.get(end)
  }
  if(w[end]==='?')return
  const provenance={line:lines[i],fields:[term.field||term.selector||'action']}
  put(i+1,j,{...provenance,test:term})
  put(j+1,end,{...provenance,test:reverse(term)})
 }
 return {
  flags(i){
   const stop=match.get(i+2)
   if(w[i+2]!=='{'||!stop||stop>i+512||![',',')'].includes(w[stop+1]))return
   const result=new Map()
   // A later spread or computed property can replace an earlier flag.
   // Skip nested calls and object bodies, including other arguments.
   for(let k=i+3;k<stop;k++){
    if(k===i+3||w[k-1]===','){
     const field=w[k]
     if(!isName(field)||![':',',','}'].includes(w[k+1]))result.clear()
     else{
      const test=w[k+1]===':'&&expression(k+2)
      if(test&&[',','}'].includes(w[test.end+1])){
       const {end,...guard}=test
       result.set(field,{field,...guard})
      }else result.delete(field)
     }
    }
    if(match.get(k)>k)k=match.get(k)
   }
   if(result.size)return [...result.values()]
  },
  next(i,fn){
   if(!scopes.has(fn))scopes.set(fn,{names:new Map(),parameter:firstParameter(i,fn),shadow:0})
   binding=scopes.get(fn)
   current=binding.names
   while(blocks.length&&blocks.at(-1)<=i)blocks.pop()
   if(w[i]==='{'&&match.has(i))blocks.push(match.get(i))
   trackBinding(i)
   if(w[i]==='const'&&isName(w[i+1])&&w[i+2]==='=')remember(i,fn)
   if(w[i]==='action'){
    const test=compare(i)
    if(test)note(fn,'action',test.value)
   }
   if(w[i]==='if'&&match.has(i+1))branch(i,lines[i],fn)
   if(w[i]==='switch'&&match.has(i+1))cases(i,lines[i],fn)
   if(w[i]==='?')ternary(i,fn)
   if(endings[i])for(const guard of endings[i])active.delete(guard)
   for(const guard of controls.get(i)||[]){
    active.add(guard)
    ;(endings[guard.stop]??=[]).push(guard)
   }
   let guard
   const when=[]
   for(const x of active){
    if(!guard||!x.prior||guard.prior)guard=x
    if(x.test&&(!x.owner||x.owner===binding))when.push(x.test)
   }
   return {guard,context:{...(guard?{conditionLine:guard.line}:{}),...(when.length?{when}:{})}}
  }
 }
}
