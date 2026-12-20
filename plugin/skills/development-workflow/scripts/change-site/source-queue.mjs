import {discoveryPath,sourceFile} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'

// Preserve explicit ranking, then scheduler-independent lexical order.
export function* sourceQueue(paths,priority=[]){
 const waiting=new Set()
 for(const path of paths)if(sourceFile(path)&&discoveryPath(path)&&sourceAllowed(path,'checkpoint'))waiting.add(path)
 for(const path of priority)if(waiting.delete(path))yield path
 yield* [...waiting].sort()
}

// The reader enforces the individual and scan-wide byte caps. Groups have
// their own high water marks. Oversized entries never displace smaller ones.
export function* sourceGroups(queue,load,{groupFiles,groupBytes},defer){
 let entries=[],bytes=0
 for(const path of queue){
  const entry=load(path)
  if(!entry)continue
  if(entry.size>groupBytes){defer(path,entry.size);continue}
  if(bytes+entry.size>groupBytes){
   yield {entries,bytes}
   entries=[];bytes=0
  }
  if(entry.consume&&!entry.consume())continue
  entries.push(entry)
  bytes+=entry.size
  if(entries.length===groupFiles||bytes===groupBytes){
   yield {entries,bytes}
   entries=[];bytes=0
  }
 }
 if(entries.length)yield {entries,bytes}
}

// The scanner API is synchronous. Pull one group at a time so even a slow
// consumer cannot enqueue work behind itself. Never retain completed groups.
export function consumeGroups(groups,consume){
 let count=0,peakFiles=0,peakBytes=0
 for(const group of groups){
  count++
  peakFiles=Math.max(peakFiles,group.entries.length)
  peakBytes=Math.max(peakBytes,group.bytes)
  const pending=consume(group)
  if(pending?.then)throw new TypeError('Source consumer must be synchronous')
 }
 return {groups:count,peakFiles,peakBytes,peakActive:count?1:0,bufferedGroups:0}
}
