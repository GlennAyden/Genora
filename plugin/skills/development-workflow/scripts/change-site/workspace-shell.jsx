import React,{useState,useMemo,useEffect} from 'react'
import {model,useDetails} from './studio-model.jsx'
import {workspaceData} from './workspace-data.mjs'
import {sidebarLink,link,readRoute,pages} from './workspace-route.mjs'
import {Context,Icon,Dialog} from './workspace-ui.jsx'
import {Finder} from './workspace-finder.jsx'
import {usePreferences} from './workspace-preferences.jsx'
import {SimulationProvider} from './workspace-simulation-tools.jsx'
import Overview from './workspace-overview.jsx'
import Product from './workspace-product.jsx'
import Features from './workspace-features.jsx'
import Design from './workspace-design.jsx'
import Architecture from './workspace-architecture.jsx'
import Quality from './workspace-quality.jsx'
import Releases from './workspace-releases.jsx'
import Operations from './workspace-operations.jsx'
import Knowledge from './workspace-knowledge.jsx'
import Settings,{SettingsPanel} from './workspace-settings.jsx'
import type from './workspace-type.json'
import pkg from './package.json'

const views={Overview,Product,Features,Design,Architecture,Quality,Releases,Operations,Knowledge,Settings}
const nav=pages.filter(name=>name!=='Settings')
const compact=matchMedia('(max-width: 850px)')
if(window.FontFace){
 const face=new FontFace('StudioInter',Uint8Array.from(atob(type.woff2),c=>c.charCodeAt(0)),{weight:'100 900'})
 face.load().then(f=>document.fonts.add(f)).catch(()=>{})
}
function Navigation({page,close,showMap}){
 return <div className="gw-nav"><b>WORKSPACE</b>{nav.map(name=>{
  const active=page===name
  return <a key={name} href={sidebarLink(page,name)} title={name} aria-label={name} aria-current={active?'page':undefined} onClick={close}>
   <Icon name={name.toLowerCase()+(active?'Active':'')}/><span>{name}</span></a>
 })}<div className="gw-foot"><button onClick={()=>{close();showMap()}} aria-label="Function map" aria-haspopup="dialog"><Icon name="functionmap"/><span>Function map</span></button>
 <small><b>●</b> Local preview <span>{pkg.version}</span></small></div></div>
}
export default function Workspace(){
 const [route,setRoute]=useState(()=>readRoute(location.search))
 const [modal,setModal]=useState(null),[menu,setMenu]=useState(false)
 const [phone,setPhone]=useState(compact.matches)
 const {preferences,setPreferences,light,mini}=usePreferences(model.id||model.title||location.pathname)
 const loading=useDetails('Integrasi')
 const data=useMemo(()=>loading?null:workspaceData(model),[!!loading])
 const {page}=route,Page=views[page]
 function open(title,body){setModal(prev=>({title,body,parent:prev?.standalone?prev:prev?.parent}))}
 function close(){setModal(prev=>prev?.parent||null)}
 function showSettings(tab='General'){setMenu(false);setModal({title:'Settings',standalone:true,body:<SettingsPanel initial={tab}/>})}
 function returnToWorkspace(){
  if(page!=='Settings'){setModal(null);return}
  const prior=history.state?.workspaceReturn
  if(prior&&prior.startsWith('?workspace='))go(prior)
  else go(link('Overview'))
 }
 function search(map=false){
  setMenu(false)
  if(page==='Settings'&&map){showSettings('Function map');return}
  setModal({title:map?'Function map':'Search Studio',standalone:true,body:<Finder map={map}/>})
 }
 function toggle(){setPreferences({theme:light?'dark':'light'})}
 function sidebar(){
  if(phone)setMenu(!menu)
  else setPreferences({sidebar:mini?'expanded':'collapsed'})
 }
 function dismissMenu(){
  setMenu(false)
  document.querySelector('#gw [aria-controls=gw-side]')?.focus({preventScroll:true})
 }
 useEffect(()=>{
  const resize=()=>{setMenu(false);setPhone(compact.matches)}
  compact.addEventListener('change',resize)
  return ()=>compact.removeEventListener('change',resize)
 },[])
 useEffect(()=>{
  if(!menu)return
  const drawer=document.getElementById('gw-side')
  const current=drawer?.querySelector('[aria-current]')||drawer?.querySelector('a')
  current?.focus({preventScroll:true})
  current?.scrollIntoView({block:'nearest'})
 },[menu])
 useEffect(()=>{
  document.title=page+' · '+(model.title||'Genora')+' · Genora Studio'
 },[page])
 useEffect(()=>{
  function refresh(){
   setRoute(readRoute(location.search));setModal(null);setMenu(false)
   requestAnimationFrame(()=>{
    document.querySelector('.gw-body')?.focus({preventScroll:true})
    window.scrollTo(0,history.state?.workspaceY||0)
   })
  }
  function keys(e){
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault()
    const current=document.querySelector('#gw dialog[open]')
    if(current){current.querySelector('input[type=search]')?.focus();return}
    search()
   }
   if(e.key==='Escape'&&!document.querySelector('#gw dialog[open]')&&document.querySelector('#gw.menu')){
    dismissMenu()
   }
  }
  addEventListener('popstate',refresh);addEventListener('keydown',keys)
  return ()=>{removeEventListener('popstate',refresh);removeEventListener('keydown',keys)}
 },[])
 function go(href){
  const dest=new URL(href,location.href)
  if(dest.origin!==location.origin||dest.pathname!==location.pathname)return
  if(!dest.searchParams.has('workspace')){location.assign(dest.href);return}
  if(location.href!==dest.href){
   const state={workspace:true,workspaceY:0}
   if(readRoute(dest.search).page==='Settings'){
    state.workspaceReturn=page==='Settings'?history.state?.workspaceReturn:location.search
    state.returnY=page==='Settings'?history.state?.returnY:window.scrollY
   }else if(page==='Settings'&&history.state?.workspaceReturn===dest.search)state.workspaceY=history.state.returnY
   history.replaceState({...history.state,workspaceY:window.scrollY},'',location.href)
   history.pushState(state,'',dest.href)
  }
  dispatchEvent(new PopStateEvent('popstate',{state:history.state}))
 }
 function navigate(e){
  const a=e.target.closest('a[href^="?workspace="]')
  if(!a||e.defaultPrevented||e.button||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
  e.preventDefault()
  go(a.href)
 }
 if(loading)return <div id="gw" className={light?'light':''}><main className="gw-load">
 <div className="gw-panel"><strong>{page}</strong>{loading}</div></main></div>
 return <SimulationProvider><Context.Provider value={{data,model,...route,open,close,go,preferences,setPreferences,showSettings,returnToWorkspace}}>
 <div id="gw" className={[light?'light':'',mini?'mini':'',menu?'menu':''].join(' ')} onClick={navigate}>
 <div className="gw-top">
 <div className="gw-brand"><Icon name="imgImage" size={28}/><strong>Genora Studio</strong><button onClick={sidebar} aria-label="Toggle sidebar" aria-controls="gw-side" aria-expanded={phone?menu:!mini}><Icon name="i22"/></button></div>
 <div className="gw-modes"><a aria-label="Workspace" title="Workspace" href={link('Overview')}><Icon name="i21"/>Workspace</a><a aria-label="Development" title="Development" href="?development=overview"><Icon name="i20"/>Development</a></div>
 <button className="gw-search" aria-label="Search Studio" onClick={()=>search()}><Icon name="i19"/><span>Search Studio</span><kbd>Ctrl K</kbd></button>
 <button aria-label="Change theme" onClick={toggle}><Icon name="i18"/></button>
 <button aria-label="Settings" aria-haspopup="dialog" aria-expanded={modal?.standalone&&modal.title==='Settings'||false} aria-current={page==='Settings'?'page':undefined} onClick={()=>showSettings()}><Icon name="i16"/></button>
 </div>
 {menu&&<button className="gw-dim" onClick={dismissMenu} aria-label="Close navigation"/>}
 <div id="gw-side" role="navigation" aria-label="Workspace"><Navigation page={page} close={menu?dismissMenu:()=>setMenu(false)} showMap={()=>search(true)}/></div>
 <div role="main" tabIndex="-1" inert={menu?true:undefined} className={'gw-body gw-'+page.toLowerCase()}><Page key={page+':'+(route.item||'')}/></div>
 {modal&&<Dialog {...modal} close={close}/>}
 </div></Context.Provider></SimulationProvider>
}
