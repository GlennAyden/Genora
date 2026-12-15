import {experienceOrigin as clean} from './experience-route.mjs'
import {stashJourney,readJourney} from './prototype-return.mjs'
import React,{useLayoutEffect,useRef} from 'react'
import {routeName} from './ui-labels.mjs'
import {canvasModes,navLabel} from './navigation.mjs'

const origins=['Experience','Peta layar','Katalog','Aset','Prototipe','Desain',...canvasModes]
const routeNames=new Map(origins.map(x=>[routeName(x),navLabel(x)]))
routeNames.set(routeName('Paspor'),navLabel('Paspor'))
export function experienceReturn(params){
 const prev=clean(new URLSearchParams(params.get('xp_from')||''))
 const label=routeNames.get(prev.get('view'))
 if(!label)return null
 return {href:'?'+prev,label:'← Back to '+label}
}
// Consume a return key before React reads the initial route and history entry.
// A copied link or blocked storage still opens the correct screen.
export function resumePrototype(m){
 const url=new URL(location.href)
 if(!url.searchParams.has('xp_resume'))return
 let saved
 try{saved=readJourney(sessionStorage,m,url.searchParams)}catch{}
 url.searchParams.delete('xp_resume')
 if(saved?.parent)url.searchParams.set('xp_from',saved.parent)
 history.replaceState({...history.state,prototypeSteps:saved?.steps||[]},'',url)
}
export function useExperienceNavigation(mode,m,pending=false){
 const workspace=useRef(null)
 useLayoutEffect(()=>{
  if(pending)return
  const passport=mode==='Paspor'&&!!new URLSearchParams(location.search).get('feature')
  if(!passport&&!origins.includes(mode))return
  const root=workspace.current
  const links=()=>[...root.querySelectorAll('a[href]:not(.xp-return a)')]
  // The lazy graph can add links ahead of the inspector after initial render.
  // Keep legacy numeric return positions and scope new inspector links locally.
  const canvasPanel='.xp-canvas #xp-inspector'
  const panelLinks=panel=>[...panel.querySelectorAll('a[href]')]
  const scrollPanel='#xp-detail,'+canvasPanel
  const params=new URLSearchParams(location.search)
  const point=history.state?.xpSpot||{focus:params.get('xp_focus'),y:params.get('xp_y'),panel:params.get('xp_scroll')}
  if(point.focus!=null&&!(passport&&location.hash&&!history.state?.xpSpot)){
   const inspector=root.querySelector(canvasPanel)
   const local=/^inspector-(\d+)$/.exec(point.focus)
   const link=local&&inspector?panelLinks(inspector)[Number(local[1])]:links()[Number(point.focus)]
   if(link){
    for(let n=link.closest('details');n;n=n.parentElement?.closest('details'))n.open=true
    const target=link.closest('#xp-inspector-content[hidden]')?inspector.querySelector('.xp-fold'):link
    target.focus({preventScroll:true})
    window.scrollTo(0,Number(point.y)||0)
    if(point.panel)link.closest(scrollPanel)?.scrollTo(0,Number(point.panel)||0)
    if(inspector?.contains(target))target.scrollIntoView({block:'nearest',inline:'nearest'})
   }
  }
  function remember(event){
   const a=event.target.closest('a[href]')
   if(!a||a.target||a.closest('.xp-return')||event.defaultPrevented||a.getAttribute('href').startsWith('#'))return
   const url=new URL(a.href)
   if(url.origin!==location.origin||url.pathname!==location.pathname||a.closest('.tool-focus,.xp-notice'))return
   if(passport&&url.searchParams.get('view')!=='Assets')return
   const state=clean(new URLSearchParams(location.search))
   const inspector=a.closest(canvasPanel)
   const focus=inspector?'inspector-'+panelLinks(inspector).indexOf(a):links().indexOf(a)
   const spot={focus,y:Math.round(window.scrollY)}
   spot.panel=Math.round(a.closest(scrollPanel)?.scrollTop||0)
   if(spot.panel)state.set('xp_scroll',String(spot.panel))
   else state.delete('xp_scroll')
   state.set('xp_focus',String(spot.focus));state.set('xp_y',String(spot.y))
   history.replaceState({...history.state,xpSpot:spot},'',location.href)
   if(mode==='Prototipe'){
    const parent=clean(new URLSearchParams(new URLSearchParams(location.search).get('xp_from')||''))
    try{stashJourney(sessionStorage,crypto.getRandomValues(new Uint32Array(4)).join('-'),m,state,history.state?.prototypeSteps,parent.toString())}catch{}
   }
   url.searchParams.set('xp_from',state.toString())
   a.href=url.href
  }
  root.addEventListener('click',remember,true)
  return ()=>root.removeEventListener('click',remember,true)
 },[mode,m,pending])
 const params=new URLSearchParams(location.search)
 const origin=mode==='Relasi'&&params.get('id')?null:experienceReturn(params)
 return {workspace,back:origin&&<div className="xp-return"><a href={origin.href}>{origin.label}</a></div>}
}
