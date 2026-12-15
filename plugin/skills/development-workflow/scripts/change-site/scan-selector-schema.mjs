import {selectorValue} from './scan-request.mjs'

// A schema can constrain an action only if every variant is a known literal.
// A successful match does not prove that the rest of the payload is valid.
export function actionSchemas({words:w,match,values,lines}){
 const zod=new Set(),known=new Map()
 for(let i=0;i<w.length;i++)if(w[i]==='import'){
  let j=i+1
  while(j<i+64&&w[j]&&w[j]!=='from'&&w[j]!==';')j++
  if(w[j]!=='from'||!/^zod(?:\/v[34])?$/.test(values.get(j+1)||''))continue
  for(let k=i+1;k<j;k++)if(w[k]==='z'||w[k]==='*')zod.add(w[k+1]==='as'?w[k+2]:w[k])
 }
 if(!zod.size)return ()=>{}
 const isCall=(i,type)=>zod.has(w[i])&&w[i+1]==='.'&&w[i+2]===type&&w[i+3]==='('&&match.has(i+3)
 function list(i,read){
  const stop=match.get(i)
  if(w[i]!=='['||!stop||stop-i>4096)return
  const vals=new Set()
  for(let j=i+1;j<stop;){
   const item=read(j)
   if(!item?.values?.length||item.end<j||item.end>=stop)return
   for(const v of item.values)vals.add(v)
   if(vals.size>64)return
   j=item.end+1
   if(j<stop&&w[j]!==',')return
   j++
  }
  return [...vals]
 }
 function literal(i){
  const value=values.get(i)
  if(selectorValue(value))return {values:[value],end:i}
 }
 function field(i){
  const end=match.get(i+3)
  if(isCall(i,'literal')&&end===i+5){
   const item=literal(i+4)
   if(item)return {...item,end}
  }
  if(isCall(i,'enum')&&match.get(i+4)===end-1)return {values:list(i+4,literal),end}
 }
 function object(i){
  if(!isCall(i,'object')||w[i+4]!=='{')return
  const stop=match.get(i+4),end=match.get(i+3)
  if(stop!==end-1||stop-i>4096)return
  let item
  for(let j=i+5;j<stop;j++){
   if(w[j]==='.'&&w[j+1]==='.'||w[j]==='[')return
   if(match.get(j)>j){j=match.get(j);continue}
   if((w[j]==='action'||values.get(j)==='action')&&w[j+1]===':'){
    if(item)return
    item=field(j+2)
    if(!item||![',','}'].includes(w[item.end+1]))return
   }
  }
  if(item?.values?.length)return {values:item.values,end}
 }
 function schema(i){
  if(isCall(i,'discriminatedUnion')&&values.get(i+4)==='action'&&w[i+5]===','&&match.get(i+6)===match.get(i+3)-1)
   return {values:list(i+6,object),end:match.get(i+3)}
  if(isCall(i,'union')&&match.get(i+4)===match.get(i+3)-1)
   return {values:list(i+4,object),end:match.get(i+3)}
  return object(i)
 }
 for(let i=0;i<w.length;i++)if(w[i]==='const'&&w[i+2]==='='&&zod.has(w[i+3])){
  const item=schema(i+3)
  if(item?.values?.length&&(!w[item.end+1]||w[item.end+1]===';'||lines[item.end+1]>lines[item.end]&&w[item.end+1]!=='.'))
   known.set(w[i+1],known.has(w[i+1])?null:item.values)
 }
 return i=>{
  const options=known.get(w[i+3])
  if(!options||w[i+4]!=='.'||!['parse','safeParse'].includes(w[i+5])||w[i+6]!=='(')return
  const end=match.get(i+6)
  if(!end||w[end+1]&&w[end+1]!==';'&&lines[end+1]===lines[end])return
  // Avoid treating an unrelated schema check as dispatch validation.
  if(!w.slice(i+7,Math.min(end,i+22)).some(x=>/^(?:raw|body|payload|input|data|req|request|json)$/i.test(x)))return
  return {allowed:options,safe:w[i+5]==='safeParse',end}
 }
}
