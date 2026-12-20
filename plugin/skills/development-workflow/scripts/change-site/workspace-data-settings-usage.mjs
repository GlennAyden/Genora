import {measurement,totalOf} from './usage-model.mjs'
import {availability,list,rows,safeHref,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {label,relativePath} from './workspace-data-knowledge-library.mjs'

const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
const total=items=>count(totalOf(items))
const flag=value=>typeof value==='boolean'?value:null

// Resolve a legacy file only by its entire relative path. A broken explicit
// ID must never fall back to a similarly named document.
function documentLookup(knowledge){
 const documents=rows(knowledge.documents)
 const byId=uniqueIndex(documents)
 const byPath=uniqueIndex(documents.map(doc=>({id:doc.path,doc})))
 return (source,name)=>{
  const doc=source.docId==null?byPath.get(name)?.doc:byId.get(source.docId)
  const docId=label(doc?.id)
  if(!docId||doc.ambiguous||byId.get(docId)!==doc)return {docId:null,url:null}
  // report() uses the page label for external references. A heading may
  // contain punctuation forbidden in paths. Only trust the linked title.
  if(!name&&source.domain==='Referensi'&&source.name===doc.title&&label(doc.title)){
   return {name:doc.title,docId,url:safeHref(doc.url)}
  }
  return {docId,url:safeHref(doc.url)}
 }
}

function sourceData(entries,lookup){
 const sources=[],groups=new Map()
 let partial=false
 for(const row of rows(entries)){
  const name=relativePath(row.name)
  const source={name,domain:label(row.domain),tokens:count(row.tokens),...lookup(row,name)}
  if(!source.name)continue
  if(source.tokens==null||!source.domain||row.docId!=null&&!source.docId)partial=true
  sources.push(source)
  if(!groups.has(source.domain))groups.set(source.domain,[])
  groups.get(source.domain).push(source)
 }
 const domains=Array.from(groups,([name,items])=>({name,count:items.length,total:total(items)}))
 const omitted=sources.length!==list(entries).length
 const estimate=omitted?null:total(sources)
 return {sources,domains,total:estimate,state:availability(entries,partial||omitted||!!sources.length&&estimate==null)}
}

function taskData(row,lookup){
 const files=rows(row.files).flatMap(file=>{
  const name=relativePath(file.name)
  return name?[{name,...lookup(file,name),total:count(file.total),selected:count(file.selected),
   stale:flag(file.stale),changed:flag(file.changed),used:flag(file.used),reused:flag(file.reused)}]:[]
 })
 const contextId=safeText(row.contextId)
 const imported=row.actual
 const {numbers,status,reduction}=measurement({total:row.total,selected:row.selected,contextId,
  actual:imported?{input:imported.input,cached:imported.cached,output:imported.output,
   contextId:safeText(imported.contextId)}:null,measurements:list(row.measurements)})
 // Previous, unlinked and log-only ranges are identifiable, but never count
 // as actual usage for this preparation. Input already includes the cache.
 const actual=status==='linked'&&count(numbers?.Total)!=null?
  {input:imported.input,cached:imported.cached,output:imported.output,total:numbers.Total}:null
 return {key:label(row.key),task:label(row.task),date:validDate(label(row.date)),total:count(row.total),
  selected:count(row.selected),reduction,status,actual,files}
}

export function settingsUsage(report,knowledge,waiting){
 const mode=['local','included','excluded'].includes(report?.mode)?report.mode:null
 const lookup=documentLookup(knowledge)
 const entries=Array.isArray(report?.sources)?report.sources:null
 const history=mode!=='excluded'&&Array.isArray(report?.tasks)?report.tasks:null
 const {sources,domains,total,state}=sourceData(entries,lookup)
 const records=rows(history)
 const tasks=records.map(row=>taskData(row,lookup))
 const keys=uniqueIndex(tasks.map(t=>({id:t.key})))
 let partial=tasks.length!==list(history).length
 for(const [i,task] of tasks.entries()){
  if(!keys.has(task.key))task.key=null
  if(!task.key||!task.task||!task.date||task.status==='invalid'||task.status==='linked'&&!task.actual||
    task.files.length!==list(records[i].files).length||task.files.some(f=>f.stale))partial=true
 }
 const taskState=availability(history,partial)
 const usageState=state==='partial'||taskState==='partial'?'partial':
  sources.length||tasks.length?'ready':entries||history?'empty':'unavailable'
 return {usage:{mode,total,sources,domains,tasks},
  availability:{usage:waiting?'pending':usageState,sources:waiting?'pending':state,tasks:waiting?'pending':taskState}}
}
