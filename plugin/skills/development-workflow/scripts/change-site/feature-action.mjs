import {compareFindings} from './health-model.mjs'
import {awaitingSelection,caption} from './product-data.mjs'
import {recordURL,scopedLink,testLink} from './record-links.mjs'

export const inScope=(x,target)=>!target||!x.platformId||target===x.platformId
export const targetName=(f,id)=>f.platforms.find(p=>p.id===id)?.name||id
export const runLink=r=>r.runId?testLink('run',r.runId):testLink('case',r.caseId)
const join=(...xs)=>xs.filter(Boolean).join(' · ')
export function purpose(f,goals){
 const text=[f.outcome,...goals,f.problem,f.scope].find(x=>typeof x==='string'&&x.trim())
 return text?.trim().split(/(?<=[.!?])\s+(?=[A-Z\p{Lu}])/u)[0]||'Outcome not recorded'
}
export function nextAction(f,screens,platform,passport){
 const relevant=x=>inScope(x,platform)
 const issues=f.open.filter(relevant).sort((a,b)=>Number(!!b.blocking)-Number(!!a.blocking)||compareFindings(a,b))
 const failed=f.failed.filter(relevant).sort((a,b)=>Number(a.required===false)-Number(b.required===false)||Number(a.result!=='failed')-Number(b.result!=='failed'))
 const blocked=f.work.find(x=>relevant(x)&&x.status==='Blocked')
 const pending=f.screens.map(id=>screens.get(id)).find(x=>x&&relevant(x)&&awaitingSelection(x))
 const issue=issues[0]
 const context=x=>targetName(f,x.platformId)||(platform?'Feature-wide':'')
 const finding=()=>{
  const run=failed.find(r=>r.caseId===issue.regressionCaseId&&r.platformId===issue.platformId)
  return {title:issue.name||issue.id,level:issue.blocking?'Blocking':'Open finding',risk:true,
   info:join(context(issue),issue.priority,issue.severity,run&&join(run.result==='failed'?'Failed':'Blocked',run.environment)),
   label:'Review finding',href:testLink('finding',issue.id)}
 }
 if(issue?.blocking)return finding()
 if(failed.length){
  const r=failed[0],fail=r.result==='failed'
  return {title:fail?'Test failed':'Test blocked',risk:true,info:join(context(r),r.device,r.environment,r.runId||r.caseId),
   label:fail?'Inspect failed test':'Inspect blocked test',href:runLink(r)}
 }
 if(blocked)return {title:caption(blocked),risk:true,level:'Blocked task',info:context(blocked),label:'Review blocked task',href:recordURL('tasks',blocked.id)}
 if(issue)return finding()
 if(pending)return {title:caption(pending),info:join(context(pending),'Awaiting selection'),label:'Select design',href:recordURL('screens',pending.id)}
 if(f.readiness?.before?.length||!f.requirements.length||!f.criteria.length){
  const missing=f.readiness?.before?.length
  return {title:missing?'Prerequisites incomplete':'Requirements or criteria not mapped',info:platform?'Feature-wide':'',
   label:'Review requirements',panel:missing?'readiness':'requirements'}
 }
 const results=f.runs.filter(r=>!platform||r.platformId===platform)
 if(!f.flags.verified||!results.length||results.some(r=>r.result!=='passed')||(!platform&&f.platforms.some(p=>!results.some(r=>r.platformId===p.id))))
  return {title:!results.length?'Test results not recorded':'Verification incomplete',info:targetName(f,platform),
   label:'Review validation',href:scopedLink('Testing',f.id)}
 if(f.readiness&&!f.readiness.done)return {title:'Completion checks outstanding',info:'Feature-wide',label:'Review readiness',panel:'readiness'}
 return {title:f.readiness?.done?'Completion criteria met':'Criteria verified',label:'Open Feature Passport',href:passport,passport:true}
}

export const readinessLabel=r=>!r?'Not recorded':r.done?'Completion criteria met':r.ready?'Ready for implementation':'Incomplete'

// Preserve the raw gate messages for old builds and diagnostics. Classify only
// known generator checks and never infer an object type from the shape of an ID.
export function checklist(f){
 const r=f.readiness
 if(!r)return []
 const groups={'Prerequisites':[],'Completion':[],'Blockers':[],'Missing evidence':[]}
 const tests=scopedLink('Testing',f.id),integration=scopedLink('Integration',f.id)
 function item(label,group){
  let href
  const issue=f.open.find(x=>label==='Temuan '+x.id)
  const target=f.platforms.find(t=>label.startsWith('Pengujian target ')&&label.endsWith(' · '+t.id))
  if(issue){
   group='Blockers'
   href=testLink('finding',issue.id)
  }else if(label.startsWith('Pengujian')){
   group=/ · (Gagal|Terhambat)$/.test(label)?'Blockers':'Missing evidence'
   href=target?recordURL('targets',target.id):tests
  }else if(label==='Implementasi dengan bukti'){
   group='Missing evidence'
   href=f.taskIds.length?scopedLink('Tasks',f.id):undefined
  }else if(f.endpointIds.some(id=>label==='Integrasi '+id||label==='Kontrak '+id)){
   href=integration
  }else if(label==='Perbaikan review')group='Blockers'
  groups[group].push({label,href})
 }
 for(const label of new Set(r.before||[]))item(label,'Prerequisites')
 for(const label of new Set(r.after||[]))item(label,'Completion')
 return Object.entries(groups)
}
