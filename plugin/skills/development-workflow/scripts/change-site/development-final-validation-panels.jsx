import React,{useState} from 'react'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {Button,Row} from './workspace-ui.jsx'
import {selectFinalValidation} from './development-data.mjs'
import {Route,targetName,join} from './development-requirements-evidence.jsx'
export {targetName}
export const summaryText=s=>s.passed==null||s.applicable==null?'Pass count unavailable':s.passed+' of '+s.applicable+' passed'
export const selectedChecks=page=>page.selected?.assessments.filter(a=>!page.selection.target||a.target?.platformId===page.selection.target)||[]

export function changeValidation(api,action,criterion,target){
 const {pageData:page,open,close,setFinalValidation}=api
 const next=selectFinalValidation(page,{action,criterion,target,baseRevision:page.revision})
 if(next.actionReason){
  open('Validation unavailable',<p role="status">{next.actionReason}</p>)
  return
 }
 setFinalValidation(next,action)
 close()
}

function Proofs({items,label}){
 if(!items?.length)return null
 return <div><strong>{label}</strong>{items.map((p,i)=><div className="gdv-proof" key={i}>
 <b>{join([p.ref?.id,p.runId,p.result,p.validity])}</b>
 <small>{join([targetName(p.target),p.target?.device,p.target?.environment,p.target?.build,p.target?.revision,p.at])}</small>
 {p.reason&&<small>{p.reason}</small>}
 </div>)}</div>
}

function Issues({items}){
 return items?.map((i,k)=><p key={k} data-limit={i.code}>{typeof i==='string'?i:i.reason||i.message}</p>)
}

function Evidence({page}){
 const c=page.selected
 const {demo,data}=useDevelopment()
 if(!c)return <p>The selected criterion is no longer available.</p>
 const mobile=demo&&page.example&&c.id==='AC-2'
 return <>
 <h3>{join([c.id,c.text,c.state])}</h3>
 <p>{c.reason}</p>
 <p>Expected · {c.expected||c.measure||'Not recorded'}</p>
 <p>{join([demo?'Simulation':'Project snapshot',c.requirementId,'Review revision '+(page.revision||'unknown')])}</p>
 {mobile&&<div className="gdv-card">
 <strong>SYNC-02 · Playback position</strong>
 {data.implementation.attempts.map(a=><p key={a.id}>
 {join([a.revision,a.status,a.summary,a.cause])}</p>)}
 </div>}
 {selectedChecks(page).map((a,i)=><div key={i} className="gw-stack gdv-card" data-assessment={a.caseId} data-target={a.target?.platformId}>
 <h3>{join([a.caseId||'No case',a.kind,a.method,a.state])}</h3>
 <p>{join([targetName(a.target),a.target?.device,a.target?.environment,'Build '+(a.build||'not recorded')])}</p>
 <p>{join([a.runId||'No confirmed run',a.result,a.revision,a.at])}</p>
 <Issues items={a.limits}/>
 {!a.current.length&&<p>No current evidence is available for this target.</p>}
 <Proofs items={a.current} label="Current evidence"/>
 <Proofs items={a.prior} label="Earlier or incompatible evidence"/>
 <div><Route intent={a.destination}>{a.caseId?'Open case in Quality':'Open coverage in Quality'}</Route></div>
 </div>)}
 <div className="gw-bar">
 <Route intent={page.actions.task}>Related task</Route>
 <Route intent={page.actions.history} focus={page.selection}>History</Route>
 <Route intent={page.actions.workspace}>View all in Quality</Route>
 </div></>
}

function Checks({page}){
 return <>
 <p>Review each applicable group and collect all failures before repeating the full batch.</p>
 {!page.checks.length&&<p>No verification scope is available.</p>}
 {page.checks.map(c=><div key={c.kind} className="gdv-card gw-stack" data-domain={c.kind}>
 <h3>{join([c.title,c.state])}</h3>
 {!!c.caseIds?.length&&<p>{c.caseIds.join(', ')}</p>}
 {c.reason&&<p>{c.reason}</p>}
 {!!c.targets.length&&<p>{c.targets.map(targetName).join(', ')}</p>}
 <Proofs items={c.proofs} label="Evidence"/>
 <Issues items={c.gaps.filter(gap=>gap.reason!==c.reason)}/>
 </div>)}</>
}

function Outcome({page,show,handoff}){
 const {summary,goalOutcome:goal,actions,selection}=page
 return <>
 <h3>{page.scope?.goal||'Goal not recorded'}</h3>
 <p>{join([summaryText(summary),summary.open!=null&&summary.open+' open',summary.excluded!=null&&summary.excluded+' excluded'])}</p>
 {summary.partial&&<p>Coverage is incomplete.</p>}
 {page.criteria.filter(c=>summary.openIds.includes(c.id)||!c.required).map(c=><p key={c.id}>
 {join([c.id,c.text,c.state,c.reason])}</p>)}
 {goal?<div className="gdv-card gw-stack">
 <h3>{join([goal.stage,goal.status])}</h3>
 <p>{join(['Recorded verdict',goal.recordedVerdict||'Not recorded',goal.revision,goal.at])}</p>
 <Issues items={goal.checks}/>
 </div>:<p>No goal review is recorded.</p>}
 <p>Handoff can include open checks. Reviewing it does not close the work or authorize release.</p>
 <div className="gw-bar"><Button onClick={()=>show('checks')}>Checks</Button>
 {handoff?<Route intent={actions.handoff} focus={selection}>Open handoff</Route>:<Button onClick={()=>show('handoff')}>Handoff</Button>}
 </div></>
}

function Decisions({page}){
 const {data,demo}=useDevelopment()
 const [note,save]=usePageState('validation-note','')
 const [draft,change]=useState(note)
 return <>
 {data.requirements.decisions.map(d=><div key={d.id}><h3>{join([d.id,d.title,d.status])}</h3><p>{d.reason}</p></div>)}
 {!data.requirements.decisions.length&&<p>No decisions are linked to this development.</p>}
 {demo&&page.example&&<><p>This note stays in the simulation for this visit. It does not change results or decisions.</p>
 <input aria-label="Simulation note" maxLength={500} value={draft} onChange={e=>change(e.target.value)}/>
 <Button onClick={()=>save(draft)} disabled={note===draft}>Keep note</Button>
 {note&&<p role="status">{note}</p>}</>}
 </>
}

function Find({page}){
 const api=useDevelopment()
 const [term,search]=useState('')
 const matches=page.criteria.filter(c=>join([c.id,c.text,c.state,...c.caseIds,...c.taskIds,...c.targets.map(targetName)])
  .toLowerCase().includes(term.trim().toLowerCase()))
 return <>
 <input type="search" aria-label="Find criterion, case or task" placeholder="Criterion, target, case or task"
 value={term} onChange={e=>search(e.target.value)}/>
 {!matches.length&&<><p>No matching criteria.</p><Button onClick={()=>search('')}>Clear search</Button></>}
 {matches.map(c=><Row key={c.id} title={join([c.id,c.text])} detail={join([...c.caseIds,...c.taskIds])} note={c.state}
 onClick={()=>changeValidation(api,'select',c.id)}/>)}
 </>
}

function Related({page,show,tasksOnly}){
 const {actions,selected,selection}=page
 const links=selected?.repairLinks.filter(t=>!selection.target||!t.target||t.target.platformId===selection.target)||[]
 return <>
 {!links.length&&<p>No repair task is linked to the current selection.</p>}
 {links.map((t,i)=><div key={i} className="gw-bar">
 <Route intent={t.destination}>{join([t.taskId,t.title,targetName(t.target)])}</Route></div>)}
 {!tasksOnly&&<div className="gw-bar">
 <Route intent={actions.requirements} focus={selection}>Requirements</Route>
 <Route intent={actions.implementation}>Implementation</Route>
 <Route intent={actions.history} focus={selection}>History</Route>
 <Button onClick={()=>show('checks')}>Checks</Button><Button onClick={()=>show('find')}>Find</Button>
 <Button onClick={()=>show('handoff')}>Handoff</Button>
 </div>}</>
}

function States({page,show,reset}){
 const api=useDevelopment()
 if(!api.demo||!page.example)return <><p>Project results are read only. Explore example states in a separate simulation.</p>
 <Button onClick={api.preview}>Simulation</Button></>
 if(!page.canSimulate)return <p>{page.actionReason||'The simulation cannot be changed with this revision or access.'}</p>
 if(reset)return <>
 <p>Restore the original validation results and task progress in this simulation?</p>
 <div className="gw-bar"><Button onClick={api.close}>Cancel</Button>
 <Button kind="primary" onClick={()=>changeValidation(api,'reset')}>Return to baseline</Button></div>
 </>
 const baseline=['baseline','missing','expired','wrong-target'].includes(page.stage)
 return <>
 {baseline?<><p>Inspect sample evidence for Mobile. Project records remain unchanged.</p>
 {['missing','expired','wrong-target'].map((action,i)=><Button key={action} data-sample={action}
 onClick={()=>changeValidation(api,action)}>{['Missing Mobile proof','Expired','Wrong target'][i]}</Button>)}
 </>:<p>Return to the original simulation before inspecting a different evidence sample.</p>}
 <Button onClick={()=>show('reset')}>Return to baseline</Button>
 </>
}

export function ValidationPanel({kind,show}){
 const {pageData:page}=useDevelopment()
 return <div className="gw-stack gdv-panel" data-panel={kind}>
 {kind==='map'&&<>
 <p>Choose a criterion, inspect its target and open its evidence. If a check failed, review the linked task before retesting. Compare attempts before handoff.</p>
 <div className="gw-bar">
 {page.selected&&<Button onClick={()=>show('evidence')}>Open evidence</Button>}
 <Button onClick={()=>show('goal')}>Goal outcome</Button><Button onClick={()=>show('checks')}>Checks</Button>
 <Button onClick={()=>show('related')}>Related work</Button><Button onClick={()=>show('find')}>Find</Button>
 </div>
 <p>E · Evidence  M · Map  V · Views</p>
 </>}
 {['evidence','log'].includes(kind)&&<Evidence page={page}/>}
 {['goal','handoff','review'].includes(kind)&&<Outcome page={page} show={show} handoff={kind==='handoff'}/>}
 {kind==='find'&&<Find page={page}/>}
 {kind==='notes'&&<Decisions page={page}/>}
 {kind==='checks'&&<Checks page={page}/>}
 {['states','reset'].includes(kind)&&<States page={page} show={show} reset={kind==='reset'}/>}
 {['related','tasks'].includes(kind)&&<Related page={page} show={show} tasksOnly={kind==='tasks'}/>}
 </div>
}
