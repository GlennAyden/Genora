import React from 'react'
import {workspaceTaskURL} from './development-route.mjs'
import {Button,Details,Panel,Row,Empty} from './workspace-ui.jsx'
import {DiscoveryLink} from './development-operations-link.jsx'
import {Field,Handoff,Paged,Proof} from './workspace-releases-shared.jsx'
import {choices,date,recorded,recoveryScope} from './workspace-operations-scope.mjs'
import {labels,link} from './workspace-route.mjs'

function Recovery({ctx,incident:i}){
 const {d,incidents,open,path}=ctx
 const env=ctx.env.get(i?.environmentId)
 const {selected,linked,candidates}=recoveryScope(ctx,i)
 const choices=linked.length?linked:candidates
 const rollback=r=>link('Releases','Distribution',r.id,{section:'Rollback',rel_target:r.platformId,rel_env:r.environment})
 const choose=()=>open('Choose a release',<>
 <p>{linked.length?'Choose a linked release for this scope.':'No confirmed link. Select a compatible build for review only.'}</p>
 <Paged rows={choices} empty="No compatible releases in this scope.">{r=><Row key={r.id} title={r.build||r.id} detail={labels([r.platformId,r.environment,r.id])} href={rollback(r)}/>}</Paged>
 <Row title="Version history" href={link('Releases','Versions',null,{section:'History'})}/></>)
 const evidence=()=>open('Recovery evidence',i?<><Row title={i.name} note={recorded(i)} detail={i.recovery||'No recovery recorded'}/>
 <Proof ids={i.evidenceIds} matching={i.matchingEvidence}/><Row title="Post-incident review" href={path('Incidents','Post-incident',i.id)}/></>:
 <Paged rows={incidents} empty="No incidents recorded.">{x=><Row key={x.id} title={x.name} note={recorded(x)} href={path('Incidents','Recovery',x.id)}/>}</Paged>)
 const history=incidents.filter(x=>x.status==='Recovered'||x.recovery)
 const runbook=i?.runbook||d.recovery.guidance?.runbook
 const docs=<Row title="Source documents" href={link('Knowledge')}/>
 const review=path('Incidents','Recovery',i?.id,{check:'verify'})
 const cases=ctx.data.quality.cases.filter(c=>i?.caseIds?.includes(c.id))
 const checkScope={target:i?.platformId,env:env?.name,revision:i?.revision}
 const openCases=()=>open('Recovery case',<><Paged rows={cases} empty="No linked recovery cases.">{c=>
  <Row key={c.id} title={c.name||c.id} detail={c.id} href={link('Quality','Cases & evidence',c.id,checkScope)}/>}</Paged>
  <Row title="All test cases" href={link('Quality','Cases & evidence',null,checkScope)}/></>)
 if(ctx.params.get('check')==='verify')return <Panel title="Recovery verification" css="wo-box wo-recovery">
 <p>{i?labels([i.name,env?.name,recorded(i)]):'Review the recorded checks for restored services and application data.'}</p>
 <Row title="Recovery case" detail={cases.length?labels(cases):'Check linked tests'} onClick={openCases}/>
 <Row title="User flow" detail="Inspect the affected service and execution path" href={link('Architecture','Full-stack',i?.serviceId)}/>
 <Row title="Data consistency" detail="Review recorded tables and relationships" href={link('Architecture','Database')}/>
 <Row title="Monitoring" detail="Review documented health checks" href={path('Monitoring','Services',i?.monitorId||i?.serviceId,{op_env:i?.environmentId||ctx.state.op_env})}/>
 <Row title="Restore evidence" detail={i?.recovery||'Review recorded outcomes'} onClick={evidence}/>
 <Row title="Release checks" detail={selected?.build||'Inspect version-specific recovery'} href={selected?rollback(selected):undefined} onClick={selected?undefined:choose}/>
 <div className="gw-bar"><Button kind="primary" onClick={openCases}>Open tests　↗</Button>
 <Button href={path('Incidents','Post-incident',i?.id)}>Review outcome　↗</Button>
 <Button href={path('Incidents','Recovery')}>All procedures　↗</Button></div></Panel>
 return <Panel title="Recovery procedures" css="wo-box wo-recovery">
 <p>{i?labels([i.name,env?.name,recorded(i)]):'Browse procedures without an active incident.'} No restore or rollback runs in this preview.</p>
 <Row title="Recovery runbook" detail={runbook||'Not recorded'} onClick={()=>open('Recovery runbook',<Details record={{procedure:runbook||'Not recorded',origin:i?.inherited?'Linked monitor':i?.runbook?'Incident':'Project'}}/>)}/>
 <Row title="Backup inventory" detail="No backup inventory attached" onClick={()=>open('Backup inventory',<><Empty>No backup inventory attached.</Empty>{docs}</>)}/>
 <Row title="Restore procedures and history" detail={history.length+' recovery records'} onClick={()=>open('Recovery records',<Paged rows={history}>{x=><Row key={x.id} title={x.name} detail={x.recovery} href={path('Incidents','Recovery',x.id)}/>}</Paged>)}/>
 <Row title="Release rollback" detail={selected?.build||'Select a version-specific fallback'} href={selected?rollback(selected):undefined} onClick={selected?undefined:choose}/>
 <Row title="Recovery objectives" detail="Review any time and data-loss targets" onClick={()=>open('Recovery objectives',<><Empty>No recovery objectives attached.</Empty>{docs}</>)}/>
 <Row title="Verify recovery" detail={i?.recovery||'Follow application and data checks'} href={review}/>
 <div className="gw-bar"><Button kind="primary" onClick={evidence}>Recovery evidence　↗</Button>
 <Button onClick={()=>open('Readiness',<Row title="Release readiness" href={link('Releases','Readiness',selected?.id,{rel_target:i?.platformId,rel_env:env?.name})}/>)}>Readiness　↗</Button>
 <Button onClick={()=>open('Source documents',docs)}>Source documents　↗</Button></div></Panel>
}
function Incident({ctx,incident:i}){
 const {open,section,path,service,env,data}=ctx
 const svc=service.get(i.serviceId),environment=env.get(i.environmentId)
 const evidence=<Proof ids={i.evidenceIds} matching={i.matchingEvidence}/>
 const scope={target:i.platformId,env:environment?.name,revision:i.revision}
 const quality=link('Quality','Cases & evidence',i.caseIds.length===1?i.caseIds[0]:null,scope)
 const investigation=section==='Investigation'
 const related=data.overview.tasks.filter(x=>i.taskIds.includes(x.id))
 return <div className="wo-pair wo-investigation">
 <Panel title={section+'　/　'+i.name}>
 {investigation?<><p>Check the evidence gap before deciding whether a software change is needed.</p>
 <Row title="Observation" detail={i.name} onClick={()=>open('Evidence',evidence)}/>
 <Row title="Possible cause" detail="Unconfirmed" onClick={()=>open('Possible cause',<p>Review linked observations and their timing. A cause has not been established.</p>)}/>
 <Row title="Environment" detail={environment?.name||'Not recorded'} href={path('Environments',null,environment?.id)}/>
 <Row title="Logs" detail="Review available sources" href={path('Monitoring','Logs',null,{op_service:svc?.id,op_env:environment?.id})}/>
 <Row title="Implementation path" href={link('Architecture','Full-stack',svc?.id)}/>
 <Row title="Potential impact" detail="Check related consumers and dependencies" href={link('Architecture','Impact',svc?.id)}/></>:
 <><Details record={{incident:i.id,status:i.status,owner:i.owner,observed:date(i.at),environment:environment?.name,recovery:i.recovery,verification:recorded(i),followUp:i.action}}/>
 {evidence}<Row title="Investigation" href={path('Incidents','Investigation',i.id)}/><Row title="Recovery" href={path('Incidents','Recovery',i.id)}/></>}
 <div className="gw-bar"><Button kind="primary" onClick={()=>open('Development preview',<Handoff scope={ctx} record={i} edit/>)}>Create development　↗</Button>
 <DiscoveryLink kind="incident" record={i}/>
 <Button href={path('Incidents','History',investigation?i.id:null)}>{investigation?'Back to incident':'All incidents'}　↗</Button></div></Panel>
 <Panel title="Related sources">
 {svc&&<Row title="Service" detail={svc.name} href={path('Monitoring','Services',svc.id,{op_env:environment?.id})}/>}
 <Row title="Screen" detail="Check the recorded screen states" href={link('Design','Screens')}/>
 <Row title="Change history" detail="Confirm any release association" href="?view=Changes"/>
 {recoveryScope(ctx,i).linked.map(r=><Row key={r.id} title={r.build||r.id} href={link('Releases','Distribution',r.id)}/>)}
 <Row title="Regression" detail="Review the affected scope" href={link('Quality','Retest',null,{target:i.platformId,env:environment?.name})}/>
 <Row title="Requirements" detail="Review expected behavior" href={link('Product','Requirements')}/>
 {i.findingIds.map(id=>{
  const finding=data.quality.findings.find(f=>f.id===id)
  return <Row key={id} title={id} detail={finding?.name||'Linked finding'} onClick={()=>open('Linked finding',<>
  <Details record={finding||{id}}/>
  {finding?.regressionCaseId&&<Row title="Regression case" href={link('Quality','Cases & evidence',finding.regressionCaseId,scope)}/>}</>)}/>
 })}
 {i.caseIds.map(id=><Row key={id} title={id} detail="Linked test case" href={link('Quality','Cases & evidence',id,scope)}/>)}
 <Paged rows={related} empty="No linked tasks">{x=><Row key={x.id} title={x.name||x.id} href={workspaceTaskURL(x.id)}/>}</Paged>
 <Button kind="primary" href={quality}>Open Quality　↗</Button>
 </Panel></div>
}
export function IncidentTools({ctx}){
 const {section,item,incidents,go,path,open,close}=ctx
 const name=section==='Recovery'?'Recovery drill':'Practice incident'
 return <><Button onClick={()=>open(name,<><small>Simulation only</small>
 <Row title="1. Review scope and backup availability"/><Row title="2. Inspect the restore procedure"/>
 <Row title="3. Check recovery evidence against the affected target"/><Button onClick={close}>End simulation</Button></>)}>{name}　→</Button>
 <Field caption="Incident scope" options={choices(incidents)} value={item} onChange={id=>go(path('Incidents',section,id,{release:null}))}/></>
}
function History({ctx,rows}){
 const {path,open,state,change,incidents,service,env,d}=ctx
 const focus=rows.find(x=>['Open','Investigating'].includes(x.status))||rows[0]
 const restored=incidents.find(x=>x.status==='Recovered'||x.recovery)
 const related=incidents.flatMap(i=>recoveryScope(ctx,i).linked)
 return <div className="gw-stack wo-history">
 <Panel title="Incident history" action={<button onClick={()=>change({op_group:state.op_group==='open'?null:'open'})}>{state.op_group==='open'?'All incidents':'Open items'}　↗</button>}>
 <div className="wo-line wo-cols">{['Incident','Severity','Status','Release','Detail'].map(t=><span key={t}>{t}</span>)}</div>
 <Paged rows={rows} state={d.availability.incidents} empty={incidents.length?'No matching incidents':null}>{x=>
 <a key={x.id} className="wo-line" href={path('Incidents','History',x.id)}>
 <strong>{x.name}<small>{x.recovery||labels([service.get(x.serviceId)?.name,env.get(x.environmentId)?.name])}</small></strong>
 <span>{x.severity||'Unassigned'}</span><span data-status={x.status}>{x.status==='Recovered'?'Resolved':x.status}</span>
 <span>{labels(recoveryScope(ctx,x).linked.map(r=>r.build||r.id))||'Not linked'}</span><span>Open　→</span></a>}</Paged></Panel>
 <div className="wo-pair"><Panel title="Investigation">
 {focus&&<Row title={focus.name} detail={focus.action||'Review recorded evidence'} href={path('Incidents','Investigation',focus.id)}/>}
 <Row title="Linked changes" detail="Check the release and possible impact" onClick={()=>open('Linked changes',<Paged rows={[...new Map(related.map(r=>[r.id,r])).values()]}>
 {r=><Row key={r.id} title={r.build||r.id} href={link('Releases','Versions',r.id)}/>}</Paged>)}/>
 <div className="gw-bar"><Button kind="primary" href={path('Incidents','History',focus?.id)}>Review incident　↗</Button></div></Panel>
 <Panel title="Recovery">
 <Row title="Restore procedure" detail={restored?.runbook||'Open the recovery procedure'} href={path('Incidents','Recovery',restored?.id)}/>
 <Row title="Review recovery evidence" detail={restored?.recovery||'Inspect the recorded result'} href={path('Incidents','Recovery',restored?.id,{check:'verify'})}/>
 <div className="gw-bar"><Button href={path('Incidents','Recovery')}>All procedures　↗</Button>
 <Button href={path('Incidents','Post-incident',restored?.id)}>Lessons learned　↗</Button></div></Panel></div></div>
}
export function Incidents({ctx}){
 const {item,section,incidents,path,state,service,env,d}=ctx
 const i=incidents.find(x=>x.id===item)
 if(item&&!i)return <Panel><Row title="Incident unavailable in this scope" href={path('Incidents','History')}/></Panel>
 const rows=incidents.filter(x=>state.op_group==='open'?['Open','Investigating'].includes(x.status):state.op_group==='pending'?x.status==='Recovered'&&!x.verified:true)
 if(section==='Recovery')return <Recovery ctx={ctx} incident={i}/>
 if(i)return <Incident ctx={ctx} incident={i}/>
 if(section==='History')return <History ctx={ctx} rows={rows}/>
 return <Panel title={section}><Paged rows={rows} state={d.availability.incidents}>{x=><Row key={x.id} title={x.name} detail={labels([service.get(x.serviceId)?.name,env.get(x.environmentId)?.name,date(x.at)])} note={x.status} href={path('Incidents',section,x.id)}/>}</Paged></Panel>
}
