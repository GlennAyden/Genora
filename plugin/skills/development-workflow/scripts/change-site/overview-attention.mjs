import {countLabel} from './ui-status.mjs'
import {technicalURL} from './technical-model.mjs'
import {pendingReview} from './review-state.mjs'
import {reviewLink,reviewIssues} from './navigation.mjs'
import {testLink,recordURL} from './record-links.mjs'
import {statusLabel,diagnostic} from './ui-labels.mjs'
import {coverageHref} from './validation-model.mjs'
import {records,awaitingSelection} from './product-data.mjs'

const rank={Critical:0,High:1,Issue:2,Review:3,Pending:4}
const filters={Documentation:15,Architecture:16,Consistency:17}
const designLink=id=>'?view=Design&screen='+encodeURIComponent(id)
const integrityLabels=new Map([
 ['Legacy project. Only recognized relationships are shown.',{shortTitle:'Legacy project relationships',icon:'box'}],
 ['No previous index to compare revisions.',{shortTitle:'No previous index for comparison',icon:'history'}]
])

export function attentionPage(queue,requested){
 const total=queue.length,size=3,pages=Math.ceil(total/size)
 const page=Math.max(1,Math.min(requested,pages)),start=(page-1)*size
 const items=queue.slice(start,start+size),counts=new Map()
 for(const {priority} of queue)counts.set(priority,(counts.get(priority)||0)+1)
 return {total,pages,page,items,counts,first:total?start+1:0,last:start+items.length}
}

export function attention(m,checks){
 const c=m.content||{},groups=c.health?.groups||[]
 const queue=new Map(),findings=records(c.findings),incidents=records(m.incidents)
 const owner=new Map((m.review?.docs||[]).map(d=>[d.url,m.review.domains.find(name=>name.toLowerCase()===d.key)]))
 const docs=records(m.docs)
 const test=c.testing||{},names=records(m.targets)
 const tests=new Map((c.environmentResults||[]).filter(x=>x.runId).map(x=>[x.runId,x]))
 const target=id=>names.get(id)?.name||id
 function add(id,domain,priority,title,action,href,display){
  const previous=queue.get(id)
  if(!previous||rank[previous.priority]>rank[priority])queue.set(id,{id,domain,priority,title,action,href,...display})
 }
 for(const f of findings.values())if(f.state==='Open'){
  add(f.id,'Validation',f.severity==='Critical'?'Critical':f.blocking||f.severity==='High'?'High':'Issue',
   [f.name||f.id,target(f.platformId)].filter(Boolean).join(' · '),'Inspect finding',testLink('finding',f.id))
 }
 for(const t of m.tasks||[])if(t.status==='Blocked')add(t.id,'Delivery','High',t.name||t.id,'Unblock task',recordURL('tasks',t.id))
 for(const s of m.screens||[]){
  if(awaitingSelection(s))add(s.id,'Experience','Pending',s.name||s.id,'Select design',designLink(s.id))
  else if(s.designStatus==='In Review'||s.options?.length&&s.designPhase==='Exploration')add(s.id,'Experience','Pending',s.name||s.id,'Review design',designLink(s.id))
 }
 for(const [i,r] of checks.results.entries()){
  const d=m.review.domains[i]
  if(r.issues.length)add('review-'+d,d,'Review',d+' · '+countLabel(r.issues.length,'checklist item needs changes','checklist items need changes'),'Review checklist',reviewIssues(d))
  else if(r.stale)add('review-'+d,d,'Review',d+' · earlier checklist revision','Recheck notes',reviewLink(d,pendingReview))
 }
 if(checks.warning&&!checks.results.some(x=>x.stale))add('draft','Review','Review',checks.warning,'Open Review',reviewLink())
 for(const group of groups)for(const row of group.items){
  if(!['issue','review'].includes(row.level))continue
  const {id,message}=row
  if(id&&findings.has(id))continue
  const key=id||group.name+'-'+message
  const priority=row.level==='issue'?'Issue':'Review'
  const point=row.point
  if(tests.has(id)){
   const t=tests.get(id)
   add(id,'Validation',priority,[t.caseId,target(t.platformId),t.environment,t.result].filter(Boolean).join(' · '),'Inspect test run',testLink('run',id))
  }else if(point){
   const label=incidents.get(id)?.name||message
   add(key,point===33?'Delivery':point===32?'Validation':point===31?'Engineering':'Operations',priority,label,point===35?'Review incident':'Inspect checks',technicalURL(point,id))
  }else if(group.name==='Testing'){
   // The matrix and a runtime row can describe the same failing case.
   if(row.caseIds?.some(caseId=>[...tests.values()].some(t=>t.caseId===caseId&&['failed','blocked'].includes(t.result)))&&row.level==='issue')continue
   add(row.caseIds?id+'-'+message:key,'Validation',priority,[id,message].filter(Boolean).join(' · '),'Review coverage',coverageHref(row.kind&&test.matrix?.find(x=>x.featureId===id&&x.kind===row.kind)))
  }else if(group.name==='Decisions and operations'){
   add(key,'Product',priority,message,'Review conflict','?view=Memory&point=24')
  }else{
   const domain=group.name==='Documentation'?(owner.get(docs.get(id)?.url)||'Documents'):group.name==='Integrity'?'Health':'Engineering'
   const source=group.name==='Documentation'&&docs.get(id)?.url
   const display=group.name==='Integrity'?integrityLabels.get(message):
    source&&row.code==='empty'&&docs.get(id).path?{shortTitle:'Missing description in '+docs.get(id).path}:undefined
   add(key,domain,priority,message,source?'Open source':'Inspect '+group.name.toLowerCase(),source||(filters[group.name]?'?view=Health&point='+filters[group.name]:'?view=Health'),display)
  }
 }
 for(const id of c.staleEvidence||[])add(id,'Validation','Review',id+' · Evidence needs review','Review evidence','?view=Testing#evidence')
 for(const item of test.impact?.items||[]){
  const info=test.caseInfo?.[item.caseId]
  if(info?.status==='Lulus'||[...tests.values()].some(t=>t.caseId===item.caseId&&queue.has(t.runId)))continue
  add(item.caseId,'Validation',info?.status==='Gagal'?'Issue':'Review',item.caseId+' · '+statusLabel(info?.status||'Retest required'),'Review affected tests',testLink('case',item.caseId))
 }
 if(test.files?.some(f=>!f.caseIds?.length))add('unmapped','Validation','Review','Some test files are unmapped','Map test files','?view=Testing&tc_unmapped=1#inventory')
 if(m.drift?.length)add('drift','Engineering','Review','Changed sources · '+m.drift.length,'Check source changes','?view=Testing#sources')
 if(!groups.length)for(const msg of c.warnings||[])add(msg,'Health','Review',diagnostic(msg),'Inspect data','?view=Relationships&point=04')
 return [...queue.values()].sort((a,b)=>rank[a.priority]-rank[b.priority])
}
