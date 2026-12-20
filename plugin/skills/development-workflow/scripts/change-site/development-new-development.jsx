import React,{useRef} from 'react'
import {Button} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {selectNewDevelopment} from './development-data.mjs'
import {intentURL} from './development-route.mjs'
import {MoreRequests,RequestPanel} from './development-new-development-panels.jsx'
import './development-new-development.css'

const draftNote='Only a draft. Saving a record does not authorize work.'
const labels={new:'No matching work','follow-up':'Matching work',discussion:'Discussion',ambiguous:'Possible matches',
 clarification:'Clarification',withdrawn:'Withdrawn',audit:'Audit',investigation:'Investigation',conflict:'Check source'}
const panels={record:'Preview record',correct:'Correct scope',cancel:'Cancel this draft?'}

function RequestHeader({record,choose,path}){
 const {url,open,preview,demo}=useDevelopment()
 const show=()=>open('More requests',<MoreRequests selected={record.request?.id} choose={choose}/>)
 return <div className="gdn-toolbar" role="navigation" aria-label="Request navigation">
 <div className="gdn-wide gdn-brand"><strong>Genora Studio</strong><span>/</span>Development</div>
 <Button href={url('all-developments')} kind="gdn-back" data-return="all-requests">
 <span className="gdn-wide">←  All developments</span><span className="gdn-compact">← List</span></Button>
 <Button href={url('overview')} kind="gdn-home gdn-tablet">Overview</Button>
 {path&&<Button onClick={path} kind="gdn-path gdn-wide" data-return="request-path">Development path</Button>}
 {!!record.requests.length&&<Button kind="gdn-more" data-return="request-picker" aria-haspopup="dialog" onClick={show}>
 <span className="gdn-wide">More requests</span><span className="gdn-compact">{demo?'Examples':'Requests'}</span></Button>}
 <Button kind="gdn-states" onClick={preview} aria-haspopup="dialog"><span className="gdn-wide">View states</span><span className="gdn-compact">States</span></Button>
 </div>
}

function RequestPicker({record,choose}){
 const {demo}=useDevelopment()
 const ai=record.requests.filter(r=>r.area!=='Operations')
 const ops=record.requests.filter(r=>r.area==='Operations')
 function group(title,items){
  if(!items.length)return null
  return <><h2>{title}</h2>
  {items.map(r=><button key={r.id??'@anonymous'} data-request={r.id} onClick={()=>choose(r.id)}
   aria-pressed={r.id===record.request?.id}>
   <span>{r.label}{r.detail&&<small>{r.detail}</small>}</span><span aria-hidden="true">→</span>
  </button>)}</>
 }
 return <div className="gdn-sidebar gdn-wide" role="group" aria-label="Request sources">
 {group(demo?'From your AI tool':'Shared requests',demo?ai.slice(0,4):ai)}
 {group('From Operations',ops)}
 {demo&&<p>Choose an example to see how the request is understood.</p>}
 </div>
}

function Classification({record}){
 const {request,origin,draft,decision:d}=record
 const code=draft?.changeId||draft?.draftId||origin.ref?.id
 const target=draft?.targets.map(t=>t.name).join(' + ')||origin.target?.name
 const source=origin.area==='Operations'?[origin.ref?.id,...origin.related.map(r=>r.id)].filter(Boolean).join(' · '):
  d.state==='new'&&!record.demo?'Proposed work':labels[d.state]
 const scope=[draft?.scope[0],target].filter(Boolean).join(' · ')
 const status=d.corrected?'Revised draft':d.answer==='later'?'Decision deferred':d.answer?'Proposed answer':
  d.state==='new'?'Automatic draft':d.state==='follow-up'?'Existing work':null
 return <div className="gdn-box gdn-summary" aria-live="polite">
 <div className="gdn-origin"><span>{origin.area}{source&&' / '+source}</span><span className="gdn-wide">{code}</span></div>
 <p className="gdn-quote">{request.summary?'“'+request.summary+'”':'No shareable request summary.'}</p>
 <div className="gdn-class"><h2>{draft?.title||request.label}</h2>
 {draft&&<div>{draft.kind&&<span className="gw-chip">{draft.kind}</span>}
 {status&&<span className="gw-chip gdn-positive">{status}</span>}</div>}</div>
 {!!draft?.reasons.length&&<p className="gdn-reason">{draft.reasons.join(' ')}</p>}
 {d.reason&&<p className="gdn-reason">{d.reason}</p>}
 {draft?.incompleteTargets&&<p role="status">Some targets could not be verified.</p>}
 {scope&&<div className="gdn-scope">{code&&<span className="gdn-compact">{code} · </span>}{scope}</div>}
 </div>
}

function StagePreview({draft,path}){
 const {proposedStages:stages,proposedTasks:tasks}=draft
 if(!stages.length&&!tasks.length)return null
 return <div className="gdn-plans">
 <div className="gdn-box"><h3>Stage preview</h3>
 {path&&stages.length?<button className="gdn-stages" aria-label="Scope and stages" data-return="scope-stages" onClick={path}>
 {stages.join(' → ')}</button>:<div className="gdn-stages">{stages.join(' → ')||'Stages not proposed'}</div>}
 <p className="gdn-note">{draftNote}</p></div>
 <div className="gdn-box"><h3>Proposed tasks</h3>
 {tasks.length?<ol>{tasks.map((t,i)=><li key={i}><span aria-hidden="true">{String(i+1).padStart(2,'0')}</span>{t}</li>)}</ol>:
 <p className="gdn-note">No tasks proposed.</p>}</div></div>
}

function Matches({record}){
 const {demo,data}=useDevelopment()
 const {decision,matches}=record
 return <div className="gdn-box gw-stack">
 <h3>{decision.question||'Related work'}</h3>
 {matches.map(m=>{
  const w=data.allDevelopments.items.find(row=>row.id===m.workId)
  const href=intentURL(m.destination,demo)
  return <div className="gw-between" key={m.workId}>
  <div><strong>{m.workId} · {m.title}</strong><p>{m.reason}</p>
  {w&&<p>{[w.stage,w.progress?.total&&w.progress.done+' / '+w.progress.total+' tasks'].filter(Boolean).join(' · ')}</p>}</div>
  {href&&<Button href={href} data-return={'candidate-'+m.workId}>{m.confirmed?'View path':'Inspect candidate'}</Button>}
  </div>
 })}
 </div>
}

function Clarification({record,update}){
 const {decision:d}=record
 return <div className="gdn-box gw-stack">
 <h3>{d.question||'This request needs clarification.'}</h3>
 {d.answer&&<p role="status">{d.answer==='later'?'Decision deferred. No work has started.':record.draft?.scope.join(' · ')}</p>}
 {d.canUndo?<div><Button onClick={()=>update({answer:null})}>Change answer</Button></div>:
 record.demo&&!record.readOnly&&!record.offline&&!d.reason&&d.options.length>0?
 <div className="gw-bar">{d.options.map(option=>{
  const answer=option==='Decide later'?'later':option.toLowerCase()
  return <Button key={option} onClick={()=>update({answer})}>{answer==='later'?option:option+' list'}</Button>
 })}</div>:<p>{d.options.join(' · ')}</p>}
 </div>
}

function Review({record,options,update}){
 const {demo,open,follow,url}=useDevelopment()
 const {decision:d,origin,draft,actions}=record
 const existing=d.state==='follow-up'
 const operations=origin.area==='Operations'
 function inspect(kind){open(panels[kind],<RequestPanel {...{kind,options,update}}/>)}
 const allowCorrection=existing||d.state==='new'
 return <div className="gdn-review">
 <div className="gw-between"><h3>Review in Studio</h3><p>Preview only  ·  Nothing is executed</p></div>
 <p className="gdn-note gdn-phone">{draftNote}</p>
 <div className="gdn-actions">
 {operations&&actions.discovery?.enabled&&<Button kind="primary" onClick={()=>follow(actions.discovery,options)} data-return="open-discovery">Open Discovery</Button>}
 {existing&&actions.continue?.enabled&&<Button kind="primary" href={intentURL(actions.continue,demo)} data-return="continue-request">View current work</Button>}
 {draft&&(!existing||d.corrected)&&<Button kind={operations?'':'primary'} onClick={()=>inspect('record')} aria-haspopup="dialog" data-return="preview-record">Preview record</Button>}
 {d.corrected&&d.canUndo?<Button onClick={()=>update({corrected:false})}>Undo</Button>:
 allowCorrection&&draft&&<Button onClick={()=>inspect('correct')} aria-haspopup="dialog">Correct scope</Button>}
 {d.canCancel&&<Button onClick={()=>inspect('cancel')} aria-haspopup="dialog">Cancel draft</Button>}
 {existing&&<Button href={url('all-developments')}>Leave unchanged</Button>}
 {operations&&origin.returnTo?.enabled&&!demo&&<Button href={intentURL(origin.returnTo)}>Return to Operations</Button>}
 </div></div>
}

function ViewportLinks(){
 const {openSettings}=useDevelopment()
 const {change}=useSimulation()
 return <div className="gdn-devices gdn-compact gdn-tablet">
 {['Desktop','Mobile'].map(viewport=><Button key={viewport} aria-haspopup="dialog" title={'Preview '+viewport+' in Developer Tools'}
 onClick={()=>{change({viewport});openSettings('Developer Tools')}}>{viewport}</Button>)}
 </div>
}

export default function NewDevelopment(){
 const {pageData,data,demo,draftContext,viewState,close,go,url,follow}=useDevelopment()
 const content=useRef(null)
 const {projectId,revision,mode}=data.snapshot
 const [selection,setSelection]=usePageState('request-'+mode+'-'+projectId,
  ()=>({id:draftContext?.requestId??pageData.request?.id}))
 const requestId=selection.id
 // The selected row belongs to the history entry. Draft choices survive revisiting
 // the same request in this demo session and are never stored in the project.
 const key=JSON.stringify(['request',mode,projectId,revision,requestId])
 const saved=demo&&viewState.get(key)
 const previous=draftContext?.requestId===requestId?draftContext:null
 const options={requestId,...(saved||previous),baseRevision:saved?.baseRevision??previous?.baseRevision??revision}
 const record=selectNewDevelopment(pageData,options)
 const {decision,request,draft,actions,origin}=record
 const state=decision.state
 const suspended=record.offline&&(options.corrected||options.withdrawn||options.answer)
 const path=!suspended&&actions.path?.enabled?()=>follow(actions.path,options):null
 function choose(id){
  close()
  setSelection({id})
 }
 function update(patch){
  if(!demo||!requestId)return
  viewState.set(key,{...options,...patch})
  choose(requestId)
  requestAnimationFrame(()=>content.current?.focus({preventScroll:true}))
 }
 const inactive=['discussion','withdrawn','conflict','ambiguous'].includes(state)
 const hasRequests=!!record.requests.length
 return <div className="gdn-shell">
 <RequestHeader {...{record,choose,path}}/>
 <div className="gdn-main">
 <div className="gdn-head">
 <div><h1>New development</h1>
 <small>{data.project.title}  /  {demo?<>Simulation<span className="gdn-compact"> only</span></>:'Read-only preview'}</small></div>
 <span className="gw-chip gdn-wide">{demo?'Simulation only  ·  No live changes':'Read-only  ·  No live changes'}</span>
 {path&&<Button kind="gdn-path gdn-compact" onClick={path} data-return="compact-request-path"><span className="gdn-tablet">Open path</span>
 <span className="gdn-phone">Path</span></Button>}
 </div>
 <div className={'gdn-grid'+(hasRequests?'':' gdn-single')}>
 {hasRequests&&<RequestPicker {...{record,choose}}/>}
 <div className="gdn-content" data-state={state} ref={content} tabIndex={-1}>
 {suspended?<div className="gdn-box gw-stack" role="status">
 <h2>{options.withdrawn?'Draft withdrawn':'Local draft paused'}</h2>
 <p>Reconnect to review the current simulation. Your draft choices have been kept.</p>
 <div><Button href={url('all-developments')}>Back to list</Button></div>
 </div>:!request||state==='conflict'||state==='withdrawn'?<div className="gdn-box gw-stack">
 <h2>{state==='withdrawn'?'Draft withdrawn':state==='conflict'?'Review the source':record.state==='pending'?'Loading requests…':'No shared requests'}</h2>
 {state==='withdrawn'&&<strong>{draft?.title} · {draft?.draftId}</strong>}
 <p role="status">{decision.reason}</p>
 {state==='empty'&&record.state!=='pending'&&<p>Describe the change in your AI tool and share a request with this project.</p>}
 <div className="gw-bar"><Button href={url('all-developments')}>Back to list</Button>
 {!demo&&state==='empty'&&<Button onClick={()=>go('new-development',{},true)}>Open simulation</Button>}
 {state==='conflict'&&<Button onClick={()=>location.reload()}>Reload request</Button>}</div>
 </div>:<>
 <Classification record={record}/>
 {record.matches.length>0&&state!=='discussion'&&<Matches record={record}/>}
 {state==='clarification'&&<Clarification {...{record,update}}/>}
 {origin.area==='Operations'&&decision.question&&<div className="gdn-box gw-stack"><h3>Open question</h3><p>{decision.question}</p></div>}
 {!inactive&&draft&&<StagePreview {...{draft,path}}/>}
 {!inactive&&(draft||actions.continue)?<Review {...{record,options,update}}/>:<div><Button href={url('all-developments')}>Back to list</Button></div>}
 {demo&&<ViewportLinks/>}
 </>}
 </div>
 </div>
 </div>
 </div>
}
