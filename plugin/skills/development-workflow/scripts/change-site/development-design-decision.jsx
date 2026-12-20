import React,{useLayoutEffect,useRef,useState} from 'react'
import {useDevelopment} from './development-ui.jsx'
import {Button} from './workspace-ui.jsx'
import {selectDesignDecision} from './development-data.mjs'
import {pairName} from './development-design-panels.jsx'
import {Overview,Alternatives,Compare,Review,Evidence,Help} from './development-design-decision-panels.jsx'
import {useSourceTab} from './development-design-decision-preview.jsx'
import './development-design-decision.css'

const titles={
 overview:'Design decision',options:'New design',edit:'Small edit',compare:'Before vs planned',confirm:'Review decision',
 deferred:'Decision deferred',confirmed:'Simulation confirmed',evidence:'Decision evidence',guide:'Decision guide'
}
const parents={options:'overview',edit:'overview',compare:'options',guide:'overview',evidence:'overview',
 states:'evidence',empty:'states',restricted:'states',summary:'restricted',unavailable:'states',reading:'unavailable'}

function Heading({page,pane}){
 const {demo,closeOverlay}=useDevelopment()
 return <div className="gddc-head">
 <div className="gddc-top">
 <div className="gddc-crumb">
 {page.work?.id&&<><span>{page.work.id}</span><span>/</span></>}
 <span>Design</span><span>/</span><span>{demo?'Simulation':'Read only'}</span></div>
 <Button kind="gddc-close" aria-label="Close decision" onClick={()=>closeOverlay()}>×</Button>
 </div>
 <h2 tabIndex={-1} id="gddc-title">{titles[pane]||'Source states'}{pane==='options'&&' / '+page.viewedOptionId}</h2>
 {page.context&&<p className="gddc-pair"><span>{page.screen.name||page.screen.id}</span><span>/</span>
 <span>{pairName(page.variant,' · ')}</span></p>}</div>
}

function Controls({page,option,pane,back,show,act,view,launch}){
 const {demo,closeOverlay}=useDevelopment()
 const {actions,canChoose,options}=page
 const close=<Button onClick={()=>closeOverlay()}>Close</Button>
 if(!page.context||page.phase==='conflict')return close
 const link=(key,name)=>{
  const enabled=!!actions[key]&&(!demo||page.example)&&
   (key!=='compare'||page.canCompare)&&(key!=='exploration'||option?.matches)
  return <Button disabled={!enabled} data-tab={key} aria-label={name+' in a new tab'}
   onClick={e=>launch(key,e.currentTarget)}>{name} ↗</Button>
 }
 const previous=<Button onClick={back}>Back</Button>
 const choose=demo&&<Button kind="primary" disabled={!canChoose} onClick={()=>act('choose')}>
 {option?'Choose '+option.id:'Review'}</Button>
 if(pane==='overview')return <>
 {link('compare','Compare')}{link('prototype','Prototype')}
 <Button aria-keyshortcuts="G" onClick={()=>show('guide')}>Guide</Button>
 <Button aria-keyshortcuts="E" onClick={()=>show('evidence')}>Evidence</Button>
 {page.proposal&&<Button kind={options.length?'':'primary'} aria-keyshortcuts="R" onClick={()=>view(null)}>Small edit</Button>}
 {!!options.length&&<Button kind="primary" aria-keyshortcuts="N"
  onClick={()=>view(option?.id??options[0].id)}>New design</Button>}
 </>
 if(pane==='options')return <>
 {link('exploration','Exploration')}{link('prototype','Prototype')}
 {previous}<Button onClick={()=>show('compare')}>Compare</Button>{choose}</>
 if(pane==='compare')return <>
 {link('compare','Compare')}{link('prototype','Prototype')}{previous}{choose}</>
 if(pane==='edit')return <>{previous}
 {demo&&<Button disabled={!canChoose} onClick={()=>act('defer')}>Decide later</Button>}{choose}</>
 if(pane==='confirm')return <>
 <Button onClick={back}>Cancel</Button><Button onClick={()=>act('defer')}>Decide later</Button>
 <Button kind="primary" disabled={!canChoose} onClick={()=>act('confirm')}>Confirm preview</Button></>
 if(pane==='deferred')return <>{close}<Button kind="primary" onClick={back}>Revisit</Button></>
 if(pane==='confirmed')return <Button kind="primary" onClick={()=>act('done')}>Done</Button>
 return previous
}

// Local selector state lasts for one overlay. Store only navigation and the
// staged candidate, and always re-read approval and access from the projection.
function DecisionDialog({source,changed}){
 const {closeOverlay,data,toggleTheme}=useDevelopment()
 const [viewing,setViewing]=useState(null)
 const [pane,setPane]=useState('overview')
 const root=useRef(null),body=useRef(null),positions=useRef(new Map())
 const draft=viewing&&selectDesignDecision(source,viewing)
 const page=draft&&viewing.candidate&&draft.canChoose?
  {...draft,candidate:viewing.candidate,phase:viewing.phase}:draft||source
 const option=page.options.find(o=>o.id===page.viewedOptionId)
 const {launch,blocked,tab}=useSourceTab(page,option)
 const active=page.phase==='conflict'?'overview':pane
 const controls=()=>Array.from(root.current.querySelectorAll('button'))
 function show(key){
  if(active===key)return
  positions.current.set(active,{top:body.current.scrollTop,focus:controls().indexOf(document.activeElement)})
  setPane(key)
 }
 function act(action,optionId){
  const mode=action==='view'?(optionId==null?'small-edit':'new-design'):page.mode
  const next=selectDesignDecision(page,{action,mode,optionId,baseRevision:page.revision})
  if(action==='done'){closeOverlay();return}
  setViewing({action:'view',mode,optionId:next.viewedOptionId,baseRevision:page.revision,
   candidate:next.candidate,phase:next.phase})
  if(next.phase==='preview')show(mode==='small-edit'?'edit':'options')
  else show(next.phase)
 }
 function view(id){act('view',id)}
 function back(){
  if(['confirm','deferred'].includes(active))act('cancel')
  else if(parents[active])show(parents[active])
  else closeOverlay()
 }
 useLayoutEffect(()=>{
  const el=root.current
  el.showModal()
  return ()=>el.close()
 },[])
 useLayoutEffect(()=>{
  const position=positions.current.get(active)
  body.current.scrollTop=position?.top||0
  const button=controls()[position?.focus]
  const target=button&&!button.disabled?button:root.current.querySelector('h2')
  target.focus({preventScroll:true})
 },[active])
 function shortcut(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing||e.repeat||e.defaultPrevented||
   e.target.closest('input,textarea,select,[contenteditable]'))return
  const key=e.key.toUpperCase()
  if(key==='L'){e.preventDefault();toggleTheme();return}
  const el=Array.from(root.current.querySelectorAll('[aria-keyshortcuts]')).find(b=>b.getAttribute('aria-keyshortcuts')===key)
  if(!el||el.disabled)return
  e.preventDefault()
  el.focus()
  el.click()
 }
 function backdrop(e){
  if(e.target!==root.current)return
  const r=e.target.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeOverlay()
 }
 const context=page.context
 return <dialog ref={root} className="gddc" aria-labelledby="gddc-title"
  data-panel={active} data-change={page.work?.id} data-screen={context?.screenId} data-variant={context?.viewId}
  data-viewing={page.viewedOptionId} data-choice={page.visual.optionId} data-status={page.visual.state}
  data-candidate={page.candidate?.proposedRevision} data-phase={page.phase} data-revision={page.revision}
  onCancel={e=>{e.preventDefault();if(active==='options'||active==='edit')closeOverlay();else back()}}
  onClick={backdrop} onKeyDown={shortcut}>
 <Heading page={page} pane={active}/>
 <div className="gddc-body" ref={body} tabIndex={0} aria-busy={page.state==='pending'}>
 {data.snapshot.offline&&<p className="gddc-notice" role="status">Offline · Local snapshot {page.revision}</p>}
 {changed&&<p className="gddc-notice" role="status">The source changed. Review this revision again.</p>}
 {blocked&&<p role="alert">Preview blocked. Allow pop-ups to open the local simulation.</p>}
 {page.reason&&<p className="gddc-notice" role="status">{page.reason}</p>}
 {context&&<>{active==='overview'?<Overview page={page}/>:
  active==='options'?<Alternatives page={page} option={option} view={view}/>:
  ['compare','edit'].includes(active)?<Compare page={page} option={option}/>:
  page.candidate?<Review page={page}/>:active==='evidence'?<Evidence page={page} show={show}/>:<Help pane={active} show={show}/>}</>}
 </div>
 <div className="gddc-footer"><Controls page={page} option={option} pane={active}
  back={back} show={show} act={act} view={view} launch={launch}/></div>
 {tab}
 </dialog>
}

export default function DesignDecision(){
 const {pageData:page}=useDevelopment()
 const initial=useRef(page.contextKey)
 return <DecisionDialog key={JSON.stringify([page.contextKey,page.canPreview])}
  source={page} changed={initial.current!==page.contextKey}/>
}
