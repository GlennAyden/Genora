import {useLayoutEffect} from 'react'

// Specialized views also restore nested panels, selections and paged lists.
// Capture a stable control identity only when leaving through the shell.
// No field values or user-entered text are stored in session history.
const lastControl=new WeakMap()
export function leaveWorkspace(){
 const root=document.getElementById('studio-content')
 const el=lastControl.get(root)
 const focus=el&&root.contains(el)?{
  id:el.id,controls:el.getAttribute('aria-controls'),label:el.getAttribute('aria-label'),
  href:el.getAttribute('href'),tag:el.tagName
 }:null
 history.replaceState({...history.state,studioScroll:window.scrollY,studioOrigin:null,studioFocus:focus},'')
}
export function focusContent(root){
 const target=root.querySelector('h1')||root
 if(!target.hasAttribute('tabindex'))target.tabIndex=-1
 target.focus({preventScroll:true})
}
function restoreShell(root,key){
 const matches=key&&[...root.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')]
  .filter(el=>el.tagName===key.tag&&el.getClientRects().length&&!el.disabled&&(
   key.id?el.id===key.id:key.controls?el.getAttribute('aria-controls')===key.controls:
   key.href?el.getAttribute('href')===key.href:key.label&&el.getAttribute('aria-label')===key.label))
 if(matches?.length===1)matches[0].focus({preventScroll:true})
 else if(!root.contains(document.activeElement))focusContent(root)
}
const managed=new Set(['Experience','Peta layar','Katalog','Aset','Prototipe','Desain','Sitemap','User flow','Wireflow','Product','Ringkasan','Kesehatan','Features','Perubahan','Dokumen'])
export function useWorkspaceHistory(mode,ref,pending=false){
 useLayoutEffect(()=>{
  if(pending)return
  const root=ref.current
  const {studioScroll,studioOrigin,studioFocus,studioEntry}=history.state||{}
  const remember=e=>lastControl.set(root,e.target)
  root.addEventListener('focusin',remember)
  const operations=mode==='Operations'
  const panelKey=n=>n.dataset.record||'guide:'+n.dataset.guide
  const panels=()=>Array.from(root.querySelectorAll('details[data-record],details[data-guide]'))
  const links=(scope,href)=>Array.from(scope.querySelectorAll('a[href]')).filter(a=>a.getAttribute('href')===href)
  function save(e){
   const link=e.target.closest('a[href]')
   if(!link||link.matches('.eng-row')||link.target||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||link.origin!==location.origin||link.getAttribute('href').startsWith('#'))return
   const href=link.getAttribute('href')
   const record=operations&&link.closest('[data-record]')
   const i=links(record||root,href).indexOf(link)
   const context=operations?{record:record?.dataset.record,panels:panels().filter(n=>n.open).map(panelKey)}:{}
   history.replaceState({...history.state,studioOrigin:{mode,href,i,y:scrollY,...context}},'')
  }
  if(!managed.has(mode))root.addEventListener('click',save,true)
  let observer,frame
  function restore(){
   const scope=operations&&studioOrigin.record?panels().find(n=>n.dataset.record===studioOrigin.record):root
   const link=scope&&links(scope,studioOrigin.href)[studioOrigin.i]
   if(!link)return false
   for(let n=link.closest('details');n;n=n.parentElement?.closest('details'))n.open=true
   link.focus({preventScroll:true})
   function position(){
    window.scrollTo(0,studioOrigin.y)
    if(operations||link.hasAttribute("data-entity-id")||link.closest(".passport")){
     const rect=link.getBoundingClientRect()
     if(rect.top<(operations?76:140)||rect.bottom>innerHeight)link.scrollIntoView({block:'center'})
    }
   }
   position()
   if(operations){
    frame=requestAnimationFrame(position)
    return !root.querySelector('details[data-guide][open][data-loading="true"]')
   }
   return true
  }
  if(studioOrigin?.mode===mode&&!managed.has(mode)){
   if(operations&&studioOrigin.panels)for(const n of panels())n.open=studioOrigin.panels.includes(panelKey(n))
   if(!restore()){
    observer=new MutationObserver(()=>{if(restore())observer.disconnect()})
    observer.observe(root,{childList:true,subtree:true,...(operations?{attributeFilter:['data-loading']}:{})})
   }
  }else if(Number.isFinite(studioScroll)||studioEntry){
   frame=requestAnimationFrame(()=>{
    if(Number.isFinite(studioScroll))window.scrollTo(0,studioScroll)
    restoreShell(root,studioFocus)
   })
  }
  return ()=>{root.removeEventListener('focusin',remember);lastControl.delete(root);cancelAnimationFrame(frame);observer?.disconnect();root.removeEventListener('click',save,true)}
 },[mode,ref,pending])
}