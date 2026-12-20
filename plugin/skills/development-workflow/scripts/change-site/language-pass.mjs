import {Worker,MessageChannel,receiveMessageOnPort,workerData} from 'node:worker_threads'

// Keep the existing synchronous scanner API. One bounded in-process worker
// per bounded group, with source text supplied by the inventory.
if(workerData?.genoraGrammarPass){
 const {files,channel,ready,caps}=workerData
 try{
  const {extractLanguages}=await import('./language-symbols.mjs')
  channel.postMessage({result:await extractLanguages(files,caps)})
 }catch{
  channel.postMessage({failed:true})
 }finally{
  channel.close()
  Atomics.store(ready,0,1)
  Atomics.notify(ready,0)
 }
}
import {scanBudget} from './scan-budget.mjs'
function startGroup(files,caps){
 const {port1,port2}=new MessageChannel()
 const ready=new Int32Array(new SharedArrayBuffer(4))
 let worker
 try{
  worker=new Worker(new URL(import.meta.url),{
   execArgv:[],env:{},workerData:{genoraGrammarPass:true,caps,files,channel:port2,ready},transferList:[port2],
   resourceLimits:{maxOldGenerationSizeMb:256}
  })
  worker.on('error',()=>{}) // failure or timeout is reported to the caller below
  const deadline=performance.now()+caps.workerMs
  return {close,receive(){
   const wait=Math.max(0,deadline-performance.now())
   if(Atomics.wait(ready,0,0,wait)==='timed-out')throw Object.assign(Error('Language parser timeout'),{code:'GRAMMAR_TIMEOUT'})
   const report=receiveMessageOnPort(port1)?.message?.result
   if(!report)throw Error('Language parser failed')
   return report
  }}
 }catch(error){close();throw error}
 function close(){
  port1.close()
  port2.close()
  worker?.terminate()
 }
}

import {linkLanguages} from './language-linker.mjs'
import {sourceGroups} from './source-queue.mjs'

// Fragments have no live trees. Resolve once after the last successful
// group so an import into a later group is still visible.
export function parseLanguages(files,products=new Map(),caps=scanBudget().caps,{run,signal,workers=1}={}){
 if(![1,2].includes(workers))throw new RangeError('Use one or two language workers.')
 let peakWorkers=0
 function* results(){
  const load=path=>({path,size:Buffer.byteLength(files.get(path))})
  // Decoding malformed UTF-8 can increase the in-memory byte count.
  const deferredBytes=[]
  const groups=sourceGroups(files.keys(),load,caps,(path,used)=>deferredBytes.push({path,resource:'groupBytes',used}))
  let consecutiveFailures=0
  // Resolve fragments in source order regardless of which worker finishes
  // first. Limit outstanding messages and release workers even on exceptions.
  const pending=[]
  try{
   while(true){
    while(pending.length<workers){
     const next=groups.next()
     if(next.done)break
     const {entries}=next.value
     const group=new Map(entries.map(({path})=>[path,files.get(path)]))
     const task={entries}
     if(!signal?.aborted&&consecutiveFailures<2)try{
      task.job=run?{receive:()=>run(group,caps),close(){}}:startGroup(group,caps)
     }catch{/* startup failure, accounted for below */}
     pending.push(task)
     peakWorkers=Math.max(peakWorkers,pending.filter(t=>t.job).length)
    }
    if(!pending.length)break
    const {entries,job}=pending.shift()
    let failure=signal?.aborted?'cancelled':'worker-unavailable',report
    try{
     if(!signal?.aborted&&job){report=job.receive();consecutiveFailures=0}
     else if(!job)consecutiveFailures++
    }catch(err){
     failure=err.code==='GRAMMAR_TIMEOUT'?'timeout':'worker-unavailable'
     consecutiveFailures++
    }finally{job?.close()}
    if(report){yield report;continue}
    const deferred=entries.map(({path})=>({path,reason:failure}))
    const overflows=failure==='timeout'?entries.map(({path})=>({path,resource:'workerMs',used:caps.workerMs})):[]
    yield {parts:[],parseCount:0,limits:['Bundled language parser unavailable: '+failure],deferred,overflows}
   }
  }finally{for(const task of pending)task.job?.close()}
  if(deferredBytes.length)yield {
   parts:[],parseCount:0,limits:['Decoded sources exceeded the group byte limit.'],
   deferred:deferredBytes.map(({path})=>({path,reason:'groupBytes'})),overflows:deferredBytes
  }
 }
 const result=linkLanguages(results(),products,caps)
 return {...result,peakWorkers}
}
