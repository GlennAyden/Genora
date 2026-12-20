import React from 'react'
import {Button,Details,Empty,Panel,Row} from './workspace-ui.jsx'
import {Paged,Proof} from './workspace-releases-shared.jsx'
import {History,version} from './workspace-releases-versions.jsx'
import {link,label,labels} from './workspace-route.mjs'

import {usable,lifecycle,targetChecks,runtimeRatio} from './workspace-releases-scope.mjs'

function Targets({ctx}){
 const {data,d,open,path}=ctx
 const platforms=d.readiness.platforms
 const builds=t=>d.items.filter(x=>usable(x)&&x.platformId===t.id&&(ctx.selected?.version?x.version===ctx.selected.version:!ctx.selected||x.id===ctx.selected.id))
 const checks=t=>targetChecks(data.quality.results,builds(t))
 const rows=[
  ['Release readiness',t=>t.state],
  ['Build',t=>labels(builds(t).map(x=>x.artifact||x.build))],
  ['Runtime evidence',t=>runtimeRatio(checks(t),data.quality.runtimes)],
  ['Quality',t=>{const found=checks(t);return found.length?found.filter(x=>x.result==='passed').length+' / '+found.length:'Not assessed'}],
  ['Design and API',()=> 'Check compatibility'],
  ['Approval',t=>d.decisions.some(x=>x.releaseIds.some(id=>builds(t).some(r=>r.id===id)))?'Decision history':'Not recorded'],
  ['Distribution proof',t=>labels(builds(t).map(x=>x.verified?'Verified':x.reason))],
  ['Recovery',t=>labels(builds(t).map(x=>x.rollback))]
 ]
 function inspect(t,k){
  const results=checks(t)
  const items=builds(t)
  if(k==='Design and API')return open(k,<><Row title="Design" href={link('Design')}/><Row title="API and schema" href={link('Architecture','Backend')}/></>)
  open(labels([t.name,k]),<><Row title="Project readiness" note={t.state} href={path('Readiness','Checklist',items[0]?.id,{target:t.id})}/>
   {['Quality','Runtime evidence'].includes(k)?<ResultRows rows={results}/>:<Paged rows={items}>{r=>
    <Row key={r.id} title={version(r)} detail={labels([r.build,r.environment])} note={r.level} href={k==='Approval'?path('Readiness','Approval',r.id):path('Distribution',k==='Recovery'?'Rollback':k==='Build'?'Builds & artifacts':'Verification',r.id)}/>}</Paged>}</>)
 }
 return <Panel title="Readiness by platform" action={<button onClick={()=>open('Evidence rules',<p>Inspect the current project checks separately from dated build records. Distribution requires matching evidence for the selected release, target, environment and revision.</p>)}>Evidence rules　↗</button>}>
 {!platforms.length?<Empty state={d.availability.readiness}/>:<div className="wr-scroll"><table><thead><tr><th>Requirement</th>{platforms.map(t=><th key={t.id}>{t.name} {builds(t).map(x=>x.environment).filter(Boolean).join(' / ')}</th>)}</tr></thead>
 <tbody>{rows.map(([k,value])=><tr key={k}><td>{k}</td>{platforms.map(t=><td key={t.id}><button onClick={()=>inspect(t,k)}>{value(t)||'Not recorded'}　↗</button></td>)}</tr>)}</tbody></table></div>}
 <div className="gw-bar wr-matrix-actions"><Button kind="primary" href={path('Readiness','Blockers')}>Review blockers　↗</Button><Button href={link('Architecture','Inventory')}>Platform matrix　↗</Button></div></Panel>
}
function ResultRows({rows}){
 return <Paged rows={rows} empty="No runtime results recorded.">{(r,i)=>
  <Row key={r.runId||i} title={r.caseId} detail={labels([r.device,r.environment,r.revision,r.required===false?'Optional':'Required'])} note={r.result}
   href={link('Quality','Cases & evidence',r.caseId,{target:r.platformId,run:r.runId,device:r.device,env:r.environment,revision:r.revision})}/>}</Paged>
}
function DecisionLog({ctx}){
 const {selected:r,d,path}=ctx
 const rows=d.decisions.filter(x=>x.releaseIds.includes(r?.id))
 return <div className="wr-pair"><Panel title="Approval sequence">
 <Row title="Completion" note={r?.progress?.total?r.progress.done+' / '+r.progress.total:'Not assessed'}/>
 <Row title="Validation" href={link('Quality')} detail="Check evidence"/>
 <Row title="Readiness" href={path('Readiness','Checklist',r?.id)} detail="Inspect project checks"/>
 <Row title="Owner approval" note="Check decision log"/>
 <Row title="Publication" note={r?.status||'Not recorded'}/>
 <Row title="Verification" note={r?.verified?'Verified':'Not verified'} href={path('Distribution','Verification',r?.id)}/></Panel>
 <Panel title="Decision log"><Paged rows={rows} empty="No linked owner decision recorded.">{x=><Row key={x.id} title={label(x)} note={x.status} detail={labels([x.rationale,x.at])}/>}</Paged></Panel></div>
}
function ProjectChecks({ctx}){
 const {d,selected:r,state,path,open}=ctx
 const target=r?.platformId||state.target||state.rel_target
 const platform=d.readiness.platforms.find(p=>p.id===target)
 const builds=d.history.filter(x=>usable(x)&&(r?.version?x.version===r.version:x.id===r?.id))
 const checks=d.readiness.gates
 const gateLinks={
  'Feature readiness':link('Features'),'Feature completion':link('Features','Lifecycle'),
  'Design approval':link('Design'),'Validation':link('Quality','Cases & evidence',null,{target}),
  'Regression':link('Quality','Retest',null,{target}),'Review checklist':link('Quality','Review'),
  'Security checks':link('Operations','Security'),'Open findings':link('Quality','Health')
 }
 const rules=()=>open('Evidence rules',<><p>Project readiness includes all required targets. Distribution requires evidence from the same release, target, environment and revision.</p>
 <Row title="Project readiness" note={d.readiness.state} href={path('Readiness','Platforms',r?.id)}/>
 <Row title="Runtime evidence" href={link('Quality','Runtimes',null,{target,env:r?.environment,revision:r?.revision})}/></>)
 function inspect(g){
  const href=gateLinks[g.label]||g.href
  open(g.label,<><Row title={g.label} detail={g.reason||'Current project snapshot'} note={g.status}/>
   {href&&<Row title="Check source" href={href}/>}
   {g.href&&href!==g.href&&<Row title="Original record" href={g.href}/>}
   <Row title="Review blockers" href={path('Readiness','Blockers',r?.id)}/></>)
 }
 return <div className="wr-checklist">
 <div className="gw-bar">{d.readiness.platforms.map(p=>{
  const b=builds.find(x=>x.platformId===p.id)
  return <Button key={p.id} kind={p.id===target?'selected':''} href={path('Readiness','Checklist',b?.id,{target:p.id,release:null,build:null,rel_env:null})}>{p.name}</Button>
 })}<Button onClick={rules}>Evidence rules</Button></div>
 <h2>Release status</h2>
 <Panel title={'Required checks　 /　 '+checks.length} action={<button onClick={ctx.attention}>All findings　↗</button>}>
 <Paged rows={checks} empty="No project checks recorded.">{g=>
 <Row key={g.label} title={g.label} note={g.status} detail={g.reason||'Project　/　'+g.label} onClick={()=>inspect(g)}/>}</Paged>
 {r&&<Row title="Build and signing" detail={labels([r.environment,r.build])} note={r.signing||'Check source'} href={path('Distribution','Builds & artifacts',r.id)}/>}
 <Row title="Recovery and approval" detail="Release decision and fallback" note="Review" href={path('Readiness','Approval',r?.id)}/></Panel>
 <div className="wr-check-status">
 <button onClick={ctx.guide}><small>Lifecycle</small>{r?lifecycle(r):'Not recorded'}</button>
 <button onClick={rules}><small>Readiness</small>{platform?.state||d.readiness.state}</button>
 <a href={path('Distribution','Verification',r?.id)}><small>Distribution</small>{r?.verified?'Verified':r?.reason||'Not recorded'}</a>
 <p>{r?labels([r.environment,r.build,r.revision]):'No build selected'}. Match the evidence to the revision and target.</p>
 <Button kind="primary" href={path('Readiness','Approval',r?.id)}>Review owner decision　↗</Button>
 <Button href={path('Distribution','Builds & artifacts',r?.id)}>Open distribution　↗</Button>
 <button onClick={rules}>How readiness is assessed　↗</button></div>
 </div>
}
export function Readiness({ctx}){
 const {section,path,d}=ctx
 if(section==='Platforms')return <Targets ctx={ctx}/>
 if(section==='Approval')return <DecisionLog ctx={ctx}/>
 if(section==='Rehearsal')return <Panel css="wr-recovery wr-rehearsal" title={['Release rehearsal',ctx.selected?.version].filter(Boolean).join('　/　')}>
 <p>Scenario only. Follow potential effects through Architecture without changing the recorded readiness of any target.</p>
 <Row title="Version compatibility" detail="Check current clients against the proposed contract" href={link('Architecture','Impact')}/>
 <Row title="API and schema changes" detail="Inspect migration and data requirements" href={link('Architecture','Database')}/>
 <Row title="Affected features" detail="Trace changes through the impact graph" href={link('Architecture','Impact')}/>
 <Row title="Regression risk" detail="Review existing behavior and gaps" href={link('Quality','Retest')}/>
 <Row title="Update and installation" detail="Review the target-specific update plan" onClick={()=>ctx.open('Installation and updates',
 <><Details record={{build:ctx.selected?.build,installation:ctx.selected?.installation||'Not recorded',update:ctx.selected?.update||'Not recorded'}}/>
 <Row title="Build record" href={path('Distribution','Builds & artifacts',ctx.selected?.id)}/></>)}/>
 <Row title="Recovery feasibility" detail="Compare recovery paths across the selected version’s builds" onClick={ctx.recovery}/>
 <div className="gw-bar"><Button kind="primary" onClick={ctx.simulate}>Open simulation　↗</Button>
 <Button href={path('Readiness','Platforms',ctx.selected?.id)}>Recorded readiness　↗</Button>
 <Button onClick={ctx.scopeDetails}>Rehearsal scope　↗</Button></div></Panel>
 if(section==='Blockers')return <div className="wr-pair"><Panel title="Release blockers"><Paged rows={d.attention}>{(x,i)=>
 <Row key={x.id||i} title={x.title} note={x.priority} detail={x.detail} href={d.items.some(r=>usable(r)&&r.id===x.id)?path('Distribution','Verification',x.id):x.href?.startsWith('?')?x.href:link('Quality')}/>}</Paged></Panel>
 <Panel title="Required checks"><Paged rows={d.readiness.gates.filter(g=>g.status!=='Met')}>{g=><Row key={g.label} title={g.label} note={g.status} detail={g.reason} href={g.href}/>}</Paged></Panel></div>
 return <ProjectChecks ctx={ctx}/>
}
function Pipeline({ctx,r}){
 const {path,open}=ctx
 const stages=[['Revision',r.revision],['Build',r.build],['Artifact',r.artifact],['Signing',r.signing],[r.environment||'Distribution',r.distribution],['Verification',r.level]]
 return <><Panel title="Distribution pipeline" action={<button onClick={()=>open('Stage details',<Details record={r}/>)}>Stage details　↗</button>}>
 <div className="wr-pipeline">{stages.map(([title,value],i)=><button key={i} onClick={()=>open(title,<><Row title={title} detail={value||'Not recorded'}/><Details record={{release:r.id,build:r.build,environment:r.environment,revision:r.revision}}/><Row title="Inspect evidence" href={path('Distribution','Verification',r.id)}/></>)}><small>0{i+1}</small>{title}<small>{value||'Not recorded'}</small></button>)}</div>
 <small>{labels([r.environment,r.reason])}</small></Panel>
 <div className="wr-pair wr-summary"><Panel title="Build & artifacts" action={<span className="gw-chip">{version(r)}</span>}>
 <Row title={labels([r.build||r.id,ctx.targetName(r.platformId)])} detail={labels([r.environment,r.artifact])} onClick={()=>open('Build & artifacts',<Details record={r}/>)}/>
 <Row title="Revision and checksum" detail={r.revision||'Not linked'} onClick={()=>open('Revision and checksum',<Details record={{revision:r.revision,artifact:r.artifact,build:r.build}}/>)}/>
 <Row title="Signing" detail={r.signing||'Not recorded'} onClick={()=>open('Signing',<Row title={r.build||r.id} detail={r.signing||'No signing record available'}/>)}/>
 <Button href={path('Versions','Summary',r.id)}>Open version　↗</Button></Panel>
 <Panel title="Delivery & recovery"><Row title="Verification" detail={r.reason} href={path('Distribution','Verification',r.id)}/>
 <Row title="Installation and updates" detail={labels([r.installation,r.update])||'Not recorded'} onClick={()=>open('Installation and updates',<Details record={{id:r.id,installation:r.installation,update:r.update}}/>)}/>
 <Row title="Rollback" detail={r.rollback||'Not recorded'} href={path('Distribution','Rollback',r.id)}/>
 <div className="gw-bar"><Button kind="primary" href={path('Distribution','Verification',r.id)}>Inspect evidence　↗</Button><Button href={path('Readiness','Approval',r.id)}>Linked review　↗</Button></div></Panel></div></>
}
function Rollback({ctx,r}){
 const {path,d,open}=ctx
 const recovery=b=>link('Operations','Incidents',null,{section:'Recovery',release:b?.id,target:b?.platformId,op_env:b?.environmentId})
 const proof=b=>link('Quality','Runtimes',null,{target:b?.platformId,env:b?.environment,revision:b?.revision})
 return <Panel title="Rollback & recovery" css="wr-recovery">
 <p>Inspect the last compatible artifact and recovery procedure before considering a rollback. This preview does not change a deployment.</p>
 <Paged rows={d.history.filter(usable)} size={6} empty="No compatible fallback recorded">{b=>
 <Row key={b.id} title={labels([ctx.targetName(b.platformId),b.environment,b.build||b.id])} detail={b.rollback||'No earlier version linked'}
 onClick={()=>open('Recovery paths',<><Details record={{release:b.id,environment:b.environment,build:b.build,revision:b.revision,rollback:b.rollback||'Not recorded'}}/>
 <Row title="Recovery procedure" href={recovery(b)}/><Row title="Verify recovery" href={proof(b)}/>
 <Row title="Selected build" href={path('Distribution','Builds & artifacts',b.id)}/></>)}/>}</Paged>
 <Row title="Data and backups" detail="Check schema compatibility and backup evidence" onClick={()=>open('Data and backups',<>
 <Row title="Schema compatibility" href={link('Architecture','Database')}/><Row title="Backup evidence" href={link('Operations','Environments',null,{op_env:r?.environmentId})}/></>)}/>
 <Row title="Recovery history" detail="Review the environment and recovery evidence" href={recovery(r)}/>
 <div className="gw-bar"><Button kind="primary" href={recovery(r)}>Recovery procedure　↗</Button>
 <Button href={proof(r)}>Verify recovery　↗</Button><Button href={link('Operations','Incidents',null,{op_env:r?.environmentId})}>Incidents　↗</Button></div></Panel>
}
export function Distribution({ctx}){
 const {selected:r,d,path,section}=ctx
 const proof=d.distribution.find(x=>x.releaseId===r?.id)
 if(section==='Deployments')return <History key={ctx.state.rel_query} deployments ctx={ctx}/>
 if(section==='Rollback')return <Rollback ctx={ctx} r={r}/>
 return <div className="gw-stack">
 {!!d.items.length&&<div className="gw-bar wr-builds">
 {d.items.filter(usable).slice(0,5).map(x=><Button key={x.id} href={path('Distribution',section,x.id,{target:null,release:null})} kind={x.id===r?.id?'selected':''}>{x.build||x.id}</Button>)}</div>}
 {!r?<Empty state={d.availability.items}/>:section==='Verification'?<Panel title="Verification" action={<a href={path('Distribution','Rollback',r.id)}>Rollback　↗</a>}>
 <Row title={r.build||r.id} note={proof?.verified?'Distribution verified':'Distribution unverified'} detail={labels([r.environment,r.revision,proof?.reason])}/>
 <Proof ids={r.evidenceIds} matching={proof?.matchingEvidence} rejected={proof?.rejected}/></Panel>:<Pipeline ctx={ctx} r={r}/>}
 </div>
}
