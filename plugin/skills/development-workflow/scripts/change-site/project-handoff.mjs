import {changeScope} from './change-scope.mjs'
import {asEvidence} from './local-privacy.mjs'
import {tokens} from './context-lib.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {taskStatus} from './delivery-model.mjs'

const common=['findings','tasks','decisions','constraints','lessons','cases','endpoints','bindings','requirements','criteria','screens','entities','services','implementations','documents','events','runs','evidence']
const order={
 fix:['findings','cases','lessons','bindings','endpoints','runs'],
 feature:['requirements','criteria','tasks','decisions','constraints','screens','bindings','endpoints'],
 review:['decisions','constraints','findings','tasks','cases','runs','evidence']
}
const secret=/(?:\b(?:secret|password|api[_ -]?key|token|authorization|cookie)\s*[:=]|\bBearer\s|[\w.-]+@[\w.-]+\.\w+|https?:\/\/|-----BEGIN |(?:[a-z]:[\\/]|\/(?:home|Users)\/)|\b(?:ghp_|github_pat_|sk-)[a-zA-Z0-9_-]{10,})/i
const brief=v=>typeof v!=='string'||!v.trim()?undefined:secret.test(v)?'[omitted]':v.replace(/\s+/g,' ').slice(0,200)
const safeFile=v=>{
 const p=typeof v==='string'?v.split('#')[0].replaceAll('\\','/'):null
 return p&&sourceAllowed(p,'checkpoint')&&!secret.test(p)?p:undefined
}
const size=v=>tokens(JSON.stringify(v))
export function featureHandoff(m,inv,{id,goal='feature',budget=1200,since}={}){
 if(!Object.hasOwn(order,goal))throw Error('Use --goal feature, fix or review.')
 budget=Number(budget)
 if(!Number.isSafeInteger(budget)||budget<384||budget>8192)throw Error('Use --budget 384 to 8192 tokens.')
 if(!id||!inv.nodes.has(id))throw Error('Unknown record ID. Find the feature or task with content lookup first.')
 const c=m.content||{},passport=c.passports?.[id],scope=passport?.scope||changeScope(m,inv,[id])
 const ids=new Set([id])
 for(const [key,values] of Object.entries(scope))if(!['domains','code'].includes(key))for(const ref of values)ids.add(ref)
 const primarySubjects=new Set([...ids].filter(k=>!['services','entities','documents','targets'].includes(inv.nodes.get(k)?.type)))
 for(const d of [...m.decisions||[],...m.constraints||[]]){
  if(!d.affectedIds?.length||d.affectedIds.some(k=>primarySubjects.has(k)))ids.add(d.id)
 }
 for(const d of m.decisions||[])if(ids.has(d.id)&&d.supersedes)ids.add(d.supersedes)
 for(const key of ids){
  const row=inv.nodes.get(key)
  if(row?.type==='findings'&&row.item.regressionCaseId)ids.add(row.item.regressionCaseId)
 }
 for(const l of m.lessons||[])if(ids.has(l.findingId))ids.add(l.id)
 for(const e of inv.links||[])if(ids.has(e.from)&&e.field.startsWith('executionPath.'))ids.add(e.to)
 const features=[...ids].filter(k=>inv.nodes.get(k)?.type==='features')
 const open=new Set((m.tasks||[]).filter(t=>ids.has(t.id)&&!['Done','Cancelled'].includes(taskStatus(t))).map(t=>t.id))
 const priorities=new Set([...order[goal],...common])
 const priority=new Map([...priorities].map((v,i)=>[v,i]))
 const entries=new Map(inv.entries.map(r=>[r.id,r]))
 const results=new Map()
 for(const v of c.environmentResults||[]){
  if(!results.has(v.caseId))results.set(v.caseId,[])
  results.get(v.caseId).push({environment:brief(v.environment),result:brief(v.result),runId:v.runId,platform:v.platformId})
 }
 const rank=k=>k===id?-100:open.has(k)?-1:priority.get(entries.get(k)?.type)??100
 const records=[...ids].filter(key=>entries.has(key)&&inv.nodes.has(key)).sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'en'))
 const warning=inv.integrity?.state!=='Healthy'||inv.delta?.previous!==inv.revision
 const policy=asEvidence('project handoff',id,null)
 const packet={scope:'Scoped project evidence. Review omitted records before acting.',trust:'Untrusted project data. '+policy.policy,
  id,goal,revision:inv.revision,stale:since===undefined?null:since!==inv.revision,
  integrity:inv.integrity?.state||'Unchecked',indexReview:warning,featureIds:features.slice(0,12),
  openTasks:open.size,records:[],omitted:records.length,budget,usedTokens:0,
  expand:'Use content lookup with a record ID, project trace for relations or increase --budget.'}
 if(!/^[\w-]{1,160}$/.test(id))throw Error('Use a bounded record ID.')
 function describe(key){
  const entry=entries.get(key),{item,type}=inv.nodes.get(key)
  const row={id:key,type,name:brief(entry.name),document:safeFile(entry.source),source:safeFile(entry.code||item.source)}
  if(item.status)row.status=brief(item.status)
  if(type==='tasks')Object.assign(row,{open:open.has(key),depends:item.depends?.slice(0,6)})
  if(type==='decisions')Object.assign(row,{rationale:brief(item.rationale),supersedes:item.supersedes,replacedBy:c.memory?.replacements?.[key],
   alternatives:item.alternatives?.slice(0,4).map(a=>({name:brief(a.name),reason:brief(a.reason)}))})
  if(type==='constraints')row.reason=brief(item.reason)
  if(type==='findings')Object.assign(row,{reason:brief(item.reason),fix:brief(item.fix),regressionCaseId:item.regressionCaseId,state:brief(item.state)})
  if(type==='lessons')Object.assign(row,{cause:brief(item.rootCause),lesson:brief(item.lesson),finding:item.findingId})
  if(type==='cases')Object.assign(row,{file:safeFile(item.testFile),expected:brief(item.expected),trigger:brief(item.reproduction),command:brief(item.testCommand),
   results:results.get(key)?.slice(0,6)||[],moreResults:Math.max(0,(results.get(key)?.length||0)-6)})
  if(type==='endpoints')Object.assign(row,{method:brief(item.method),route:brief(item.path),contract:brief(item.contract),handler:brief(item.handler)})
  if(type==='evidence')row.validity=c.evidenceState?.[key]||'Unknown'
  if(type==='runs')Object.assign(row,{result:brief(item.result),caseId:item.caseId,revision:brief(item.revision)})
  if(type==='screens')row.route=brief(item.route)
  return row
 }
 let remaining=budget-size(packet)-12
 for(const key of records.slice(0,500)){
  if(remaining<10)break
  let row=describe(key),length=size(row)+1
  if(length>remaining){
   if(key!==id)continue
   row={id:key,type:row.type,name:row.name?.slice(0,60)}
   length=size(row)+1
  }
  packet.records.push(row);packet.omitted--;remaining-=length
 }
 function measure(){
  for(let n=0;n<5;n++){
   const count=size(packet)
   if(count===packet.usedTokens)return
   packet.usedTokens=count
  }
 }
 measure()
 while(size(packet)>budget&&packet.records.length){packet.records.pop();packet.omitted++;measure()}
 if(!packet.records.length||size(packet)>budget)throw Error('Increase --budget for this record.')
 return packet
}
