import React,{useEffect,useMemo,useSyncExternalStore} from 'react'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {Button} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {selectDesign} from './development-data.mjs'
import {DesignPanel,Pairs,Picture,designImage,pairName,readable,ordinal,selectionOf} from './development-design-panels.jsx'
import './development-design.css'

const phone=matchMedia('(max-width:729px)'),desktop=matchMedia('(min-width:1100px)')
function listen(fn){
 const sizes=[phone,desktop]
 sizes.forEach(size=>size.addEventListener('change',fn))
 return ()=>sizes.forEach(size=>size.removeEventListener('change',fn))
}
const currentSize=()=>phone.matches?'phone':desktop.matches?'desktop':'tablet'

function Header({page,size,show}){
 const {demo,light,toggleTheme,openStageViews,openStageWorkspace,openSettings}=useDevelopment()
 const {change}=useSimulation()
 const small=size==='phone',wide=size==='desktop'
 const id=page.work?.id,title=page.work?.title||page.title||'Development'
 const mode=demo?'Simulation':'Read only'
 const crumb=wide?['Development',title,id]:[id,small?mode:title]
 const device=wide?'Tablet':small?'Desktop':'Mobile'
 function views(){
  if(!demo)return openStageViews()
  change({viewport:device})
  openSettings('Developer Tools')
 }
 const guide=<Button kind="gdd-guide" aria-keyshortcuts="G" data-return="design-guide" aria-haspopup="dialog" onClick={()=>show('guide')}>Guide</Button>
 const count=page.counts.variants
 return <>
 <div className="gdd-top">
 <button className="gdd-crumb" data-return="design-flow" aria-haspopup="dialog" onClick={()=>show('flow')}>
 {crumb.filter(Boolean).join(wide?'　 /　 ':small?' / ':'　/　')}</button>
 {wide&&<Button kind="gdd-workspace" data-return="design-workspace" onClick={()=>openStageWorkspace(page.actions.workspace)}
  aria-label={demo?'Workspace preview':'Open Workspace in a new tab'}>Workspace ↗</Button>}
 {!small&&<Button kind="gdd-handoff" data-return="design-handoff" aria-haspopup="dialog" onClick={()=>show('handoff')}>Handoff</Button>}
 <Button kind="gdd-theme" data-return="design-theme" aria-keyshortcuts="L" onClick={toggleTheme}>{light?'Dark':'Light'}</Button>
 <Button kind="gdd-views" data-return="design-views" aria-keyshortcuts="V" aria-haspopup="dialog"
  title={demo?'Preview '+device+' in Developer Tools':'Stage views'} onClick={views}>
 {demo?(device==='Mobile'?'Phone':device)+' ›':'Views'}</Button>
 {!small&&guide}
 </div>
 <div className="gdd-title"><h1>Design scope</h1>
 {small?guide:<><span className="gdd-mode">{mode}</span>
 <Button kind="gdd-notes" data-return="design-notes" aria-haspopup="dialog" onClick={()=>show('notes')}>Notes</Button>
 <Button kind="gdd-sources" data-return="design-sources" aria-haspopup="dialog" onClick={()=>show('sources')}>Source states</Button></>}
 </div>
 <p className="gdd-summary">{small?[title,page.example&&!page.scopeChange?'Suggested':null,
  count!=null?count+(count===1?' pair':' pairs'):null].filter(Boolean).join('  ·  '):
  page.example?'“'+page.summary+'”':page.summary||title}</p>
 </>
}

function Preview({page,small,show}){
 const {demo,follow,openStageWorkspace}=useDevelopment()
 const {variant:v,screen,reference:r,references,reason}=page.selection
 const {actions}=page
 if(!v||!screen)return <Unavailable page={page} choose={()=>show('choose')}/>
 const src=designImage(page,demo)
 const capture=references.find(row=>row.kind==='capture')
 const archiveOnly=page.example&&r?.kind==='archive'&&!capture
 const status=archiveOnly?'Reference only  ·  No verified capture':capture?[capture.label,readable(capture.validity)].join('  ·  '):
  reason||v.status||screen.status||'No capture recorded'
 const pending=/^awaiting selection$/i.test(v.status||screen.status||'')
 const decision=pending?'Decision'+(small?' · ':' · ')+'Pending ›':'Decision ›'
 function source(kind){
  if(demo||!actions[kind])show(kind)
  else openStageWorkspace(actions[kind])
 }
 const caption=[r?.label||'No reference',r?.sourceId,small&&(capture?readable(capture.validity):status)]
 return <div className="gdd-detail" data-screen={screen.id} data-variant={v.viewId} data-key={v.key}
  data-device={v.device} data-state={v.state} data-source={r?.sourceId} data-status={v.status||screen.status}>
 <div className="gdd-caption"><h2>{screen.name||screen.id}</h2>
 <Button kind="gdd-decision" aria-keyshortcuts="D" data-return="design-decision" disabled={!actions.decision}
  title={v.status||screen.status||'Review decision'} onClick={()=>follow(actions.decision)}>{decision}</Button></div>
 <p className="gdd-route">{pairName(v,'  /  ')}{screen.route&&'  ·  '}{screen.route}</p>
 <button className="gdd-image" data-return="design-archive" aria-label={[r?.label||'Source states',screen.name,v.device,v.state].join(' · ')}
  onClick={()=>source(src?'preview':'sources')}>
 <Picture key={v.key} src={src} description={[screen.name,v.device,v.state].filter(Boolean).join(' · ')} reason={reason}/>
 </button>
 <p className="gdd-credit">{caption.filter(Boolean).join('  ·  ')}</p>
 <p className="gdd-note">{v.summary||screen.reason||reason||'No design notes recorded.'}</p>
 {!small&&<p className="gdd-status">{status}</p>}
 <div className="gdd-open">
 <Button data-return="design-layers" aria-haspopup="dialog" onClick={()=>show('layers')}>{small?'Layers':'Layers & components'}</Button>
 {['source','catalog','preview'].map((kind,i)=>{
  const title=['Source file','Catalog','Preview'][i]
  const external=!demo&&!!actions[kind]
  return <Button key={kind} kind={i===2?'primary':''} data-return={'design-'+kind}
   aria-label={external?title+' in a new tab':title} aria-haspopup={external?undefined:'dialog'}
   onClick={()=>source(kind)}>{title}{(demo||external)&&' ↗'}</Button>
 })}
 </div>
 </div>
}

function Unavailable({page,choose}){
 const {url,follow}=useDevelopment()
 const skip=page.applicability.applies===false
 const pending=page.state==='pending'
 return <div className="gdd-unavailable" data-applicable={page.applicability.applies} aria-busy={pending}>
 <h2>{skip?'Design does not apply':pending?'Loading screen details':'No matching view'}</h2>
 <p role="status">{page.selection.reason||page.applicability.reason||page.reason||'No screen and state pair is available for this scope.'}</p>
 <div className="gw-bar">
 {skip&&page.actions.planning&&<Button kind="primary" data-return="design-planning" onClick={()=>follow(page.actions.planning)}>Continue to Planning</Button>}
 {choose&&<Button onClick={choose}>Choose a view</Button>}
 <Button href={url('all-developments')}>All Developments</Button></div>
 </div>
}

function useShortcuts(page,pick){
 useEffect(()=>{
  function press(e){
   if(e.defaultPrevented||e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
    e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('#gw dialog[open]'))return
   const key=e.key.toLowerCase()
   const name=({s:'choose',d:'decision',g:'guide',v:'views',l:'theme'})[key]
   const variant=/^[1-9]$/.test(key)&&page.variants[Number(key)-1]
   if(!name&&!variant)return
   const selector=name?'[data-return="design-'+name+'"]':'[data-pair-number="'+key+'"]'
   const button=document.querySelector('.gddesign '+selector)
   if(button&&!button.disabled){e.preventDefault();button.focus();button.click()}
   else if(!button&&variant&&!variant.ambiguous){e.preventDefault();pick(variant)}
  }
  window.addEventListener('keydown',press)
  return ()=>window.removeEventListener('keydown',press)
 },[page,pick])
}

export default function Design(){
 const {pageData,open,follow,route}=useDevelopment()
 const [options,setOptions]=usePageState('design',route.designSelection||{})
 const page=useMemo(()=>selectDesign(pageData,options),[pageData,options])
 const {counts,selection,variants,actions}=page
 const size=useSyncExternalStore(listen,currentSize)
 const small=size==='phone'
 const index=variants.findIndex(v=>v.key===selection.key)
 const exclude=selection.excludeLibrary
 function pick(v){setOptions(selectionOf(page,v))}
 function show(kind){open(DesignPanel.titles[kind],<DesignPanel key={kind} kind={kind} options={options} change={setOptions}/>)}
 useShortcuts(page,pick)
 const adjust=page.canCorrect&&<Button kind="gdd-adjust" data-return="design-adjust" aria-haspopup="dialog"
  onClick={()=>show('adjust')}>{exclude?'Restore library':'Exclude library'}</Button>
 const chooser=<Button kind={'gdd-choose'+(small?' selected':'')} aria-keyshortcuts="S" data-return="design-choose" aria-haspopup="dialog"
  onClick={()=>show('choose')}>Choose screen{small&&<>{index>=0&&<span>/　{ordinal(index+1)} of {ordinal(variants.length)}</span>}<span aria-hidden="true">⌄</span></>}</Button>
 const active=page.applicability.applies!==false&&!!page.screens.length
 return <div className="gddesign" data-state={page.state} data-revision={page.revision} data-exclude={exclude}>
 <Header page={page} size={size} show={show}/>
 {!active?<Unavailable page={page}/>:<>
 {small&&chooser}
 <div className="gdd-grid">
 {!small&&<div className="gdd-rail"><h2>{exclude?'Adjusted scope':page.example?'Suggested scope':'Screen scope'}</h2>
 <p className="gdd-count">{counts.screens??'—'} {counts.screens===1?'screen':'screens'}　/　{counts.variants??'—'} {counts.variants===1?'pair':'pairs'}</p>
 <Pairs page={page} pick={pick}/>
 <div className="gdd-rail-controls">{adjust}{chooser}</div></div>}
 <Preview page={page} small={small} show={show}/>
 </div>
 </>}
 <div className="gdd-bottom">
 {small&&adjust}
 {small&&<Button kind="gdd-links" data-return="design-links" aria-haspopup="dialog" onClick={()=>show('links')}>Stage links</Button>}
 {page.example&&<Button kind="gdd-api" data-return="design-api" aria-haspopup="dialog" onClick={()=>show('api')}>API only</Button>}
 {!small?<>{actions.roadmap&&<Button kind="gdd-roadmap" data-return="design-roadmap" onClick={()=>follow(actions.roadmap)}>Roadmap</Button>}
 {size==='desktop'&&<small>Close the Workspace tab to return to this selection.</small>}
 <Button kind="gdd-links" data-return="design-links" aria-haspopup="dialog" onClick={()=>show('links')}>Stage links</Button></>:
 <><Button kind="gdd-notes" data-return="design-notes" aria-haspopup="dialog" onClick={()=>show('notes')}>Notes</Button>
 <Button kind="gdd-handoff" data-return="design-handoff" aria-haspopup="dialog" onClick={()=>show('handoff')}>Handoff</Button></>}
 </div></div>
}
