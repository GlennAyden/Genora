import {localReviewJSON} from './scan-review.mjs'
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const targets=new Set(['web','android','ios','windows','macos','linux','cli','embedded','server'])
const verbs=new Set(['GET','POST','PATCH','PUT','DELETE','HEAD','OPTIONS'])
function fields(obj,names){
 return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===names.length&&names.every(k=>Object.hasOwn(obj,k))
}
const schema=['revision','target','action','operation','branch','method','status','run','reviewer']
export function readObservations(file,target){
 if(file===undefined&&target===undefined)return
 if(!targets.has(target)||!file)throw Error('Provide --observations <local.json> and --trace-target <platform> together.')
 const data=localReviewJSON(file,'observations')
 const valid=row=>fields(row,schema)&&['revision','action','operation','branch','run','reviewer'].every(k=>digest(row[k]))&&
  targets.has(row.target)&&verbs.has(row.method)&&Number.isInteger(row.status)&&row.status>=100&&row.status<=599
 if(!fields(data,['version','events'])||data.version!==1||!Array.isArray(data.events)||
    data.events.length>1024||!data.events.every(valid))
  throw Error('Invalid masked HTTP observations v1. Supply only approved fields and up to 1024 events.')
 return {target,events:data.events}
}
export function observeFlow(flow,input){
 if(!input)return
 const nodes=new Map(flow.nodes.map(n=>[n.id,n]))
 const aliases=new Map()
 const alias=(type,id)=>{
  const key=type+':'+id
  if(!aliases.has(key))aliases.set(key,type+'-'+(aliases.size+1))
  return aliases.get(key)
 }
 const candidates=new Map(),links=[],unmatched=[],reviews=[],statuses=new Map()
 const key=e=>[e.action,e.operation,e.branch,e.method].join('/')
 for(const path of flow.paths||[])if(path.trace){
  const id=key(path.trace)
  candidates.set(id,candidates.has(id)?null:path)
 }
 for(const [index,row] of input.events.entries()){
  const path=candidates.get(key(row))
  const reason=row.revision!==flow.evidence.revision?'stale revision':
   row.target!==input.target?'different target':path===null?'ambiguous path':!path?'context mismatch':undefined
  if(reason){unmatched.push({index,reason});continue}
  const branch=path.trace.branch,expected=nodes.get(path.to)?.status
  if(!statuses.has(branch))statuses.set(branch,new Set())
  statuses.get(branch).add(row.status)
  links.push({index,branch,status:row.status,run:alias('run',row.run),reviewer:alias('reviewer',row.reviewer),
   result:expected==null?'unverified':expected===row.status?'consistent':'conflict',...expected?{expected}:{}})
 }
 for(const link of links){
  if(link.result==='conflict')reviews.push({index:link.index,reason:'status differs from static branch'})
  if(statuses.get(link.branch).size>1)reviews.push({index:link.index,reason:'local reports disagree'})
 }
 flow.observations={reviews,origin:'local test report',target:input.target,received:input.events.length,links,unmatched,
  current:input.events.filter(e=>e.revision===flow.evidence.revision&&e.target===input.target).length,
  basis:'Masked local records supplied for review. No application was executed by the scanner.'}
}
