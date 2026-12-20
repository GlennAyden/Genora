// Hard limits are local. Analysis callers may narrow them for smaller jobs.
// Events include only paths that passed the structural source policy.
const defaults={groupFiles:128,groupBytes:1024*1024,files:2000,bytes:4*1024*1024,fileBytes:512*1024,workerMs:20000,
 symbols:12000,calls:24000,unresolved:8000,fileSymbols:6000,fileCalls:10000}
export function scanBudget(options={}){
 const caps={}
 for(const [key,max] of Object.entries(defaults)){
  const value=options[key]??max
  if(!Number.isSafeInteger(value)||value<1||value>max)throw new RangeError('Invalid scan budget: '+key)
  caps[key]=value
 }
 caps.pending=caps.calls+caps.unresolved
 const events=new Map()
 function hit(scope,resource,used,path){
  const key=scope+'/'+resource
  if(!events.has(key))events.set(key,{scope,resource,limit:caps[resource],used,firstPath:path,affected:0})
  events.get(key).affected++
 }
 return {caps,hit,report:()=>({caps,events:[...events.values()]})}
}
