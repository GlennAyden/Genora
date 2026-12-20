import React from 'react'
import {workspaceTaskURL} from './development-route.mjs'
import {Button,Row} from './workspace-ui.jsx'
import {label,labels,link,unique} from './workspace-route.mjs'
import {Paged,Handoff} from './workspace-releases-shared.jsx'
import {releaseScope,usable,candidate} from './workspace-releases-scope.mjs'

import {examples} from './workspace-releases-examples.mjs'

function PanelFrame({ctx,children,wide=false,footer,description,caption}){
 return <div className={'wr-sheet'+(wide?' wr-wide':'')}>
 <small className="wr-crumb">{caption||'Releases　 /　 '+(ctx.data.project.title||'Project')}</small>
 <p>{description}</p>{children}
 <div className="gw-bar wr-footer">{footer||<>
 <Button kind="primary" href={ctx.path('Overview')}>Releases　↗</Button>
 <Button onClick={()=>ctx.open('Release map',<ReleaseMap ctx={ctx}/>)}>Release map　↗</Button></>}</div>
 </div>
}
export function ReleaseMap({ctx}){
 return <PanelFrame ctx={ctx} description="Choose a section or inspect a specific release record." footer={<Button onClick={ctx.close}>Close</Button>}>
 {Object.entries(ctx.sections).map(([tab,subs])=><div key={tab}><Row title={tab} href={ctx.path(tab)}/>
 <div className="gw-bar">{subs.map(section=><Button key={section} href={ctx.path(tab,section,ctx.selected?.id)}>{section}</Button>)}</div></div>)}</PanelFrame>
}
function ExampleTiles({items,steps,action}){
 return <div className={'wr-samples'+(steps?' wr-sample-steps':'')}>{items.map(([label,value,color,target],i)=>{
  const Tag=target?'button':'div'
  return <Tag key={label} {...(target?action(target):{})}>
  {steps?<><small>0{i+1}</small>{label}</>:<small>{label}</small>}
  <strong className={color}>{value}</strong></Tag>
 })}</div>
}
export function Scenarios({ctx,scene='menu'}){
 const {open,close,path,selected:r,d}=ctx
 const state=examples[scene]
 const swap=next=>open(examples[next].title,<Scenarios ctx={ctx} scene={next}/>)
 const destinations={
  overview:path('Overview'),history:path('Versions','History'),registry:link('Knowledge','Registry'),
  deployments:path('Distribution','Deployments'),matrix:path('Readiness','Platforms',r?.id),
  incidents:link('Operations','Incidents'),recovery:link('Operations','Incidents',null,{section:'Recovery'}),
  operations:link('Operations'),database:link('Architecture','Database')
 }
 const panels={
  close,summary:ctx.summary,
  legacy:()=>open('Legacy records',<><Paged rows={d.notes} empty="No legacy records.">{(x,i)=><Row key={i} title={x}/>}</Paged>
   <Row title="Open project documents" href={link('Knowledge')}/><Row title="All examples" onClick={ctx.scenarios}/></>),
  handoff:()=>open('Handoff',<Handoff scope={ctx} record={r}/>),
  criteria:()=>open('Approval requirements',<PanelFrame ctx={ctx} description="Check the exact candidate, targets, evidence and recovery path before requesting authorization.">
   <Row title="Candidate scope" detail="Related features and changes" href={path('Versions','Changes',r?.id)}/>
   <Row title="Validation" detail="Check results for the intended build" onClick={()=>records('quality')}/>
   <Row title="Recovery" detail="Verify the rollback reference" href={path('Distribution','Rollback',r?.id)}/>
   <Row title="Owner decision" detail="Inspect the decision record" onClick={()=>records('recorded')}/>
   <Row title="Completion" detail="Review the handoff" onClick={panels.handoff}/></PanelFrame>),
  verify:()=>open('Verify recovery',<><Row title="Inspect recovery history" href={destinations.recovery}/>
   <Row title="Runtime evidence" href={link('Quality','Runtimes')}/><Row title="Simulation" onClick={()=>swap('restore')}/></>),
  artifact:()=>open('Revision and checksum',<><Row title="Revision" detail={r?.revision||'Not linked'}/>
   <Row title="Artifact" detail={r?.artifact||'Not recorded'} href={path('Distribution','Builds & artifacts',r?.id)}/><Row title="Evidence mismatch" onClick={()=>swap('mismatch')}/></>)
 }
 function records(kind){
  const [title,description]={
   quality:['Validation　 /　 Release evidence','Match each result to its build and environment. Project-level checks alone cannot verify a release.'],
   runtime:['Runtime records','A preview is not a physical installation. Select a build to inspect its available evidence.'],
   publication:['Publication evidence','Check recorded deployments independently of staging or device evidence.'],
   recorded:['Decision history','Review recorded decisions separately from simulated outcomes.']
  }[kind]
  const rows=d.history.filter(x=>usable(x)&&(kind==='runtime'||!r?.version||x.version===r.version))
  const decision=kind==='recorded'
  open(title,<PanelFrame ctx={ctx} wide description={description} caption="Release records　 /　 Current project"
   footer={<><Button kind="primary" href={decision?path('Readiness','Approval',r?.id):destinations.matrix}>{decision?'Approval sequence':'Target matrix'}</Button>
   <Button onClick={()=>swap(decision?'Approved':'mismatch')}>{decision?'Example outcomes':'Evidence mismatch'}</Button><Button onClick={close}>Close</Button></>}>
   <div className="wr-grid"><Paged rows={rows} empty="No recorded builds.">{b=>
    <a key={b.id} href={decision?path('Readiness','Approval',b.id):path('Distribution','Verification',b.id)}>
    {labels([b.build||b.id,ctx.targetName(b.platformId),b.environment])}
    <small>{decision?labels(d.decisions.filter(x=>x.releaseIds.includes(b.id)).map(x=>x.status))||'No decision recorded':b.reason||'No evidence recorded'}</small></a>}</Paged>
   {decision?<><a href={link('Knowledge','Project Memory')}>Project memory<small>Inspect existing decisions in Knowledge.</small></a>
   <button onClick={()=>records('publication')}>Publishing evidence<small>Check distribution evidence.</small></button></>:<>
   <a href={link('Quality','Cases & evidence')}>Test cases<small>Compare recorded outcomes.</small></a>
   <a href={link('Operations','Environments')}>Environment registry<small>Review destination and service conditions.</small></a>
   <a href={destinations.deployments}>Deployment records<small>Check each environment.</small></a></>}</div></PanelFrame>)
 }
 function action(target){
  if(destinations[target])return {href:destinations[target]}
  return {onClick:panels[target]||(()=>examples[target]?swap(target):records(target))}
 }
 const menu=scene==='menu'
 const caption=state.caption||'Design example　 /　 No project changes'
 return <PanelFrame ctx={ctx} wide caption={menu?caption:<>{caption}<span>Simulation · No project changes</span></>}
  description={menu?'Choose a design state to preview. Examples are isolated from the '+(ctx.data.project.title||'project')+' release records.':state.description}
  footer={state.footer.map(([name,target],i)=><Button key={name} kind={i?'':'primary'} {...action(target)}>{name}</Button>)}>
  <div className="wr-example" data-scene={scene}>
   {state.metrics&&<ExampleTiles items={state.metrics} action={action}/>}
   {state.stages&&<ExampleTiles items={state.stages} steps action={action}/>}
   {state.hint&&<p>{state.hint}</p>}
   {state.options&&<><p>Preview another outcome</p><div className="gw-bar">{state.options.map(name=>
    <Button key={name} kind={scene===name?'selected':''} aria-pressed={scene===name} onClick={()=>swap(name)}>{name}</Button>)}</div></>}
   {state.cards&&<div className="wr-grid">{state.cards.map(([name,detail,target])=>{
    const props=action(target),Tag=props.href?'a':'button'
    return <Tag key={name} {...props}>{name}<small>{detail}</small></Tag>
   })}</div>}
  </div>
 </PanelFrame>
}
export function RehearsalDetail({ctx,section='impact'}){
 const {path,d,selected:r,targetName,close}=ctx
 const records=d.history.filter(x=>usable(x)&&(r?.version?x.version===r.version:r?.id===x.id))
 const matrix=path('Readiness','Platforms',r?.id)
 const graph=link('Architecture','Impact')
 if(section==='scope')return <PanelFrame ctx={ctx} description="A rehearsal is a read-only scenario. Open the actual readiness matrix separately to evaluate recorded release checks.">
 <Row title="Simulation" detail="Review dependencies and potential breakage" onClick={ctx.simulate}/>
 <Row title="Regression" detail="Review target-specific checks" href={link('Quality','Retest')}/>
 <Row title="Readiness matrix" detail="Actual records by target" href={matrix}/>
 <Row title="Recovery" detail="Check available fallback references" onClick={ctx.recovery}/></PanelFrame>
 const recovery=section==='recovery'
 const caption=recovery?'Rehearsal　 /　 Compatibility':['Readiness','Scenario only',r?.version].filter(Boolean).join('　/　')
 const description=recovery?'Compare each fallback to the original target. Check the revision, platform and environment separately.':
  'Follow a potential change across services and clients. No checks or decisions are changed.'
 return <PanelFrame ctx={ctx} wide caption={caption} description={description}
 footer={recovery?<><Button kind="primary" href={path('Distribution','Rollback',r?.id)}>Compare fallback records</Button>
 <Button onClick={ctx.simulate}>Impact path</Button><Button onClick={close}>Close</Button></>:<>
 <Button kind="primary" onClick={ctx.recovery}>Recovery paths</Button><Button onClick={close}>Back to rehearsal</Button>
 <Button href={matrix}>Open checks</Button></>}>
 {!recovery&&<ExampleTiles steps action={target=>({onClick:()=>target==='recovery'?ctx.recovery():ctx.go(target)})} items={[
 ['Contract','Review changes','gold',link('Architecture','Backend')],['Data','Schema impact','gold',link('Architecture','Database')],
 ['Features','Affected scope','gold',link('Features')],['Regression','Check coverage','gold',link('Quality','Retest')],['Recovery','Check targets','gold','recovery']]}/>}
 <div className="wr-grid"><Paged rows={records} size={4} empty="No recorded builds.">{b=>
 <a key={b.id} href={path('Distribution',recovery?'Rollback':'Builds & artifacts',b.id)}>{labels([targetName(b.platformId),b.environment,b.build])}
 <small>{recovery?b.rollback||'No rollback recorded':b.reason||'Review installation and updates.'}</small></a>}</Paged>
 {recovery?<><a href={link('Architecture','Database')}>Database impact<small>Review schema changes before restoration.</small></a>
 <a href={link('Operations','Incidents',null,{section:'Recovery',release:r?.id,target:r?.platformId,op_env:r?.environmentId})}>Operations procedure<small>Check backup and recovery steps.</small></a></>:<>
 <a href={graph}>Impact graph<small>Trace affected features in Architecture.</small></a>
 <a href={matrix}>Recorded checks<small>Compare the scenario with recorded results.</small></a>
 <button onClick={ctx.scopeDetails}>Release rehearsal scope<small>Review assumptions and limits.</small></button>
 <a href={graph}>Architecture simulation<small>Inspect the underlying simulation.</small></a></>}</div></PanelFrame>
}
export function StatusGuide({ctx}){
 const {path,selected:r,open}=ctx
 const rows=[
  ['Lifecycle','Draft → Candidate → Approved → Published → Archived or Rolled back','Versions','Summary'],
  ['Readiness','Not assessed, Needs review, Blocked or Ready','Readiness','Checklist'],
  ['Distribution','Pending, In progress, Distributed, Verified or Failed','Distribution','Deployments'],
  ['Build record','A ready build alone does not authorize publication','Distribution','Builds & artifacts'],
  ['Evidence limits','Check the original records','Distribution','Verification']]
 return <PanelFrame ctx={ctx} description="Lifecycle, technical readiness and delivery answer different questions. Check each target independently.">
 {rows.map(([title,detail,tab,section])=><Row key={title} title={title} detail={detail} onClick={()=>open(title,
 <PanelFrame ctx={ctx} description={detail}><Row title={section} detail={labels([r?.version,r?.build,r?.environment])} href={path(tab,section,r?.id)}/>
 <Row title="Status guide" onClick={ctx.guide}/></PanelFrame>)}/>)}</PanelFrame>
}
export function Related({ctx,work,record}){
 const ids=unique(work.flatMap(w=>w.featureIds||[]))
 const features=ctx.data.features.items.filter(f=>ids.includes(f.id)&&!f.ambiguous)
 return <PanelFrame ctx={ctx} description={labels([record?.version,'Review linked work and confirm inclusion for each target.'])}>
 <Paged rows={work}>{t=><Row key={t.id} title={label(t)} detail={t.status} href={workspaceTaskURL(t.id)}/>}</Paged>
 {features.map(f=><Row key={f.id} title="Feature Passport" detail={label(f)} href={link('Features','Passport',f.id)}/>)}
 <Row title="Impact" detail="Confirm which clients and controls are affected" href={link('Architecture','Impact')}/>
 <Row title="Version scope" detail="Compare changes and linked work" href={ctx.path('Versions','Changes',record?.id)}/>
 <Row title="All developments" detail="Review additional work" href="?development=all-developments"/></PanelFrame>
}
export function Attention({ctx,focus}){
 const {d,path,open}=ctx
 const items=new Map(d.items.filter(usable).map(r=>[r.id,r]))
 if(focus){
  const r=items.get(focus.id)
  if(r)return <PanelFrame ctx={ctx} description={focus.detail}>
  <Row title="Build record" detail={labels([r.build,r.environment,r.version])} href={path('Distribution','Builds & artifacts',r.id)}/>
  <Row title="Signing" detail={r.signing||'Review the signing record'} href={path('Distribution','Verification',r.id)}/>
  <Row title="Runtime" detail="Confirm the tested device and revision" href={link('Quality','Runtimes',null,{target:r.platformId})}/>
  <Row title="Development" detail="Review the open checks" href="?development=overview"/>
  <Row title={ctx.targetName(r.platformId)+' checklist'} detail="Return to readiness" href={path('Readiness','Checklist',r.id,{target:r.platformId})}/>
  </PanelFrame>
 }
 return <PanelFrame ctx={ctx} wide description="Inspect required project checks and distribution evidence.">
 <Paged rows={d.attention} empty="No open items recorded.">{(x,i)=><Row key={i} title={label(x)} detail={labels([items.get(x.id)?.build,x.detail])}
  href={items.has(x.id)?undefined:path('Readiness','Blockers')} onClick={()=>open(label(x),<Attention ctx={ctx} focus={x}/>)}/>}</Paged></PanelFrame>
}
export function Summary({ctx}){
 const {d,state,path,targetName,selected}=ctx
 const scope=releaseScope(d.history,state)
 const r=ctx.tab==='Overview'?scope.find(candidate)||selected:selected
 const builds=r?.version?d.history.filter(x=>usable(x)&&x.version===r.version):r?[r]:[]
 const decisions=d.decisions.filter(x=>x.releaseIds.some(id=>builds.some(b=>b.id===id)))
 const readiness=d.readiness
 const status=t=>readiness.platforms.find(p=>p.id===t.platformId)?.state||'Not assessed'
 const platform=(b,tab='Readiness',section='Checklist')=>path(tab,section,b.id,{target:b.platformId})
 const decisionsLabel=decisions.length?labels(unique(decisions.map(x=>x.status)))||'Check history':'Not recorded'
 const stages=[['Scope','Confirm inclusion','Versions','Changes'],['Checks',readiness.gates.length+' checks','Readiness','Checklist'],
 ['Open items',d.attention.length+' to inspect','Readiness','Blockers'],['Owner decision',decisionsLabel,'Readiness','Approval'],
 ['Publication',labels(unique(builds.map(b=>b.status)))||'No record','Distribution','Deployments']]
 return <PanelFrame ctx={ctx} wide caption={labels([ctx.tab,ctx.data.project.title,r?.version])}
 description="Check each target separately. Owner decisions, delivery and verification depend on their own records."
 footer={<><Button kind="primary" onClick={ctx.attention}>Inspect open items</Button><Button href={path('Readiness','Platforms',r?.id)}>Compare targets</Button>
 <Button href={path('Readiness','Rehearsal',r?.id)}>Release rehearsal</Button><Button onClick={ctx.scenarios}>Scenario examples</Button></>}>
 <div className="wr-cells">{builds.map(b=><a key={b.id} href={platform(b)}><small>{labels([targetName(b.platformId),b.environment])}</small>{status(b)}</a>)}
 <a href={path('Readiness','Approval',r?.id)}><small>Owner approval</small>{decisionsLabel}</a>
 <a href={path('Distribution','Verification',r?.id)}><small>Distribution</small>{r?.verified?'Verified':r?.level||'No proof'}</a></div>
 <div className="wr-cells">{stages.map(([title,value,tab,section],i)=>
 <a key={title} href={path(tab,section,r?.id)}><small>0{i+1}</small>{title}<small>{value}</small></a>)}</div>
 <div className="wr-grid">{builds.map(b=><a key={b.id} href={platform(b)}>{targetName(b.platformId)}　/　{b.build||b.id}<small>{b.reason}</small></a>)}
 <a href={path('Readiness','Approval',r?.id)}>Decision history<small>Check authorization separately from publication.</small></a>
 <a href={path('Distribution','Rollback',r?.id)}>Recovery paths<small>Verify the fallback independently for each platform.</small></a></div>
 </PanelFrame>
}
