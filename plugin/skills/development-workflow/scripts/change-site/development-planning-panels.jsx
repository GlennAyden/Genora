import React,{useMemo} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {selectPlanning} from './development-data.mjs'

export const refText=r=>typeof r==='string'?r:r?.name||r?.title||r?.id
export const progressText=p=>p?.total>0&&p.done!=null&&!p.unknown?p.done+'/'+p.total:null
export const checkTitle=s=>s.title||s.kind
const refs=items=>items?.map(refText).filter(Boolean).join(', ')
const join=items=>items.filter(Boolean).join('  ·  ')

export function planGroups(page){
 const used=new Set(),groups=[]
 for(const [index,phase] of page.phases.entries()){
  const {id,name,taskIds:ids,milestones,progress}=phase
  const num=progressText(progress)
  const status=num?(progress.done?num+' done':'Planned'):'Progress unknown'
  const tone=phase.current?'current':num&&progress.done===progress.total?'done':''
  const range=page.example&&ids.length>1?ids[0]+'–'+ids.at(-1):ids.join(', ')
  groups.push({key:'phase-'+index,phase,name,ids,milestones,tone,code:id||'Phase',caption:join([refs(milestones),range,status])})
  ids.forEach(k=>used.add(k))
 }
 // Keep legacy milestones and uncovered tasks visible without inventing phases.
 for(const task of page.assignments){
  const {taskId:id,title,milestoneId,depends}=task
  if(used.has(id))continue
  const after=refs(depends)
  const place=milestoneId?'Milestone '+milestoneId:'No milestone'
  groups.push({key:'task-'+id,task,name:title,ids:[id],milestones:milestoneId?[milestoneId]:[],
   code:milestoneId?'Task':'UNG',tone:'',caption:join([id,place,after?'After '+after:task.label])})
 }
 return groups
}

function TaskRows({tasks}){
 const {follow}=useDevelopment()
 return tasks.map(t=><div className="gdp8-record" data-assignment={t.taskId} key={t.taskId}>
 <Row title={t.taskId+' · '+t.title} note={t.label||t.status} onClick={t.destination?()=>follow(t.destination):null}
  detail={join([t.owner||'Owner unassigned',t.milestoneId||'No milestone'])}/>
 {!!t.depends.length&&<p>{t.suggestedAfter.length?'Proposed after ':'Requires '}{refs(t.depends)}</p>}
 {t.blockedReason&&<p>{t.blockedReason}</p>}
 {!!t.stepNames.length&&<small>{t.stepNames.join(' → ')}</small>}
 {!!t.criterionIds.length&&<small>Criteria · {refs(t.criterionIds)}</small>}
 {!!t.caseIds.length&&<small>Test cases · {refs(t.caseIds)}</small>}
 </div>)
}

function Phase({group,page,show}){
 const {phase,ids}=group
 const tasks=page.assignments.filter(t=>ids.includes(t.taskId))
 return <>
 {phase?<><h3>{join([phase.id,refs(phase.milestones),progressText(phase.progress)])}</h3>
 <p>{phase.goal||'No phase goal recorded.'}</p>
 <Row title="Start conditions" detail={phase.entry||'Not recorded'}/>
 <Row title="Expected output" detail={phase.exit||'Not recorded'}/>
 {phase.source&&<small>Source · {refText(phase.source)}</small>}</>:
 <p>{group.milestones.length?'This task belongs to a milestone without a recorded phase.':'This task has no milestone.'}</p>}
 <TaskRows tasks={tasks}/>
 {page.workstreams.filter(s=>s.taskIds.some(k=>ids.includes(k))).map((s,i)=>
 <Row key={i} title={checkTitle(s)} detail={s.summary} onClick={()=>show('check',s)}/>)}
 <Button onClick={()=>show('dependencies')}>Dependencies</Button>
 </>
}

function Readiness({page}){
 const r=page.readiness
 return <div className="gw-stack" data-readiness={r?.status||'unknown'}>
 <h3>Structural readiness · {r?.status||'Not reported'}</h3>
 <p>{r?.authorization?'Authorization · '+refText(r.authorization):'No authorization to start is recorded.'}</p>
 {r?.checks.map((c,i)=><div key={i} data-condition={c.code}><Row title={c.reason} detail={refs(c.refs)} note={c.status}/></div>)}
 {!!r?.outstanding.length&&<small>Outstanding · {refs(r.outstanding)}</small>}
 {page.replacement.map((r,i)=><div key={i} className="gdp8-record">
 <h3>{r.taskId} · Replacement plan</h3>
 <p>{refText(r.before)||'Unknown source'} → {refText(r.after)||'Unknown destination'}</p>
 <p>{join([r.decision,r.reason])}</p>
 <small>{r.caseIds.length?'Compatibility tests · '+refs(r.caseIds):'Compatibility tests missing'}</small>
 </div>)}
 </div>
}

function Streams({page,show}){
 return <>{page.workstreams.map((s,i)=>
 <Row key={i} title={checkTitle(s)} detail={s.summary} note={s.applies===false?'Excluded':null} onClick={()=>show('check',s)}/>)}
 <Readiness page={page}/></>
}

function Stream({item:s,page,show}){
 const {follow,demo,openStageWorkspace}=useDevelopment()
 const next=s.kind==='migration'?'recovery':s.kind==='testing'?'start':null
 const other=next&&page.workstreams.find(r=>r.kind===next)
 const gap=page.readiness?.outstanding.includes('migration-recovery')
 return <>
 <h3>{s.applies===false?(s.kind==='migration'?'No migration planned':'Not applicable'):s.summary||checkTitle(s)}</h3>
 {s.reason&&(s.reason!==s.summary||s.applies===false)&&<p>{s.reason}</p>}
 {s.applies==null&&<p>Applicability has not been established.</p>}
 {!!s.refs.length&&<p>References · {refs(s.refs)}</p>}
 {!!s.caseIds.length&&<p>Planned checks · {refs(s.caseIds)}</p>}
 {s.kind==='start'&&page.blocked.map(t=><p key={t.taskId}>{t.taskId} on hold · {t.blockedReason}</p>)}
 {gap&&['migration','recovery'].includes(s.kind)&&<p>Recovery steps are missing. Readiness needs review.</p>}
 {other&&<Button onClick={()=>show('check',other)}>{checkTitle(other)}</Button>}
 {s.kind==='migration'&&gap&&!other&&<Button onClick={()=>show('recovery')}>Recovery</Button>}
 <TaskRows tasks={page.assignments.filter(t=>s.taskIds.includes(t.taskId))}/>
 {s.action&&(!demo||s.action.area==='development')&&<Button onClick={()=>s.action.area==='workspace'?openStageWorkspace(s.action):follow(s.action)}>Review source</Button>}
 <Button onClick={()=>show('checks')}>Plan checks</Button>
 </>
}

function Revision({page,options,change}){
 const {close,demo}=useDevelopment()
 const {plan,diff,preview}=page
 function apply(action){
  change({action,phaseId:options.phaseId,baseRevision:page.revision})
  close()
 }
 return <>
 <h3>Active revision · {plan?.activeRevision||'Not recorded'}</h3>
 {diff?<><p>{diff.baseRevision} → {diff.candidateRevision}</p><p>{diff.reason}</p>
 {[['Added',diff.added],['Removed',diff.removed],['Changed',diff.changed],['Retest',diff.retest]].map(([name,items])=>
 items?.length?<Row key={name} title={name} detail={refs(items)}/>:null)}
 {page.example&&<p>Simulation only. The additional check keeps all {page.assignments.length} tasks and their order. Progress stays at {progressText(page.work.progress)}.</p>}
 </>:<p>No comparable revision has been recorded.</p>}
 {page.previewReason&&<p role="status">{page.previewReason}</p>}
 <div className="gw-bar"><Button onClick={close}>Cancel</Button>
 {demo&&page.canRevise&&diff&&<Button kind="primary" onClick={()=>apply(preview?'reset':'preview')}>
 {preview?'Restore '+plan.activeRevision:'Preview '+diff.candidateRevision}</Button>}</div>
 </>
}

function Results({page}){
 const {follow}=useDevelopment()
 const {comparison:c,actions}=page
 return <>
 <h3>Recorded progress · {progressText(page.work?.progress)||'Not reported'}</h3>
 <Row title="Planned" detail={refs(c?.planned)||'No plan reported'}/>
 <Row title="Recorded results" detail={refs(c?.actual)||'No results reported'}/>
 {c?.outcomes?.map((o,i)=><Row key={i} title={join([o.stage,o.revision])} detail={refs(o.caseIds)} note={o.verdict}/>)}
 {c?.unknown.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 {c?.next&&<Button kind="primary" onClick={()=>follow(c.next)}>Implementation</Button>}
 {actions.handoff&&<Button onClick={()=>follow(actions.handoff)}>Handoff</Button>}
 <TaskRows tasks={page.assignments}/>
 </>
}

function More({page,show,kind}){
 const {follow,openStageContext,openStageWorkspace,demo,preview}=useDevelopment()
 const {actions,plan}=page
 if(kind==='guide')return <>
 <p>Choose a phase to review its start conditions, expected output, owner and tasks. Select a task to inspect the recorded steps and evidence.</p>
 <Row title="1–4 · Execution order" detail={page.example?'6–8 · Open a task':null}/>
 <Row title="C · Plan checks" detail="S · Start conditions, D · Dependencies"/>
 <Row title="R · Review changes" detail="L · Theme, V · Views, Esc · Close"/>
 <Button onClick={()=>show('flow')}>Planning flow</Button></>
 if(kind==='notes'||kind==='examples')return <>
 <p>{page.summary||page.reason||'No plan notes recorded.'}</p>
 <p>{plan?.source?.length?'Sources · '+refs(plan.source):'No plan sources reported.'}</p>
 {plan?.scopeDecision&&<p>Scope decision · {refText(plan.scopeDecision)}</p>}
 {page.example&&<p>The phases follow the three milestones in this proposal. The independent check is outside those milestones. A preview changes the proposed checks for this session only.</p>}
 {page.issues.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 {demo&&<Button onClick={preview}>Simulation settings</Button>}</>
 if(kind==='handoff')return <>
 <p>{page.summary||page.title}</p>
 <p>Recorded progress · {progressText(page.work?.progress)||'Not reported'}</p>
 {page.preview&&<p>The preview does not replace the active revision.</p>}
 <TaskRows tasks={page.blocked}/>
 <Readiness page={page}/>
 {actions.handoff&&<Button onClick={()=>follow(actions.handoff)}>Open handoff</Button>}</>
 if(kind==='flow')return <>
 <p>Review the proposed order, inspect dependencies and compare the plan with recorded results.</p>
 {planGroups(page).map(g=><Row key={g.key} title={g.name} detail={g.caption} onClick={()=>show('phase',g)}/>)}
 <Row title="Plan checks" onClick={()=>show('checks')}/><Row title="Plan vs results" onClick={()=>show('results')}/>
 <Button onClick={openStageContext}>Stage context</Button></>
 return <>
 <Row title="Stage context" onClick={openStageContext}/>
 {Object.entries({roadmap:'Roadmap',requirements:'Requirements',design:'Design',implementation:'Implementation',validation:'Final validation',history:'Change history'})
  .map(([key,title])=>actions[key]&&<Row key={key} title={title} onClick={()=>follow(actions[key])}/>)}
 <Row title="Workspace" onClick={()=>openStageWorkspace(actions.workspace)}/>
 {['notes','results','examples'].map(k=><Row key={k} title={k==='examples'&&!demo?'Sources':titles[k]} onClick={()=>show(k)}/>)}
 </>
}

const titles={flow:'Planning flow',guide:'Plan guide',links:'Stage links',handoff:'Handoff',notes:'Notes',results:'Plan vs results',
 examples:'Examples',dependencies:'Dependency order',checks:'Plan checks',revise:'Review change',recovery:'Recovery'}
function panelTitle(kind,item,page){
 const title=kind==='phase'?item.name:kind==='check'?checkTitle(item):kind==='examples'&&!page.example?'Sources':titles[kind]
 return join([title,page.plan?.revision])
}
export function PlanPanel({kind,item,options,change}){
 const {pageData,open}=useDevelopment()
 const page=useMemo(()=>selectPlanning(pageData,options),[pageData,options])
 function show(key,value){
  open(panelTitle(key,value,page),<PlanPanel key={key} {...{kind:key,item:value,options,change}}/>)
 }
 const group=kind==='phase'&&planGroups(page).find(g=>g.key===item.key)
 const stream=kind==='check'&&page.workstreams.find(s=>s.kind===item.kind)
 return <div className="gw-stack gdp8-panel" data-panel={kind} data-revision={page.plan?.revision} data-stream={stream?.kind}>
 {page.preview&&<small>Preview only · Active revision {page.plan.activeRevision}</small>}
 {kind==='phase'?group?<Phase group={group} page={page} show={show}/>:<p>Phase unavailable</p>:
 kind==='dependencies'?<><p>Review the recorded prerequisites before starting the next task. Independent work can proceed once its own checks are met.</p>
 <TaskRows tasks={page.assignments}/></>:
 kind==='checks'?<Streams page={page} show={show}/>:
 kind==='check'?stream?<Stream item={stream} page={page} show={show}/>:<p>Check unavailable</p>:
 kind==='recovery'?<><p>Recovery steps are missing. The migration needs a recovery plan or an explicit reason for exclusion.</p>
 <Readiness page={page}/></>:
 kind==='revise'?<Revision {...{page,options,change}}/>:
 kind==='results'?<Results page={page}/>:
 <More {...{kind,page,show}}/>}
 </div>
}
PlanPanel.title=panelTitle
