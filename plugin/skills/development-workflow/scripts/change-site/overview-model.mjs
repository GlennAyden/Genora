import {domainGuidance} from './domain-guidance.mjs'
import {technicalURL} from './technical-model.mjs'
import {reviewLink} from './navigation.mjs'
import {testLink,recordURL,runtimeLink} from './record-links.mjs'
import {activeChange} from './change-model.mjs'
import {featureStatus,records,completedScreens,healthCounts,knownTaskStatus} from './product-data.mjs'
import {attention} from './overview-attention.mjs'
import {releaseSummary} from './overview-readiness.mjs'
import {statusLabel} from './ui-status.mjs'

const dateValue=at=>typeof at==='string'&&Number.isFinite(Date.parse(at))?Date.parse(at):null
const newest=(a,b)=>(dateValue(b.at)??-Infinity)-(dateValue(a.at)??-Infinity)
const ratio=(list,predicate)=>list.length?list.filter(predicate).length+' / '+list.length:'—'
const link=(id,section='overview')=>'?view=Changes&change='+encodeURIComponent(id)+'&section='+section
const priorities=['Critical','High','Medium','Low']
function firstAction(m,features){
 const product=domainGuidance(m,'Product')
 const brief=product.hasNarrative||m.description||m.scope||m.goals?.length
 const requirements=m.requirements||[]
 const ui=m.content?.hasUI
 let step
 if(!brief&&!features.length&&!requirements.length)
  step=['Define the product brief','Start with one paragraph in product.md. Save the file to see the brief in Studio.','Product','Open Product']
 else if(!features.length)
  step=['Map your first feature','Connect the brief to a stable feature ID in product.md. Keep the original wording.','Product','Open the mapping guide','&pb_help=1']
 else if(!requirements.length)
  step=['Define a requirement','Describe one behavior for '+(features[0].name||features[0].id)+' and link it to the feature in product.md.','Requirements','Open Requirements']
 else if(!m.criteria?.length)
  step=['Add acceptance criteria','Record an observable outcome for a requirement in product.md.','Requirements','Open Requirements']
 else if(ui===true&&!m.flows?.length)
  step=['Map the first user flow','Connect the action and its result in experience.md.','Experience','Open Experience']
 else if(ui===false&&m.capabilities?.some(x=>['api','job','cli'].includes(x)))
  step=['Map the first operation','Describe the trigger, inputs and result in engineering.md.','Integration','Open Integration']
 else step=['Plan the first task','Connect a task in delivery.md to the feature and its acceptance criteria.','Delivery','Open Delivery']
 const [name,detail,view,action,query='']=step
 return {name,detail,view,action,status:'Getting started',href:'?view='+view+query}
}
function currentFocus(m,tasks,changes,start){
 const index=records(tasks)
 const details=items=>{
  const missing=new Set(items.filter(t=>t.status!=='Done').flatMap(t=>t.depends||[]).filter(id=>index.get(id)?.status!=='Done'))
  return {blocked:items.filter(x=>x.status==='Blocked').length,dependencies:missing.size}
 }
 const active=changes.filter(activeChange)
 const rows=active.map(x=>{
  const scoped=(x.scope?.tasks||[]).map(id=>index.get(id)).filter(Boolean)
  return {id:x.id,name:x.title||x.id,status:statusLabel(x.status)||'Open tasks',at:x.at,href:link(x.id,'implementation'),
   priority:x.priority||scoped.find(t=>t.priority)?.priority,total:x.total,done:x.done,...details(scoped)}
 })
 const priority=x=>x.blocked||x.status==='Blocked'?-1:priorities.indexOf(x.priority)<0?4:priorities.indexOf(x.priority)
 const sort=(a,b)=>priority(a)-priority(b)||newest(a,b)
 if(rows.length)return rows.sort(sort).slice(0,3)
 const remaining=tasks.filter(x=>knownTaskStatus(x)&&x.status!=='Done')
 if(remaining.length)return remaining.map(t=>({...details([t]),name:t.name||t.id,id:t.id,status:statusLabel(t.status),priority:t.priority,href:recordURL('tasks',t.id)})).sort(sort).slice(0,3)
 const design=m.screens?.find(s=>s.designPhase==='Awaiting Selection')
 if(design)return [{id:design.id,name:design.name,status:design.designPhase,href:'?view=Design&screen='+encodeURIComponent(design.id)}]
 if(tasks.some(t=>!knownTaskStatus(t)))return [{name:'Check the recorded task states',status:'Status not mapped',href:'?view=Tasks'}]
 const blocker=m.content?.findings?.find(f=>f.state==='Open'&&f.blocking)
 if(blocker)return [{id:blocker.id,name:blocker.name||blocker.id,status:'Blocked',href:testLink('finding',blocker.id)}]
 if(start)return [start]
 return []
}
function activity(m,changes){
 const items=new Map()
 function add(x,href,name=x.name){
  if(!name||dateValue(x.at)===null)return
  const key=JSON.stringify([x.id||name,x.at])
  if(!items.has(key))items.set(key,{name,at:x.at,href,id:x.id,status:statusLabel(x.status||x.state||x.result)})
 }
 const events=new Map(changes.flatMap(g=>(g.events||[]).map(id=>[id,g.id])))
 for(const x of m.content?.memory?.timeline||[])add(x,events.has(x.id)?link(events.get(x.id),'history'):'?view=Memory&point=19')
 for(const e of m.events||[])add(e,events.has(e.id)?link(events.get(e.id),'history'):'?view=Changes')
 const cases=records(m.cases),targets=records(m.targets)
 for(const r of m.runs||[])add(r,testLink('run',r.id),[cases.get(r.caseId)?.name||r.caseId,targets.get(r.platformId)?.name||r.platformId,r.environment].filter(Boolean).join(' · '))
 for(const x of m.incidents||[])add(x,technicalURL(35,x.id))
 for(const x of m.releases||[])add(x,recordURL('releases',x.id))
 for(const x of changes)if(!x.events?.length)add(x,link(x.id),x.title)
 const recent=[...items.values()].sort(newest).slice(0,5)
 if(recent.length)return recent
 return (m.history||[]).filter(x=>typeof x==='string'&&x.trim()).slice(-5).reverse().map(name=>({name,href:'?view=Releases'}))
}
function recommendations({queue,setup,focus,features,tasks,release,counts,m,legacy}){
 const actions=new Map()
 function add(label,href){if(!actions.has(href))actions.set(href,{label,href})}
 if(setup){
  add(focus[0].name,focus[0].href)
  add('Explore project documents','?view=Documents')
  return [...actions.values()]
 }
 const c=m.content||{}
 const blocker=c.findings?.find(f=>f.state==='Open'&&f.blocking)
 if(blocker)add('Resolve '+blocker.id+(blocker.regressionCaseId?' and rerun '+blocker.regressionCaseId:''),testLink('finding',blocker.id))
 const failed=release.platforms.filter(t=>t.state==='Blocked')
 if(failed.length)add('Recheck affected targets · '+failed.map(t=>t.name).join(', '),runtimeLink(failed.length===1?failed[0].id:null))
 if(queue.some(q=>q.href.startsWith(reviewLink())))add('Resolve outstanding checklist items',reviewLink())
 if(m.incidents?.some(x=>x.state==='Open'))add('Confirm recovery for open incidents','?view=Technical&point=35')
 if(tasks.some(t=>t.status==='Blocked'))add('Resolve task prerequisites','?view=Tasks')
 const pending=queue.find(x=>x.href.startsWith('?view=Design&screen='))
 if(pending)add('Decide the next design for '+pending.title,pending.href)
 if(c.staleEvidence?.length)add('Refresh outdated or missing evidence','?view=Testing#evidence')
 if(c.memory?.conflicts?.length)add('Resolve conflicting decisions','?view=Memory&point=24')
 if(features.some(f=>!f.criteria?.length))add('Complete acceptance criteria','?view=Features')
 if(legacy&&tasks.some(t=>!knownTaskStatus(t)))add('Confirm legacy task statuses','?view=Tasks')
 if(focus.length&&!legacy&&focus[0].status!=='Blocked')add('Continue '+(focus[0].id||focus[0].name),focus[0].href)
 if(!legacy&&release.gates.some(g=>g.label==='Validation'&&g.status!=='Met'))add('Check required tests','?view=Testing#coverage')
 if(m.releases?.length&&release.distributionState!=='Verified')add('Verify distribution evidence','?view=Technical&point=33')
 if(legacy&&m.docs?.length)add('Review available documents','?view=Documents')
 if(counts.review)add('Inspect items needing review','?view=Health&level=review')
 if(counts.unknown)add('Check missing evidence','?view=Health&level=unknown')
 if(!actions.size)add('Review project status','?view=Health')
 return [...actions.values()].slice(0,4)
}
export function overview(m,checks){
 const c=m.content||{},tasks=(m.tasks||[]).filter(t=>t.status!=='Cancelled')
 const changes=c.changePages?.items||[],features=c.features||[],cases=Object.values(c.testing?.caseInfo||{})
 const screens=m.screens||[],health=c.health?.groups||[]
 const counts=healthCounts(health.flatMap(g=>g.items))
 const legacy=!m.schemaVersion
 const queue=attention(m,checks)
 const release=releaseSummary(m,checks)
 const active=[screens,m.tasks,changes,m.endpoints,m.services,m.releases,m.cases,m.runs,m.history,
  m.incidents,m.events,m.evidence,m.monitors,m.decisions,c.findings,c.environmentResults,c.staleEvidence]
 const setup=m.schemaVersion===1&&!counts.issue&&!checks.warning&&!c.integrity?.blocked&&release.state!=='Blocked'&&
  !checks.results.some(x=>x.checked||x.issues.length||x.stale)&&!active.some(xs=>xs?.length)&&
  !queue.some(x=>['High','Critical','Issue'].includes(x.priority))
 const focus=currentFocus(m,tasks,changes,setup?firstAction(m,features):null)
 const recent=activity(m,changes)
 const actions=recommendations({queue,setup,focus,features,tasks,release,counts,m,legacy})
 const index=records(tasks)
 const unmapped=tasks.some(t=>!knownTaskStatus(t))
 const metrics=[
  features.length||!screens.length?['Features',ratio(features,f=>featureStatus(f,index)==='Terverifikasi'),features.length?'Verified':'No mapped features','?view=Features']:
   ['Screens',completedScreens(screens)+' / '+screens.length,'Done with evidence','?view=ScreenMap'],
  ['Tasks',unmapped?String(tasks.length):ratio(tasks,t=>t.status==='Done'),unmapped?'Recorded · status unmapped':tasks.length?'Completed':'No active tasks','?view=Tasks'],
  ['Open issues',health.length?String(counts.issue):'—',health.length?'Health findings':'Not assessed','?view=Health&level=issue'],
  ['Validation',ratio(cases,x=>x.status==='Lulus'),cases.length?'Passed cases':'No mapped cases','?view=Testing']
 ]
 const domains=m.review.domains.map((name,i)=>{
  const r=checks.results[i],attention=queue.filter(x=>x.domain===name)
  const blocked=attention.some(x=>['High','Critical','Issue'].includes(x.priority))
  const status=blocked?'Issue':setup&&!r.checked&&r.total?
   (name==='Product'&&(features.length||m.requirements?.length||domainGuidance(m,name).hasNarrative)?'Started':
    name==='Product'||focus[0]?.view===name?'Getting started':name==='Validation'||name==='Operations'?'Not assessed':'Not started')
   :attention.length||r.stale?'Needs review':!r.total?'Not applicable':!r.checked?'Not assessed':r.passed===r.total?'Checks passed':'In review'
  return {name,status,passed:r.passed,total:r.total,count:attention.length,href:'?view='+name}
 })
 const technologies=[...new Set((m.targets||[]).map(x=>x.technology).filter(Boolean))]
 const version=m.projectVersion||(!m.schemaVersion&&typeof m.version==='string'?m.version:null)
 const updated=dateValue(m.updatedAt)===null?null:m.updatedAt
 return {metrics,queue,release,focus,recent,actions,domains,counts,technologies,version,updated,legacy,setup}
}
