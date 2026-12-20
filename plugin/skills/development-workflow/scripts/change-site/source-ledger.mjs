// Record only policy-approved structural sources. This ledger covers parsing,
// not runtime behaviour or the number of paths a UI chooses to display.
export function sourceLedger(){
 const files=new Map()
 function mark(path,status,reason){
  files.set(path,{path,status,...reason&&{reason}})
 }
 function readFailure(path,err){
  if(err?.code==='BUDGET'||err?.code==='FILE_LIMIT')mark(path,'deferred',err.code)
  else mark(path,'failed',err?.code==='BINARY'?'binary':'unavailable')
 }
 function finish(accepted,limits,scope){
  for(const path of accepted){
   if(!files.has(path)||files.get(path).status==='partial')continue
   if(limits.length)mark(path,'partial',scope)
   else mark(path,'complete')
  }
 }
 function report(){
  const counts={complete:0,partial:0,failed:0,unsupported:0,deferred:0}
  const results=[...files.values()].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
  for(const row of results)counts[row.status]++
  return {selected:files.size,counts,files:results}
 }
 return {mark,readFailure,finish,report}
}
