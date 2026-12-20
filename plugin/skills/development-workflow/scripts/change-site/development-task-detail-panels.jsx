import React from 'react'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'

export const join=(...parts)=>parts.filter(Boolean).join(' · ')
const number=i=>String(i+1).padStart(2,'0')
export function tone(status){
 return ({Done:'good',Passed:'good',Failed:'error',Blocked:'warning',Reopened:'warning',
  Retest:'warning','In progress':'active'})[status]
}
export function Card({title,text,tone,children}){
 return <div className="gdt-card" data-tone={tone}>
 {title&&<h3>{title}</h3>}
 {text&&<p>{text}</p>}
 {children}
 </div>
}

function Row({mark,title,note,color,click,href,tab}){
 const Tag=href?'a':click?'button':'div'
 return <Tag className="gdt-row" data-tone={color} data-task-tab={tab}
  href={href||undefined} onClick={click}>
 <span>{mark}</span><span>{title}
 {note&&<small className={note.length>32?'gdt-long':undefined}>{note}</small>}</span>
 <span aria-hidden="true">{click||href?'›':''}</span>
 </Tag>
}

// All external references must come through the adapter's verified Studio intents.
// A simulation must never navigate to a like-named object in a real workspace.
function Destination({to,title,note,mark='↗',color,tab}){
 const {demo}=useDevelopment()
 const local=demo&&to?.area==='workspace'
 const href=!local&&intentURL(to,demo)
 return <Row href={href} mark={mark} title={title} tab={tab} color={color}
  note={join(note,!href&&(local?'Simulation only':to?.reason||'Source unavailable'))}/>
}
function Related({items,kind}){
 const {data,pageData:d}=useDevelopment()
 const cycle=new Set(data.roadmap.edges.filter(e=>e.issue==='Dependency cycle'&&
  (e.from===d.task.id||e.to===d.task.id)).map(e=>e.from===d.task.id?e.to:e.from))
 return items.map(item=>cycle.has(item.id)?
  <Row key={item.id} mark={item.id} title={item.title||item.id} note={join(kind,'Dependency cycle')} color="warning"/>:
  <Destination key={item.id} mark={item.id} title={item.title||item.id}
   note={join(kind,item.label||item.status,item.external&&'Outside scope')} color={tone(item.label||item.status)} to={item.destination}/>)
}
function availability(name,state){
 if(state==='pending')return 'Loading '+name+'…'
 if(state==='empty')return 'No '+name+' recorded.'
 return name[0].toUpperCase()+name.slice(1)+' unavailable.'
}
function CompletionAction({d,show}){
 const {demo}=useDevelopment()
 if(!d.completion)return null
 const allowed=demo&&d.completion?.allowedInDemo&&d.task.status!=='Cancelled'
 if(!allowed)return <Row mark="i" title="Completion checks" note="Read only · Status follows the source" click={()=>show('completion')}/>
 return <Row mark="✓" title="Try to complete" note="Check remaining requirements" click={()=>show('completion')}/>
}
function HistoryAction({d,show}){
 return d.availability.evidence!=='denied'&&d.attempts.length>0&&<Row mark="↺" title="Attempt history"
 note={d.latestAttemptId?'Latest attempt '+d.latestAttemptId:'Latest attempt unknown'} click={()=>show('history')}/>
}

function Steps({d,show}){
 const {detail,steps,attempts,selectedAttemptId,latestAttemptId}=d
 const failed=attempts.find(a=>a.id===detail.reopenedByAttemptId)
 const old=selectedAttemptId&&selectedAttemptId!==latestAttemptId
 return <>
 {old&&<Card title="Historical attempt" text={join(selectedAttemptId,latestAttemptId&&'Latest attempt '+latestAttemptId)}/>}
 {detail.blockReason&&<Card title="Blocked" tone="warning" text={detail.blockReason}/>}
 <Related items={detail.prerequisites} kind="Prerequisite"/>
 {steps.map((s,i)=><Row key={i} mark={number(i)} title={s.title} color={tone(s.status)}
  note={join(s.status||'Status not recorded',s.repair&&'Repair')} click={()=>show('step',i)}/>)}
 {!steps.length&&<Card text={availability('steps',d.availability.steps)}/>}
 {failed&&d.availability.evidence!=='denied'&&<Row mark="!" title="Why reopened?" color="error" note={join('Attempt '+failed.id,failed.status)} click={()=>show('failure')}/>}
 {!old&&<CompletionAction d={d} show={show}/>}
 <HistoryAction d={d} show={show}/>
 <Related items={detail.consumers} kind="Depends on this task"/>
 {detail.owner&&<Card title="Owner" text={detail.owner}/>}
 </>
}
function Step({d,i,show}){
 const s=d.steps[i]
 if(!s)return <Card title="Step unavailable"/>
 const link=d.links.find(l=>l.id===s.source?.id&&l.kind===s.source?.kind)
 return <>
 <Card title={join('Step '+number(i),s.title)} text={join(s.status||'Status not recorded',s.repair&&'Repair')} tone={tone(s.status)}>
 {s.result&&<p>{s.result}</p>}{s.note&&<p>{s.note}</p>}
 </Card>
 {s.source&&<Destination title="Open source" note={link?.title||s.source.id} to={link?.destination||s.source.destination}/>}
 {s.repair&&d.availability.evidence!=='denied'&&<Row mark="↗" title="Review repair" click={()=>show('repair')}/>}
 {d.steps[i+1]&&<Row mark={number(i+1)} title={d.steps[i+1].title} note={d.steps[i+1].status} click={()=>show('step',i+1)}/>}
 </>
}

function Proofs({items}){
 return items.map((proof,i)=>{
  const t=proof.target
  return <Card key={i} title={join(proof.caseId,proof.result,proof.validity,proof.historical?'Historical':proof.contextOnly?'Context only':null)}
   text={join(t?.name,t?.device,t?.environment,t?.revision)}>
   <p>{join(proof.runId,proof.ref?.id,proof.at)}</p>
   {proof.reason&&<p>{proof.reason}</p>}
   {proof.destination&&<Destination title="View in Quality" to={proof.destination}/>}
  </Card>
 })
}
function Attempt({d,a}){
 if(!a)return <Card title="Attempt unavailable"/>
 const latest=a.id===d.latestAttemptId
 return <>
 <Card title={join('Attempt '+a.id,a.status,a.revision)} tone={tone(a.status)}
  text={join(latest?'Latest attempt':d.latestAttemptId?'Historical attempt':'Order unknown',a.at)}>
 {a.cause&&<p>{a.cause}</p>}{a.repair&&<p>{a.repair}</p>}{a.summary&&<p>{a.summary}</p>}
 </Card>
 <Proofs items={a.proofs}/>
 {!a.proofs.length&&<Card text="No accessible test result is linked to this attempt."/>}
 {a.id!==d.selectedAttemptId&&<Destination to={a.destination} title={'View attempt '+a.id} tab="evidence"/>}
 </>
}
function Attempts({d,show,history=false}){
 const test=d.reproduction
 return d.attempts.map((a,i)=>{
  const repairing=a.repair&&a.status==='Retest'
  const targets=new Set(a.proofs.map(p=>p.target?.name).filter(Boolean))
  const platform=targets.size===1?[...targets][0]:null
  const name=repairing?'Repair in progress':join(a.status||'Attempt',a.status==='Failed'&&platform)
  return <Row key={a.id} mark={a.id} title={history?join('Attempt '+a.id,a.status):name}
   color={tone(a.status)} note={history?join(a.revision,!d.latestAttemptId?'Order unknown':a.id===d.latestAttemptId?'Latest':'Historical'):
    join(test?.criterionId,a.revision,a.cause||a.summary)} click={()=>show('attempt',i)}/>
 })
}
function Evidence({d,show}){
 const {reproduction:test,latestAttemptId,selectedAttemptId}=d
 const platform=test?.target
 const current=d.attempts.find(a=>a.id===latestAttemptId)
 const selected=d.attempts.find(a=>a.id===selectedAttemptId)
 const {demo,data}=useDevelopment()
 const other=demo&&data.project.targets.find(t=>t.id!==test?.platformId)?.name
 const limited=other&&platform&&test?.criterionId&&current?.status==='Retest'
 return <>
 {selected&&selected!==current&&<Attempt a={selected} d={d}/>}
 <Attempts d={d} show={show}/>
 {!d.attempts.length&&<Card text={availability('attempts',d.availability.attempts)}/>}
 {test&&<Row mark="↗" title="How to reproduce" note={join(test.criterionId,platform,test.label)} click={()=>show('reproduction')}/>}
 <Row mark="AC" title="Evidence limits" note={limited?'Missing, stale or '+other+'-only capture':'Missing, stale or mismatched results'} click={()=>show('limits')}/>
 <Card title="Current outcome" text={limited?
  'Completion requires a current '+platform+' result. '+other+' alone does not satisfy '+test.criterionId+'.':
  current?join('Attempt '+current.id,current.status,current.summary):'No current attempt is confirmed.'}/>
 {selected===current&&selected&&<Proofs items={selected.proofs}/>}
 {d.unassignedProofs.length>0&&<>
 <Card title="Without an assigned attempt" text="These results are tied to the task only."/>
 <Proofs items={d.unassignedProofs}/>
 </>}
 <HistoryAction d={d} show={show}/>
 </>
}
function Links({d,show}){
 const primary=d.links.filter(link=>link.kind!=='criterion')
 return <>
 {primary.map((link,i)=><Row key={link.id} mark={number(i)} title={link.title||link.id} note={link.summary||link.kind} click={()=>show('link',link.id)}/>)}
 {!d.links.length&&<Card text={availability('links',d.availability.links)}/>}
 <Row mark="↗" title="Trail and source" note="Implementation, files and data" click={()=>show('trail')}/>
 <Related items={d.detail.prerequisites} kind="Prerequisite"/>
 <Related items={d.detail.consumers} kind="Depends on this task"/>
 </>
}
function Completion({d}){
 const c=d.completion
 return <>
 <Card title={c?.checks.length?'Incomplete':'Completion checks'}
  text={c?.allowedInDemo?'Simulation only. The recorded task and its dependencies are unchanged.':'Read only. Task status follows the source.'}>
 {c?.batchId&&<p>Batch {c.batchId}</p>}</Card>
 {c?.checks.map((check,i)=><Card key={i} title={check.reason} text={check.refs?.map(r=>r.id).join(' · ')} tone="warning">
 {check.action&&<Destination title="Review check" to={check.action}/>}</Card>)}
 {!c?.checks.length&&<Card text="No additional checks are available here."/>}
 <Related items={d.detail.consumers} kind="Depends on this task"/>
 </>
}
function Inspector({d,pane,show}){
 const {kind,index}=pane
 const {reproduction:test,actions,detail}=d
 const current=d.attempts.find(a=>a.id===d.latestAttemptId)
 const repair=d.steps.findIndex(s=>s.repair&&s.current)
 const link=d.links.find(l=>l.id===index)
 switch(kind){
 case 'step':return <Step d={d} i={index} show={show}/>
 case 'completion':return <Completion d={d}/>
 case 'link':return link?<><Card title={link.title} text={link.summary}><p>{join(link.kind,link.id)}</p></Card>
  <Destination title="Open source" to={link.destination}/></>:<Card title="Reference unavailable"/>
 case 'trail':return <>
  <Destination title="Implementation" to={actions.implementation}/>
  <Destination title="Change history" to={actions.history}/>
  {d.links.map((l,i)=><Destination key={i} to={l.destination} title={l.title||l.id} note={l.kind}/>)}
 </>
 case 'reproduction':return test?<><Card title={test.label||'How to reproduce'} text={test.instructions}>
  <p>{join(test.caseId,test.criterionId,test.target)}</p></Card>
  <Destination title="View in Quality" to={test.destination}/></>:<Card title="Test unavailable"/>
 case 'limits':return <>
  <Card title="Evidence limits" text="Only a matching case, target, environment and revision can support this result. Missing evidence leaves the result unknown."/>
  {test&&<Card title="Expected scope" text={join(test.criterionId,test.target,current?.revision)}/>}
  <Destination title="View in Quality" to={actions.quality}/>
 </>
 case 'history':return <><Card title="Attempt history" text={d.latestAttemptId?'Latest attempt '+d.latestAttemptId:'Order unknown'}/>
  <Attempts d={d} show={show} history/></>
 case 'failure':
 case 'attempt':return <>
  <Attempt d={d} a={kind==='attempt'?d.attempts[index]:d.attempts.find(a=>a.id===detail.reopenedByAttemptId)}/>
  <HistoryAction d={d} show={show}/>
  {current?.repair&&current.id===d.selectedAttemptId&&<Row mark="↗" title="Review repair" click={()=>show('repair')}/>}
 </>
 case 'repair':return <>
  <Card title="Review repair" text={current?.repair||'No repair description was recorded.'}/>
  <Attempt d={d} a={current}/>
  {repair>=0&&<Row mark={number(repair)} title={d.steps[repair].title} note={d.steps[repair].status} click={()=>show('step',repair)}/>}
  <CompletionAction d={d} show={show}/>
  <HistoryAction d={d} show={show}/>
  {actions.repair&&<Destination title="Review in Implementation" to={actions.repair}/>}
 </>
 }
}

export function TaskBody({page:d,tab,pane,show}){
 const Body={steps:Steps,evidence:Evidence,links:Links}[tab]
 if(d.availability.evidence==='denied'&&(tab==='evidence'||['failure','repair','attempt','history','reproduction','limits'].includes(pane?.kind)))
  return <Card title="Restricted evidence" text="The recorded steps and permitted references are still available."/>
 return <>
 {pane?<Inspector d={d} pane={pane} show={show}/>:<Body d={d} show={show}/>}
 {d.issues.filter(issue=>issue.reason!==d.reason).map((issue,i)=><Card key={i} title="Source limits" text={issue.reason} tone="warning"/>)}
 </>
}
