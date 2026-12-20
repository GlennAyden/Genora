import React,{useEffect,useRef,useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {Route,join,refs,targetName} from './development-requirements-evidence.jsx'
import {intentURL,titles} from './development-route.mjs'
import {selectChangeHistory} from './development-data.mjs'
import {HistoryComparison,NoteHistory,LogLink} from './development-change-history-records.jsx'

const panels={source:'Source stage',stage:'Source stage',compare:'Compare revisions',handoff:'Handoff context',
 changes:'Switch change',map:'History map',states:'History states',documents:'Change documents',
 sources:'Sources and limits',find:'Find an event',event:'Event details'}

export function selectHistory(api,options){
 const next=selectChangeHistory(api.pageData,{action:'select',...options})
 api.setChangeHistory(next)
 return next
}
export function openHistory(api,name,item){
 if(item){
  const inView=api.pageData.visible.some(e=>e.key===item.key)
  selectHistory(api,{focus:item.ref||item.key,...(!inView&&{category:item.categories[0],query:''})})
 }
 api.open(item?.title||panels[name],<HistoryPanel key={name} start={name} selectedKey={item?.key}/>)
}

function Stage(){
 const {pageData:page,sourcePage,openStageContext}=useDevelopment()
 const origin=page.actions.origin
 const valid=sourcePage&&sourcePage===origin?.page&&!page.issues.some(i=>i.code==='origin')
 const params=origin?.params
 return <>
 <h3>{join([page.work?.id,page.title])}</h3>
 <p>{join([page.work?.stage,page.work?.status,page.revision])}</p>
 {valid?<><p>Opened from {titles[sourcePage]}</p>
 <p>{join([params?.criterion,params?.target,params?.task,params?.attempt&&'Attempt '+params.attempt])}</p>
 <Button kind="primary" data-history-back onClick={()=>history.back()}>Back to {titles[sourcePage]}</Button></>:
 <><p>{page.issues.find(i=>i.code==='origin')?.reason||'Choose where to continue.'}</p>
 <Route intent={origin} kind="primary">{titles[origin?.page]||'All Developments'}</Route></>}
 <div className="gw-bar">
 <Route intent={page.actions.task}>Related task</Route>
 <Route intent={page.actions.validation}>Final validation</Route>
 <Route intent={page.actions.handoff}>Handoff</Route>
 <Button onClick={openStageContext}>Development path</Button>
 </div></>
}

function Documents({show}){
 const {pageData:page,demo}=useDevelopment()
 return <>
 <p>{join([page.work?.id,page.title,page.revision])}</p>
 {page.documents.included.map(d=><div key={d.id} className="gdh12-card gw-stack">
 <strong>{join([d.title,d.id,d.revision])}</strong>
 {!demo&&<Route intent={d.destination}>Open in Knowledge</Route>}</div>)}
 {!page.documents.included.length&&<p>No shareable document is available in this scope.</p>}
 {demo&&<p>Simulation documents stay separate from your project.</p>}
 {page.documents.conflicts.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 <Button onClick={()=>show('sources')}>Sources and limits</Button></>
}

function Sources({show}){
 const {pageData:page}=useDevelopment()
 return <>
 <p>{join([page.work?.id,page.title,page.revision])}</p>
 {page.summary.undated>0&&<p>Time unknown for {page.summary.undated} events. Source order is used where timestamps are unavailable.</p>}
 {page.issues.map((i,k)=><p key={k} data-issue={i.code}>{i.reason}</p>)}
 <p>Only accessible records appear in history. Missing or ambiguous references cannot be opened.</p>
 {page.example&&<p>Simulation results do not update the current validation record.</p>}
 <div className="gw-bar"><Button onClick={()=>show('documents')}>Documents</Button>
 <Route intent={page.actions.validation}>Final validation</Route>
 <Route intent={page.actions.handoff}>Handoff</Route></div></>
}

function Directory({states,show}){
 const {pageData:page,openSettings,preview,demo}=useDevelopment()
 return states?<><p>{join([page.title,page.state,page.revision])}</p>
 <p>{page.canEdit?'Simulated notes are kept only in this session.':'Notes are read only in this view.'}</p>
 {page.reason&&<p>{page.reason}</p>}
 <Button onClick={()=>show('sources')}>Sources and limits</Button>
 <Button onClick={()=>openSettings('Developer Tools')}>Developer Tools</Button>
 <Button onClick={preview}>{demo?'Exit simulation':'Preview simulation'}</Button></>:
 <>
 <p>Choose an event to review its source, compare versions and return to the opening stage.</p>
 <Button onClick={()=>show('source')}>Source stage</Button>
 <Button onClick={()=>show('compare')}>Compare revisions</Button>
 <Route intent={page.actions.discovery}>Discovery</Route>
 <Route intent={page.actions.requirements}>Requirements</Route>
 <Route intent={page.actions.design}>Design</Route>
 <Route intent={page.actions.task}>Related task</Route>
 <Route intent={page.actions.validation}>Final validation</Route>
 <Button onClick={()=>show('handoff')}>Handoff</Button>
 <Button onClick={()=>show('sources')}>Sources and limits</Button></>
}

function Find(){
 const api=useDevelopment()
 const {pageData:page,close}=api
 const [query,setQuery]=useState(page.selection.query)
 const result=selectChangeHistory(page,{action:'select',query})
 function apply(event){
  event.preventDefault()
  api.setChangeHistory(result)
  close()
 }
 return <form onSubmit={apply} className="gw-stack">
 <input type="search" aria-label="Find an event" placeholder="Find an event…" maxLength={200}
  value={query} onChange={e=>setQuery(e.target.value)}/>
 <p role="status">{result.visible.length} matches in {page.selection.category}</p>
 <div className="gw-bar"><Button type="submit" kind="primary">Apply search</Button>
 <Button type="button" onClick={()=>{selectHistory(api,{query:''});close()}}>Clear search</Button></div>
 {result.visible.slice(0,12).map(r=><div className="gdh12-card" key={r.key}>{join([r.id,r.title])}</div>)}
 </form>
}

function EventDetail({item,show}){
 const {pageData:page}=useDevelopment()
 if(!item)return <p role="status">This event is no longer available.</p>
 const revision=item.ref&&page.revisionLinks.find(r=>r.ref.kind===item.ref.kind&&r.ref.id===item.ref.id)
 const record=item.attemptId&&page.attempts.find(a=>a.taskId===item.taskId&&a.attemptId===item.attemptId)
 const documents=page.documents.included.filter(d=>item.source.some(r=>r.kind==='document'&&r.id===d.id))
 const stage=titles[item.destination?.page]
 return <>
 <p data-event-id={item.id}>{join([item.id,item.stage,item.revision,item.status||item.label,item.actorKind])}</p>
 <p>{item.at||'Time unknown'}</p>
 {item.detail&&<h3>{item.detail}</h3>}
 {item.summary!==item.detail&&<p>{item.summary}</p>}
 {item.reason&&<p>{item.reason}</p>}
 {revision&&<p>{join([revision.prior&&'Prior '+revision.prior.id,revision.supersedes&&'Replaces '+revision.supersedes.id,
  revision.targets.map(targetName).join(', ')])}</p>}
 {item.related.length>0&&<p>Related · {refs(item.related)}</p>}
 {documents.map(d=><div className="gdh12-card gw-stack" key={d.id}>
 <strong>{join([d.title,d.id,d.revision])}</strong><Route intent={d.destination}>Open in Knowledge</Route></div>)}
 {record&&<div className="gdh12-card gw-stack">
 <strong>{join([record.taskId,'Attempt '+record.attemptId,record.revision,record.current?'Current':'Historical'])}</strong>
 <p>{join([record.status,record.summary,record.reason])}</p>
 {record.proofs.map((p,i)=><p key={i}>{join([p.ref?.id,p.runId,p.result,p.target?.revision])}</p>)}
 </div>}
 {item.ref?.kind==='note'&&<NoteHistory item={item}/>}
 <div className="gw-bar">
 {item.comparison&&<Button kind="primary" onClick={()=>show('compare')}>Compare</Button>}
 {item.attemptId?<LogLink intent={item.task}>Open {item.taskId} log</LogLink>:<Route intent={item.task}>Open {item.taskId}</Route>}
 {stage&&item.destination.page!=='task-detail'&&<Route intent={item.destination}>Open {stage}</Route>}
 {item.attemptId&&<Route intent={page.actions.validation}>Final validation</Route>}
 <Button onClick={()=>show('sources')}>Sources and limits</Button>
 </div></>
}

function HistoryPanel({start,selectedKey}){
 const {pageData:page,demo,close}=useDevelopment()
 const [stack,setStack]=useState([start])
 const name=stack.at(-1)
 const item=selectedKey&&page.visible.find(e=>e.key===selectedKey)
 const ref=useRef(null)
 const show=target=>setStack(list=>list.includes(target)?list.slice(0,list.indexOf(target)+1):[...list,target])
 const back=()=>setStack(list=>list.slice(0,-1))
 useEffect(()=>{
  const dialog=ref.current.closest('dialog')
  const escape=e=>{
   if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||stack.length===1)return
   e.preventDefault()
   back()
  }
  dialog.scrollTop=0
  dialog.addEventListener('keydown',escape)
  if(stack.length>1)ref.current.querySelector('h3')?.focus({preventScroll:true})
  return ()=>dialog.removeEventListener('keydown',escape)
 },[stack])
 return <div className="gdh12-panel gw-stack" ref={ref} data-panel={name}>
 {stack.length>1&&<div className="gw-between"><h3 tabIndex={-1}>{panels[name]}</h3><Button onClick={back}>Back</Button></div>}
 {name==='changes'&&<>
 {page.changes.map(w=><Row key={w.id} current={w.id===page.work?.id} title={join([w.id,w.title])}
  detail={join([w.stage,w.status])} href={w.id===page.work?.id?null:intentURL(w.destination,demo)}
  onClick={w.id===page.work?.id?close:null}/>)}
 {!page.changes.length&&<p>No available changes.</p>}</>}
 {['source','stage'].includes(name)&&<Stage/>}
 {['states','map'].includes(name)&&<Directory show={show} states={name==='states'}/>}
 {name==='find'&&<Find/>}
 {name==='event'&&<EventDetail item={item} show={show}/>}
 {name==='compare'&&<HistoryComparison item={item}/>}
 {name==='documents'&&<Documents show={show}/>}
 {name==='sources'&&<Sources show={show}/>}
 {name==='handoff'&&<>
 <h3>{join([page.work?.id,page.title])}</h3>
 <p>Review the current evidence and outstanding work before preparing a handoff.</p>
 <Route kind="primary" intent={page.actions.handoff}>Open Completion &amp; handoff</Route>
 <Route intent={page.actions.validation}>Final validation</Route>
 </>}
 </div>
}
