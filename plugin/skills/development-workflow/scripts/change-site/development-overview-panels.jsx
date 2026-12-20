import React from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'

const joined=values=>values?.filter(Boolean).join(' · ')
const targetName=t=>t?.name||t?.platformId||t?.targetId
const targetNames=targets=>joined(targets?.map(targetName))
const refs=items=>joined(items?.map(r=>r.id))
const progressText=p=>p&&p.done+' of '+p.total+' tasks'+(p.percent!=null?' · '+p.percent+'%':'')

function Facts({rows}){
 const present=rows.filter(([,v])=>v!==null&&v!==undefined&&v!=='')
 return present.length?<dl>{present.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>:null
}
function Destination({intent,children,primary=false}){
 const {demo,follow}=useDevelopment()
 if(!intent||intent.enabled===false)return intent?.reason?<p className="gdo-message">{intent.reason}</p>:null
 if(intent.area==='workspace'){
  if(demo)return <p className="gdo-message">This simulation is separate from your project. Workspace links are available in project mode.</p>
  return <Button kind={primary?'primary':''} href={intentURL(intent)} target="_blank" rel="noopener"
   aria-label={intent.page+' (opens in a new tab)'}>{children} ↗</Button>
 }
 return <Button kind={primary?'primary':''} onClick={()=>follow(intent)}>{children}</Button>
}
function Sheet({note,rows,children,actions}){
 return <div className="gdo-sheet">{note&&<p>{note}</p>}
 {rows&&<Facts rows={rows}/>}{children}
 {actions&&<div className="gw-bar">{actions}</div>}</div>
}

export function Guidance(){
 const {go,demo}=useDevelopment()
 return <Sheet note="Describe the outcome you want in your AI tool. Include what should change, who it affects and what the result should look like.">
 <h3>Follow the work</h3><p>Review the request and scope before continuing. The focus card opens the current stage. The roadmap shows how the tasks fit together.</p>
 <h3>Check the evidence</h3><p>Open each item under Needs attention to see the decision or evidence still needed. Completed tasks alone do not establish release readiness.</p>
 {!demo&&<p>Try a separate example without changing your project.</p>}
 <Button kind="primary" onClick={()=>go('new-development',{},true)}>Try a request</Button>
 </Sheet>
}

export function SummarySheet({bucket,caption,note,count}){
 const {pageData:d,url}=useDevelopment()
 const rows=bucket==='blocked'?d.active.filter(w=>w.bucket==='blocked'):d[bucket]
 return <Sheet note={note} rows={[[caption,count??'Not reported'],['All developments',d.summary.all]]}
 actions={<Button kind="primary" href={url('all-developments',{status:bucket})}>View {caption.toLowerCase()} work</Button>}>
 {rows?.length>0&&<div>{rows.map(w=><div key={w.id} className="gw-row"><span>{w.title}<small>{w.id}</small></span>{w.status}</div>)}</div>}
 </Sheet>
}

export function WorkSheet({work}){
 const {url,pageData:d}=useDevelopment()
 const attention=d.queue.filter(item=>item.ref?.kind==='change'&&item.changeId===work.id)
 return <Sheet note={work.goal} rows={[
  ['Development',work.id],['Status',work.status],['Stage',work.stage],['Targets',targetNames(work.targets)],
  [work.progressBasis==='scope'?'Scope':'Progress',progressText(work.progress)]
 ]} actions={<><Button kind="primary" href={url('overview',{change:work.id})}>View focus</Button>
 <Destination intent={work.destination}>Development path</Destination>
 {attention.length===1&&<Destination intent={attention[0].destination}>Review details</Destination>}</>}>
 {attention.map(item=><p key={item.id}>{joined([item.reason,item.impact])}</p>)}
 </Sheet>
}

export function TaskSheet(){
 const {pageData:{focus:f,taskPeek:t,actions:a}}=useDevelopment()
 const history=t.attempts.filter(attempt=>!attempt.current)
 return <Sheet note={f.goal} rows={[
  ['Development',joined([f.changeId,f.title])],['Task',joined([t.task?.id,t.task?.status])],
  ['Attempt',joined([t.attempt,t.attemptStatus])],['Step',joined([t.stepPosition!=null?t.stepPosition+(t.stepTotal?' of '+t.stepTotal:''):null,t.step])],
  ['Requirements',refs(t.requirements)],['Criteria',joined(t.task?.criterionIds)],['Decision owner',t.decisionOwner],
  ['Targets',targetNames(f.targets)],['Last evidence',f.lastProof&&joined([f.lastProof.ref?.id,f.lastProof.result,f.lastProof.validity,targetName(f.lastProof.target)])]
 ]} actions={<><Destination primary intent={a.detail}>Task detail</Destination>
 {a.continue?.page==='implementation'&&<Destination intent={a.continue}>Continue development</Destination>}
 <Destination intent={a.plan}>Plan &amp; scope</Destination></>}>
 {history.length>0&&<div><h3>Attempt history</h3><Facts rows={history.map(v=>['Attempt '+v.id,joined([v.status||'Status unknown',v.revision])])}/></div>}
 </Sheet>
}

export function RequestSheet(){
 const {pageData:{focus:f,taskPeek:t,actions:a}}=useDevelopment()
 return <Sheet note={t?.requestExcerpt} rows={[
  ['Development',joined([f.changeId,f.title])],['Goal',f.goal],['Source',f.request?.id],['Targets',targetNames(f.targets)]
 ]} actions={<Destination primary intent={a.request}>Review request</Destination>}/>
}

export function PlanSheet(){
 const {pageData:{focus:f,actions:a}}=useDevelopment()
 return <Sheet note={f.goal} rows={[
  ['Development',joined([f.changeId,f.title])],['Stage',f.stage],['Progress',progressText(f.progress)],
  ['Targets',targetNames(f.targets)],['Task',f.taskId]
 ]} actions={<><Destination primary intent={a.plan}>View plan</Destination>
 <Destination intent={a.roadmap}>View roadmap</Destination></>}/>
}

export function IssueSheet({item}){
 const t=item.target
 return <Sheet note={item.impact} rows={[
  ['Reason',item.reason],['Priority',item.priority],['Development',item.changeId],['Reference',item.ref?.id],
  ['Target',targetName(t)],['Environment',t?.environment],['Device',t?.device],['Build',t?.build],['Revision',t?.revision]
 ]} actions={<Destination primary intent={item.destination}>Review {item.ref?.kind||'details'}</Destination>}>
 {!item.destination&&<p>There is no confirmed link to this record.</p>}
 </Sheet>
}

export function MilestoneSheet({item}){
 return <Sheet note={item.name} rows={[
  ['Development',item.changeId],['Due',item.dueAt||'Date not set'],['Target',item.targetId],
  ['Progress',progressText(item.progress)],['Tasks',joined(item.taskIds)]
 ]} actions={<Destination primary intent={item.destination}>View roadmap</Destination>}>
 {item.orderConflict&&<p>Milestone order is uncertain. Check the task sequence in Roadmap.</p>}
 </Sheet>
}

export function DependencySheet({item}){
 return <Sheet note={item.reason} rows={[
  ['Dependency',item.title],['Reference',item.ref?.id],['Development',item.changeId]
 ]} actions={<Destination primary intent={item.destination}>View dependency</Destination>}/>
}

export function ActivitySheet({item}){
 const t=item.target
 return <Sheet note={item.label} rows={[
  ['Event',item.event?.id],['Time',item.at],['Development',item.changeId],['Target',targetName(t)],
  ['Environment',t?.environment],['Device',t?.device],['Revision',t?.revision]
 ]} actions={<Destination primary intent={item.destination}>Review details</Destination>}/>
}

export function ProjectHealthSheet(){
 const {data,pageData:{projectHealth:h,queue}}=useDevelopment()
 const missing=queue.filter(item=>item.ref.kind==='criterion'&&item.target)
 return <Sheet note="This report covers the simulated project. A result on one target does not verify another."
 rows={[['Project',data.project.title],['Revision',h.revision],['Checks',h.total??'Not reported'],
  ['Needs review',h.counts?.review],['Unknown',h.counts?.unknown]]}>
 {missing.map(item=><p key={item.id}>{joined([targetName(item.target),item.ref.id,item.reason])}</p>)}
 </Sheet>
}

export function ReadinessSheet(){
 const {pageData:{release,actions}}=useDevelopment()
 return <Sheet note="Release checks apply to each target separately." actions={
  <Destination primary intent={actions.releases}>View release checks</Destination>}>
 <Facts rows={release.gates.map(g=>[g.label,joined([g.status,g.reason])])}/>
 {release.platforms.map(p=><div key={p.id}><h3>{p.name}</h3><Facts rows={[
  ['Readiness',p.state],['Reason',p.reason]
 ]}/></div>)}
 </Sheet>
}
