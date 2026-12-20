import React from 'react'
import {Button,Meter} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'
import {WorkSwitcher,StageInspector,ScopePanel,ReviewPanel,stageLabels} from './development-development-path-panels.jsx'
import './development-development-path.css'

function DeviceLink({viewport}){
 const {openSettings}=useDevelopment()
 const {change}=useSimulation()
 return <Button kind="gdp-device gdp-tablet" aria-haspopup="dialog" title={'Preview '+viewport+' in Developer Tools'}
  onClick={()=>{change({viewport});openSettings('Developer Tools')}}>{viewport==='Mobile'?'Phone':viewport}</Button>
}

function Toolbar(){
 const {url,open,preview,demo,data}=useDevelopment()
 const count=demo&&data.newDevelopment.classifications.length
 return <div className="gdp-toolbar" role="navigation" aria-label="Path navigation">
 <div className="gdp-brand gdp-wide"><strong>Genora Studio</strong><span>/</span>Development<span>/</span>Path</div>
 <Button href={url('all-developments')} kind="gdp-back" data-return="path-list">
 <span className="gdp-wide">←  All developments</span><span className="gdp-compact">← List</span></Button>
 <Button kind="gdp-switch" data-return="path-switch" aria-haspopup="dialog" onClick={()=>open('Switch work',<WorkSwitcher/>)}>
 <span className="gdp-wide">Switch work</span><span className="gdp-compact">Work</span></Button>
 {count>0&&<Button kind="gdp-examples" data-return="path-examples" aria-haspopup="dialog"
 onClick={()=>open(count+' examples',<WorkSwitcher examples/>)}>
 <span className="gdp-wide">{count} examples</span><span className="gdp-compact">Examples</span></Button>}
 <Button kind="gdp-states" onClick={preview} aria-haspopup="dialog"><span>View<span className="gdp-not-phone"> states</span></span></Button>
 {demo&&<DeviceLink viewport="Desktop"/>}
 </div>
}

function StageRail(){
 const {pageData:path,open,data}=useDevelopment()
 const [viewed,select]=usePageState('viewed-stage-'+data.snapshot.revision,path.viewedStage)
 const selected=path.stages.some(s=>s.key===viewed)?viewed:path.viewedStage
 function inspect(stage){
  select(stage.key)
  open(stage.label,<StageInspector stageKey={stage.key}/>)
 }
 return <div className="gdp-rail gdp-box" role="region" aria-labelledby="path-title">
 <div className="gdp-row"><h2 id="path-title">Development path</h2>
 {!!path.stages.length&&<span className="gdp-wide">{path.stages.length} {path.stages.length===1?'stage':'stages'}</span>}</div>
 {path.stages.length?<><ol>{path.stages.map((s,index)=><li key={s.key}>
 <button type="button" data-stage={s.key} data-state={s.state} data-review={s.needsReview||undefined} data-return={'path-stage-'+s.key}
 aria-current={s.key===path.currentStage?'step':undefined} aria-pressed={s.key===selected}
 aria-haspopup="dialog" onClick={()=>inspect(s)}>
 <span aria-hidden="true">{String(s.order??index+1).padStart(2,'0')}</span>
 <span>{s.label}</span><span>{stageLabels[s.state]}{s.needsReview&&s.state==='current'&&' · Needs review'}</span><span aria-hidden="true">›</span>
 </button></li>)}</ol>
 <p className="gdp-wide">Open a stage to review it without moving progress.</p></>:
 <p role="status">No structured stages are recorded. Inspect the scope for linked tasks and documents.</p>}
 </div>
}

function PathHeading(){
 const {pageData:path,demo}=useDevelopment()
 const {work,draft,kind,scope,related}=path
 const id=work?.id||draft?.draftId
 const target=scope.targets.map(t=>t.name).filter(Boolean).join(' + ')||scope.serviceNames.join(' + ')
 const roadmap=intentURL(related.roadmap,demo)
 return <div className="gdp-heading">
 <div><h1>{path.title||id||'Development path'}</h1>
 <div className="gdp-meta">
 {id&&<span>{id}</span>}{kind&&<span className="gdp-wide">{kind}</span>}{target&&<span>{target}</span>}
 <span>{demo?'Simulation':'Read-only'}</span>
 </div></div>
 <div className="gdp-tools gdp-wide"><ScopeButton/>
 {roadmap&&<Button href={roadmap} kind="primary" data-return="path-roadmap">View roadmap <span aria-hidden="true">→</span></Button>}
 </div></div>
}

function ScopeButton({compact}){
 const {open}=useDevelopment()
 return <Button aria-haspopup="dialog" data-return={compact?'path-related-small':'path-related'} onClick={()=>open('Related work',<ScopePanel/>)}>
 Related work <span aria-hidden="true">+</span></Button>
}

function NextAction({compact}){
 const {pageData:path,open,demo,follow,draftContext}=useDevelopment()
 const {review,related}=path
 const suffix=compact?'-small':''
 if(review?.taskId&&!path.corrected)return <Button onClick={()=>open('Review '+review.taskId,<ReviewPanel/>)} data-return={'path-task'+suffix} aria-haspopup="dialog">
 Review {review.taskId}<span className="gdp-wide" aria-hidden="true">→</span></Button>
 const next=intentURL(related.next,demo)
 if(next&&path.work&&!path.corrected)return <Button href={next} data-return={'path-next'+suffix}>Continue</Button>
 if(path.draft&&draftContext)return <Button data-return={'path-draft'+suffix} onClick={()=>follow({area:'development',page:'new-development'},draftContext)}>Review draft</Button>
 return <Button data-return={'path-inspect'+suffix} onClick={()=>open('Inspect scope',<ScopePanel/>)} aria-haspopup="dialog">Review scope</Button>
}

function CurrentStage(){
 const {pageData:path,demo,data}=useDevelopment()
 const {work,review,kind,status,currentStage,scope}=path
 const stage=path.stages.find(s=>s.key===currentStage)
 const meta=work&&data.allDevelopments.meta.find(m=>m.changeId===work.id)
 const progress=work?.progress
 const heading=stage?.label||(path.draft&&!work?'Proposed path':'Stage unknown')
 const next=!path.corrected&&(review?.taskTitle||meta?.nextLabel)
 const trail=[review?.taskId,review?.attemptId&&'Attempt '+review.attemptId.replace(/^0+(?=\d)/,'')].filter(Boolean).join('  /  ')
 return <>
 <div className="gdp-current gdp-box">
 <div className="gdp-row gdp-status"><span className="gdp-wide">{work?'Current stage':'Draft'}</span>
 <span className="gdp-compact">{kind||'Development'}</span>
 <span>{status||'Status unknown'}</span></div>
 <div className="gdp-row gdp-stage"><h2>{heading}</h2>
 {!!progress?.total&&<div>{progress.done} / {progress.total}<span className="gdp-wide"> tasks</span></div>}</div>
 {progress?.percent!=null?<Meter percent={progress.percent}/>:!!progress?.total&&<p>Partial task data</p>}
 <div className="gdp-row gdp-next"><div><div className="gdp-wide">{next?'Next step':'Goal'}</div>
 <h3>{next||scope.goal||path.reason||'Inspect the recorded scope.'}</h3></div><div className="gdp-wide"><NextAction/></div></div>
 <p className="gdp-wide">{path.corrected?'Review the revised scope before continuing.':[trail,review?.summary].filter(Boolean).join('  ·  ')}</p>
 <p className="gdp-compact">{work?'Register':'Request'}  /  {heading}</p>
 </div>
 <div className="gdp-actions gdp-compact"><ScopeButton compact/><NextAction compact/>{demo&&<DeviceLink viewport="Mobile"/>}</div>
 </>
}

function ContextCards(){
 const {pageData:path,open,demo,url}=useDevelopment()
 const {review,scope,related,requestExcerpt,reason}=path
 const roadmap=intentURL(related.roadmap,demo)
 const dependencies=related.dependencies.map(d=>d.title||d.ref.id).filter(Boolean)
 const showScope=()=>open('Inspect scope',<ScopePanel/>)
 const showReview=()=>open('Review evidence',<ReviewPanel/>)
 const evidence=review?.recheck.length?'Recheck · '+review.recheck.map(r=>r.id).join(', '):
  review?.reason||review?.summary||(review?.proof.length?'Inspect the linked evidence.':'No review evidence is linked to this path.')
 return <>
 <div className="gdp-request gdp-box">
 <div className="gdp-row"><h3><span className="gdp-wide">Original request</span><span className="gdp-compact">Request</span></h3>
 {path.followUp&&<span>Follow-up request</span>}</div>
 <p>{requestExcerpt?<><span className="gdp-wide">“</span>{requestExcerpt}<span className="gdp-wide">”</span></>:scope.goal||'No shared request summary.'}</p>
 {!!dependencies.length&&<small>{dependencies.length===1?'Dependency':'Dependencies'}   /   {dependencies.join(', ')}</small>}
 </div>
 <div className="gdp-cards">
 <div className="gdp-box"><h3><span className="gdp-wide">Why this path</span>
 <button className="gdp-compact" data-return="path-scope-small" onClick={showScope} aria-haspopup="dialog">Why this path</button></h3>
 <p>{reason||'The source does not explain the choice of stages.'}</p>
 <Button kind="gdp-subtle gdp-wide" data-return="path-scope" onClick={showScope} aria-haspopup="dialog">Inspect scope</Button></div>
 <div className="gdp-box"><h3><span className="gdp-wide">Evidence &amp; blockers</span>
 <button className="gdp-compact" data-return="path-evidence-small" onClick={showReview} aria-haspopup="dialog">Evidence &amp; blockers</button></h3>
 <p>{evidence}</p>
 <Button kind="gdp-subtle gdp-wide" data-return="path-evidence" onClick={showReview} aria-haspopup="dialog">Review evidence</Button></div>
 </div>
 <div className="gdp-compact gdp-links">{roadmap&&<Button kind="gdp-subtle" href={roadmap} data-return="path-roadmap-small">View roadmap</Button>}
 <Button href={url('all-developments')}>Back to list</Button></div>
 </>
}

export default function DevelopmentPath(){
 const {pageData:path,url,route}=useDevelopment()
 const hasRecord=path.work||path.draft
 return <div className="gdp-shell">
 <Toolbar/>
 <div className="gdp-main">
 {hasRecord?<><PathHeading/>
 {path.issues.filter(i=>i.code!=='unknown-path').map((i,index)=><p key={index} role="status">{i.reason}</p>)}
 <div className="gdp-grid">
 <StageRail/><CurrentStage/><ContextCards/>
 </div></>:<div className="gdp-empty gdp-box gw-stack" aria-busy={path.state==='pending'}><h1>Development path</h1>
 <p role="status">{path.state==='pending'?'Loading development paths…':path.reason||(route.change?'This development could not be identified. Choose another work item.':'Choose a development with Switch work to inspect its path.')}</p>
 <div className="gw-bar"><Button href={url('all-developments')}>Back to list</Button>
 <Button href={url('new-development')}>New development</Button></div>
 </div>}
 </div></div>
}
