import React,{useEffect,useMemo,useSyncExternalStore} from 'react'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {Button,Empty} from './workspace-ui.jsx'
import {selectImpactAnalysis} from './development-data.mjs'
import {ImpactGraph,ImpactList,displayGraph} from './development-impact-analysis-graph.jsx'
import {Guide,Inspector,Notes,Relationship,Scenario} from './development-impact-analysis-panels.jsx'
import './development-impact-analysis.css'

const narrow=matchMedia('(max-width:1099px)')
const observe=listener=>{
 narrow.addEventListener('change',listener)
 return ()=>narrow.removeEventListener('change',listener)
}
const trail=items=>items.filter(Boolean).join('　/　')

function Heading({page,compact,risk,tools}){
 const {data,demo,light,toggleTheme,follow,openStageContext,openStageViews,openStageWorkspace}=useDevelopment()
 const {work,active,draft,actions}=page
 const id=work?.id||draft?.draftId
 const title=work?.title||page.title||'Development'
 const progress=active?.progress||work?.progress
 const known=progress?.done!=null&&progress.total!=null&&!progress.unknown
 const task=active?.taskId&&data.roadmap.tasks.find(t=>t.id===active.taskId)
 const mode=demo?'Simulation':'Read only'
 const risks=<Button kind="selected gdi-risk" data-return="impact-risk" disabled={!page.selection.risk}
  aria-haspopup="dialog" aria-keyshortcuts="R" onClick={risk}>Risks<span className="gdi-not-phone" aria-hidden="true">·  R</span></Button>
 return <>
 <div className="gdi-top">
 <button className="gdi-context" data-return="impact-context" onClick={()=>openStageContext()} aria-label="Open stage context" aria-haspopup="dialog">
 {compact?<>{id&&<>{id}<span>/</span></>}<span className="gdi-not-phone">{title}</span><span className="gdi-not-phone">/</span>{mode}</>:
 <><span>Development</span><span>/</span>{title}{id&&<span className="gdi-id">{id}</span>}</>}
 </button>
 {!compact&&<>
 <Button data-return="impact-history" disabled={!actions.history} onClick={()=>follow(actions.history)}>History</Button>
 <Button onClick={()=>openStageWorkspace()} data-return="impact-workspace" aria-label={demo?'Workspace preview':'Workspace Architecture in a new tab'}>Workspace ↗</Button>
 </>}
 <Button onClick={()=>toggleTheme()}>{light?'Dark':'Light'}</Button>
 <Button onClick={()=>openStageViews()} aria-haspopup="dialog" data-return="impact-views">Views</Button>
 </div>
 <div className="gdi-heading">
 <div className="gdi-title"><h1>Impact analysis</h1>{!compact&&<span>{mode}</span>}</div>
 <div className="gdi-actions">{risks}{!compact&&tools}</div>
 {compact?<><p className="gdi-not-phone">{trail([active?.stage,task?.title||active?.taskId,known&&progress.done+' of '+progress.total+' tasks'])||title}</p>
 <p className="gdi-phone">{[title,known&&progress.done+'/'+progress.total+' tasks'].filter(Boolean).join('  ·  ')}</p></>:
 <p>{page.summary||page.reason||title}</p>}
 </div>
 </>
}

function Filters({page,compact,onChange,modeButton}){
 const {selection,targets}=page
 return <div className="gdi-controls">
 {!compact&&<h2>Dependency {selection.viewMode==='map'?'map':'list'}</h2>}
 <div className="gdi-filters" role="group" aria-label="Filter objects">
 {selection.filters.map(id=><Button key={id} data-impact-filter={id} aria-pressed={id===selection.filter}
  kind={id===selection.filter?'selected':''} onClick={()=>onChange(id)}>
 {id==='all'?'All':id==='review'?compact?'Review':'Needs review':targets.find(t=>t.platformId===id)?.name||id}
 </Button>)}
 {!compact&&modeButton}</div>
 </div>
}

function Evidence({page,graph,inspect,notes}){
 const {data,demo}=useDevelopment()
 const review=graph.nodes.find(n=>n.kind==='test'&&n.needsReview)
 const example=graph.example&&review
 const role=data.requirements.roles.map(r=>r.name||r.id).join(', ')
 const meta=[page.revision&&(demo?'Demo revision ':'Revision ')+page.revision,role].filter(Boolean).join('  ·  ')
 const targets=page.targets.map(t=>t.name).join(' + ')
 return <div className="gdi-evidence">
 <div><h2>{example?'Mobile sync still needs evidence':review?review.label+' · '+review.status:'Impact notes'}</h2>
 <p>{example?review.id+' needs a second-device check. No live test or code scan was run.':
  page.notes[0]||page.issues[0]?.reason||'Select an object to inspect its sources and relationships.'}</p>
 <small>{trail([meta,targets])}</small></div>
 {notes}
 {review&&<Button kind="selected" data-return="impact-review" aria-haspopup="dialog" onClick={()=>inspect(review)}>Review {review.id}</Button>}
 </div>
}

function Limitations({page,reset}){
 const messages=page.issues.filter(i=>i.code!=='unconfirmed'||!page.nodes.length)
 return <>
 {messages.map((i,k)=><p className="gdi-message" role="status" key={k}>{i.reason}</p>)}
 {page.selection.reason&&<div className="gdi-message gw-bar" role="status">{page.selection.reason}
 <Button onClick={reset}>Reset filters</Button></div>}
 </>
}

export default function ImpactAnalysis(){
 const {data,open,follow,url,demo}=useDevelopment()
 const compact=useSyncExternalStore(observe,()=>narrow.matches)
 const [options,setOptions]=usePageState('impact',{})
 const page=useMemo(()=>selectImpactAnalysis(data.impactAnalysis,options),[data,options])
 const graph=useMemo(()=>displayGraph(page,demo),[page,demo])
 const {selection}=page
 const list=selection.viewMode==='list'
 function change(patch){
  setOptions({filter:selection.filter,focus:selection.focus,viewMode:selection.viewMode,...patch})
 }
 function inspect(node){
  change({focus:node.ref})
  open(node.label,<Inspector reference={node.ref} />)
 }
 function relationship(edge){
  open('Relationship',<Relationship edgeId={edge.id}/>)
 }
 function risk(){
  if(selection.risk)follow(selection.risk)
 }
 function simulate(){
  if(page.canSimulate)open('Simulate impact',<Scenario revision={page.revision}/>)
 }
 useEffect(()=>{
  function shortcut(event){
   if(event.defaultPrevented||event.repeat||event.isComposing||event.altKey||event.metaKey||event.ctrlKey||
    event.target.closest('input,textarea,select,[contenteditable=true]')||document.querySelector('#gw dialog[open]'))return
   const key=event.key.toLowerCase()
   const selector=key==='r'?'[data-return="impact-risk"]':key==='s'?'[data-return="impact-simulate"]':
    /^[1-8]$/.test(key)?'[data-impact-number="'+key+'"]':null
   const control=selector&&document.querySelector('.gdi '+selector)
   if(!control||control.disabled)return
   event.preventDefault()
   control.focus({preventScroll:true})
   control.click()
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[])
 const guide=<Button data-return="map-guide" aria-haspopup="dialog" onClick={()=>open('Map guide',<Guide/>)}>Map guide</Button>
 const notes=<Button data-return="impact-notes" aria-haspopup="dialog" onClick={()=>open('Decision & evidence',<Notes/>)}>Notes</Button>
 const mode=<Button data-return="impact-mode" onClick={()=>change({viewMode:list?'map':'list'})}>{list?compact?'Summary':'Map':'List'}</Button>
 const simulation=<Button kind="primary" data-return="impact-simulate" aria-haspopup="dialog" aria-keyshortcuts="S"
  disabled={!page.canSimulate} onClick={simulate}>Simulate impact{compact&&<span className="gdi-not-phone" aria-hidden="true">→</span>}</Button>
 const visible=compact||list
 return <div className="gdi" data-state={page.state} data-impact-mode={visible?'list':'map'}>
 <Heading page={page} compact={compact} risk={risk} tools={<>{guide}{simulation}</>}/>
 <div className="gdi-content">
 <div className="gdi-frame">
 <Filters page={page} compact={compact} modeButton={mode} onChange={filter=>change({filter})}/>
 <Limitations page={page} reset={()=>change({filter:'all',focus:null})}/>
 {!page.nodes.length?<div className="gdi-empty">
 <Empty>{page.state==='pending'?'Waiting for source records…':page.reason||'No shared objects are available.'}</Empty>
 <Button href={url('all-developments')}>All Developments</Button>
 </div>:!!graph.nodes.length&&(visible?<ImpactList graph={graph} inspect={inspect} compact={compact} expand={compact&&list}/>:
 <ImpactGraph graph={graph} inspect={inspect} relationship={relationship}/>)}
 </div>
 {compact?<div className="gdi-footer">{guide}<span className="gdi-not-phone">{notes}</span>
 <span className="gdi-not-phone">{mode}</span>{simulation}</div>:
 !!page.nodes.length&&<Evidence page={page} graph={graph} inspect={inspect} notes={notes}/>}
 </div></div>
}
