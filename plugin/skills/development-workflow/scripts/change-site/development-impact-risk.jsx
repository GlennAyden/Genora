import React,{useLayoutEffect,useRef} from 'react'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {Button} from './workspace-ui.jsx'
import {RiskPanel,Issues,panelTitle} from './development-impact-risk-panels.jsx'
import './development-impact-risk.css'

function Overview({page,show}){
 const {risks,findings,gaps,reason,state}=page
 return <div className="gdir-overview">
 {reason&&<p role="status">{reason}</p>}
 {!risks.length&&!reason&&<p role="status">{state==='pending'?'Reading risk records…':'No risk assessment is available for this scope.'}</p>}
 {!!risks.length&&<div className="gdir-list" role="group" aria-label="Risk estimates">
 {risks.map((r,i)=><button className="gdir-row" data-risk={r.id} data-tone={r.assessment} key={r.id}
  aria-keyshortcuts={i<9?String(i+1):undefined} onClick={()=>show('risk',r.id)}>
 <span className="gdir-marker">{r.ref&&r.id.length<=3?r.id:i+1}</span>
 <span><strong>{r.category}</strong><small>{r.assessment==='Unknown'?'Unknown':r.severity||r.assessment}{r.summary&&<>  ·  {r.summary}</>}</small></span>
 <span aria-hidden="true">❯</span></button>)}
 </div>}
 {!!findings.length&&<div className="gdir-list gdir-findings" role="group" aria-label="Findings">
 {findings.map((f,i)=><button className="gdir-row" data-finding={f.id} data-tone="Finding" key={f.id}
  aria-keyshortcuts={risks.length+i<9?String(risks.length+i+1):undefined} onClick={()=>show('finding',f.id)}>
 <span className="gdir-marker">{String(i+1).padStart(2,'0')}</span>
 <span><strong>{f.title||f.id}</strong><small>{f.summary||f.state||'Finding'}</small></span>
 <span aria-hidden="true">❯</span></button>)}
 </div>}
 {!page.example&&<Issues rows={[...page.issues,...gaps].filter(i=>i.code!=='offline')}/>}
 </div>
}

function Heading({page,pane}){
 const {demo,closeOverlay}=useDevelopment()
 const title=page.work?.title||page.title
 const targets=page.targets.map(t=>t.name||t.platformId).join(' + ')
 const count=page.risks.length
 return <div className="gdir-heading">
 <div className="gdir-top">
 <div className="gdir-context">
 {page.work?.id&&<><span>{page.work.id}</span><span>/</span></>}
 {title&&<><span className="gdir-full">{title}</span><span className="gdir-full">/</span></>}
 <span>{demo?'Simulation':'Read only'}</span>
 </div>
 <Button kind="gdir-close" aria-label="Close risks" onClick={()=>closeOverlay()}>×</Button>
 </div>
 <h2 tabIndex={-1} id="gdir-title">{pane?panelTitle(page,pane):'Impact risks'}</h2>
 {!pane&&count>0&&<p className="gdir-summary">
 {targets&&<><span>{targets}</span><span className="gdir-full">/</span><span className="gdir-phone">·</span></>}
 <span>{count} {count===1?'item':'items'} to review</span>
 <span className="gdir-full">·</span><span className="gdir-desktop">Risk estimates are separate from test results.</span>
 <span className="gdir-tablet">Risks and results are separate.</span>
 </p>}
 </div>
}

function Footer({page,pane,back,show}){
 const {closeOverlay}=useDevelopment()
 const review=pane?.kind==='retest'
 return <div className="gdir-footer">
 {pane&&<Button onClick={back}>Back</Button>}
 <Button onClick={()=>closeOverlay()}>Map</Button>
 {!pane&&<Button aria-keyshortcuts="G" onClick={()=>show('guide')}>Guide</Button>}
 {review?<Button kind="primary" onClick={()=>show('overview')}>Risks</Button>:
 <Button kind="primary" aria-label="Retest scope" aria-keyshortcuts={pane?undefined:'T'}
  disabled={!page.work} onClick={()=>show('retest')}>
 <span className="gdir-full">Retest scope</span><span className="gdir-phone">Retests</span>
 </Button>}
 </div>
}

// Only keep navigation keys and scroll positions in the current history entry.
// A change of revision cannot restore a detail from an older assessment.
export default function ImpactRisk(){
 const {pageData:page,closeOverlay,data,entry,viewState}=useDevelopment()
 const root=useRef(null),body=useRef(null)
 const scope='impact-risk:'+JSON.stringify([page.work?.id,page.revision])
 const [path,setPath]=usePageState(scope,[])
 const pane=path.at(-1)
 const key=entry+'|'+scope+'|'+JSON.stringify(path)
 const controls=()=>Array.from(root.current.querySelectorAll('button,a'))
 function remember(change){viewState.set(key,{...viewState.get(key),...change})}
 function show(kind,id){
  const found=path.findIndex(s=>s.kind===kind&&s.id===id)
  setPath(kind==='overview'?[]:found<0?[...path,{kind,id}]:path.slice(0,found+1))
 }
 function back(){
  if(pane)setPath(path.slice(0,-1))
  else closeOverlay()
 }
 useLayoutEffect(()=>{
  const el=root.current,position=viewState.get(key)
  // Ignore the focus event that showModal sends to the first button.
  el.showModal()
  if(position)viewState.set(key,position)
  else viewState.delete(key)
  return ()=>el.close()
 },[])
 useLayoutEffect(()=>{
  const {top=0,focus}=viewState.get(key)||{}
  body.current.scrollTop=top
  const button=focus!=null&&controls()[focus]
  const target=button&&!button.disabled?button:root.current.querySelector('h2')
  target.focus({preventScroll:true})
 },[key])
 function shortcut(e){
  if(pane||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||e.isComposing||
    e.target.closest('input,textarea,select,[contenteditable=true]'))return
  const button=controls().find(el=>el.getAttribute('aria-keyshortcuts')===e.key.toUpperCase())
  if(!button||button.disabled)return
  e.preventDefault()
  button.focus()
  button.click()
 }
 function backdrop(e){
  if(e.target!==root.current)return
  const r=root.current.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeOverlay()
 }
 return <dialog ref={root} className="gdir" aria-labelledby="gdir-title" data-panel={pane?.kind||'overview'}
  data-change={page.work?.id} data-filter={page.selection.filter} data-revision={page.revision}
  data-mode={page.selection.viewMode} data-focus={page.selection.focus?.id} data-target={page.selection.target}
  onCancel={e=>{e.preventDefault();back()}} onClick={backdrop} onKeyDown={shortcut}
  onFocus={e=>{if(e.target.matches('button,a'))remember({focus:controls().indexOf(e.target)})}}>
 <Heading page={page} pane={pane}/>
 <div className="gdir-body" ref={body} tabIndex={0} aria-busy={page.state==='pending'}
  onScroll={e=>remember({top:e.currentTarget.scrollTop})}>
 {data.snapshot.offline&&<p className="gdir-warning" role="status">Offline · Local snapshot {page.revision}</p>}
 {pane?<RiskPanel page={page} pane={pane} show={show}/>:<Overview page={page} show={show}/>}
 </div>
 <Footer page={page} pane={pane} back={back} show={show}/>
 </dialog>
}
