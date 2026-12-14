import {previewMode} from './export-model.mjs'
import {focusContent} from './workspace-history.jsx'
import {RouteNotice} from './studio-ui.jsx'
import {focusTestRecord,focusTestSection,restoreTestOrigin} from './record-links.mjs'
import {useDocumentIndex,IndexNotice} from './document-index.jsx'
import {searchDocuments} from './document-search.mjs'
import React,{useEffect,useLayoutEffect,useRef,useState,useMemo} from 'react'
import {version} from './package.json'
import {project,tools,children,hrefFor,navState,navLabel,searchIndex,directResult,canvasModes} from './navigation.mjs'
import {usageReturn,exploreURL,readExplore} from './explore-model.mjs'
import {technicalFocus} from './technical-model.mjs'
import {simFocus} from './simulation-route.mjs'
import {memoryFocus} from './memory-model.mjs'
import {directory,selectedTool} from './directory.mjs'
import './navigation.css'

export function exploreBack(mode,params){
 if(mode==='Usage')return usageReturn(params)
 const focus=mode==='Memori'?memoryFocus(params):mode==='Simulasi'?simFocus(params):mode==='Teknis'?technicalFocus(params):params.get('rg_point')||params.get('point')
 return exploreURL(readExplore(params),focus)
}

function Search({m,close}){
 const [query,set]=useState(()=>history.state?.jumpQuery||'')
 const [items]=useState(()=>searchIndex(m))
 const [selected,move]=useState(()=>history.state?.jumpCursor||0)
 const index=useDocumentIndex(),library=index.catalog
 const input=useRef(null)
 const [limit,expand]=useState(40)
 const {results,exact}=useMemo(()=>{
  const words=query.toLowerCase().trim().split(/\s+/)
  const results=items.filter(x=>(!library||x.group!=='Documents')&&words.every(w=>x.keywords.includes(w)))
  if(library)for(const d of searchDocuments(library.items,{q:query})){
   results.push({lang:d.lang,name:[d.label||d.title,d.heading,d.change?.id].filter(Boolean).join(' · '),group:'Documents',href:d.url+(d.anchor?'#'+encodeURIComponent(d.anchor):'')})
  }
  const exact=directResult(m,query)
  if(exact&&!results.some(x=>x.name.toLowerCase()===query.trim().toLowerCase()&&x.group!=='Documents')){
   const duplicate=results.findIndex(x=>x.href===exact.href)
   if(duplicate!==-1)results.splice(duplicate,1)
   results.unshift(exact)
  }
  return {results,exact}
 },[m,items,library,query])
 const category=x=>x===exact?'Exact match':x.group==='Documents'?'Documents':x.recordId?'Project records':'Pages and tools'
 const cursor=selected<results.length?selected:0
 const shown=Math.max(limit,Math.ceil((cursor+1)/40)*40)
 useEffect(()=>{
  document.getElementById('jump-'+cursor)?.scrollIntoView({block:'nearest'})
 },[query,cursor,library])
 function remember(index,value=query){
  history.replaceState({...history.state,jumpQuery:value,jumpCursor:index},'')
 }
 function choose(index){
  remember(index)
  const href=results[index].href
  const url=new URL(href,location.href)
  // A same-document section jump does not unmount the search dialog.
  if(url.pathname===location.pathname&&url.search===location.search&&url.hash){
   close()
   if(url.hash===location.hash)window.dispatchEvent(new Event('hashchange'))
   else location.assign(href)
   return
  }
  location.assign(href)
 }
 function keyboard(e){
  if(!results.length)return
  if(e.key==='Enter'){e.preventDefault();choose(cursor)}
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   const next=(cursor+(e.key==='ArrowDown'?1:-1)+results.length)%results.length
   remember(next);move(next);if(next>=shown)expand(Math.ceil((next+1)/40)*40)
  }
 }
 return <>
  <div className="jump-head">
   <input autoFocus ref={input} role="combobox" aria-label="Search Studio" aria-autocomplete="list" aria-expanded="true" aria-controls="jump-options" aria-activedescendant={results.length?'jump-'+cursor:undefined} placeholder="Search pages, tools, IDs and documents…" value={query} onChange={e=>{remember(0,e.target.value);set(e.target.value);move(0);expand(40)}} onKeyDown={keyboard}/>
   <button onClick={close}>Close</button>
  </div>
  <IndexNotice state={index} onRetry={()=>input.current?.focus()}/>
  <div role="listbox" aria-label="Destinations" id="jump-options">
   {results.slice(0,shown).map(({name,href,group,recordId,lang},i)=><React.Fragment key={href}>
    {results.length>6&&(!i||category(results[i])!==category(results[i-1]))&&<div className="jump-group" role="presentation">{category(results[i])}</div>}
    <a tabIndex={-1} role="option" aria-setsize={results.length} aria-posinset={i+1} aria-selected={cursor===i} onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();choose(i)}}} href={href} id={'jump-'+i}><span lang={lang}>{recordId&&name!==recordId&&<small>{recordId} · </small>}{name}</span><small>{group}</small></a></React.Fragment>)}
  </div>
  {shown<results.length&&<button type="button" className="result-more" onClick={()=>{
   expand(shown+40);move(shown);remember(shown);input.current?.focus({preventScroll:true})
  }}>Show more · {shown} of {results.length}</button>}
  {!results.length&&!index.loading&&<p role="status">{index.unavailable?'No matches in available results.':'No matches. Try another name or ID.'}</p>}
 </>
}
import {useDetails} from './studio-model.jsx'
function Panel({m,kind,onClose}){
 const waiting=useDetails(kind==='search'?'search':'Overview')
 const ref=useRef(null)
 const close=()=>ref.current.close()
 useLayoutEffect(()=>{
  const dialog=ref.current
  dialog.showModal()
  dialog.querySelector('input')?.select()
  // Close the child before the delivery panel restores its opener.
  const onHistory=()=>dialog.close()
  window.addEventListener('popstate',onHistory,true)
  return ()=>window.removeEventListener('popstate',onHistory,true)
 },[])
 const [warning,warn]=useState('')
 const key=sidebarKey(m)
 return <dialog ref={ref} className="jump" aria-label={kind==='search'?'Quick jump':'Project settings'} onClose={onClose} onClick={e=>{if(e.target===ref.current)close()}}>
  <div>{kind==='search'?waiting||<Search m={m} close={close}/>:<>
   <div className="jump-head"><h2>Project settings</h2><button onClick={close}>Close</button></div>
   <p lang={m.contentLanguage}>{m.title}</p>
   <label>Desktop sidebar on startup <select aria-label="Desktop sidebar on startup" defaultValue={collapsed(m)?'collapsed':'auto'} onChange={e=>{
    try{localStorage.setItem(key,e.target.value);warn('Saved for this browser.')}catch{e.target.value=collapsed(m)?'collapsed':'auto';warn('Browser storage is unavailable. Setting not saved.')}
   }}><option value="auto">Expanded</option><option value="collapsed">Collapsed</option></select></label>
   <p role="status">{warning||'Applies only in this browser.'}</p>
  </>}</div>
 </dialog>
}
const sidebarKey=m=>'genora:sidebar:'+(m.review.id||m.title)
export function collapsed(m){
 try{return localStorage.getItem(sidebarKey(m))==='collapsed'}catch{return false}
}
export function Sidebar({mode,go,open,toggle,m}){
 const {domains}=m.review
 const {active,domain,parent,root,trail}=navState(m,mode)
 const topic=selectedTool(mode)
 const topicTitle=topic?.name
 const [expanded,expand]=useState(domain)
 const [panel,show]=useState('')
 const menu=useRef(null),trigger=useRef(null),selected=useRef(false)
 useLayoutEffect(()=>{
  if(open||!selected.current)return
  selected.current=false
  const frame=requestAnimationFrame(()=>focusContent(document.getElementById('studio-content')))
  return ()=>cancelAnimationFrame(frame)
 },[open])
 useLayoutEffect(()=>{
  if(!open)return
  const drawer=menu.current
  const content=document.getElementById('studio-content')
  const small=matchMedia('(max-width:900px)')
  function sync(){
   content.inert=small.matches
   document.body.classList.toggle('drawer-open',small.matches)
   if(small.matches)(drawer.querySelector('[aria-current]')||drawer.querySelector('a,button'))?.focus()
  }
  sync()
  small.addEventListener('change',sync)
  return ()=>{
   small.removeEventListener('change',sync)
   document.body.classList.remove('drawer-open')
   content.inert=false
   if(small.matches&&!selected.current)trigger.current?.focus({preventScroll:true})
  }
 },[open])

 useEffect(()=>expand(domain),[mode])
 useEffect(()=>{
  function jump(e){
   if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){
    e.preventDefault()
    if(!document.querySelector('dialog[open]:not(.tk-panel)'))show('search')
   }
  }
  window.addEventListener('keydown',jump)
  return ()=>window.removeEventListener('keydown',jump)
 },[])
 function destination(x,current=false,number){
  const target=x==='Kanvas'?'Wireflow':x
  const href=target==='Jelajah'?exploreBack(mode,new URLSearchParams(location.search)):target==='Overview'?location.pathname:hrefFor(target)
  return <a key={x} href={href} aria-current={current?'page':undefined} onClick={event=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
   event.preventDefault()
   selected.current=open&&innerWidth<=900
   if(number!==undefined)expand(number)
   go(target)
  }}>{number!==undefined&&<span aria-hidden="true">0{number+1}</span>}{navLabel(x)}</a>
 }
 const menuLink=x=>destination(x,active===x)
 return <>
  <a className="skip-workspace" href="#studio-content" onClick={e=>{
   e.preventDefault()
   if(innerWidth<=900)toggle(false)
   requestAnimationFrame(()=>document.getElementById('studio-content')?.focus({preventScroll:true}))
  }}>Skip to content</a>
  <header className="bar studio-top">
   <button ref={trigger} aria-label="Navigation menu" aria-expanded={open} aria-controls="menu" onClick={()=>toggle(!open)}>☰</button>
   <b aria-label="Genora Studio">Genora <span>Studio</span></b>
   <div role="navigation" aria-label="Breadcrumb" className="crumbs">
    <strong lang={m.contentLanguage} title={m.title}>{m.title}</strong>
    {trail.map((x,i,all)=><React.Fragment key={x}><span aria-hidden="true">/</span>
     {i===all.length-1?<span>{topicTitle||navLabel(x)}</span>:x==='Kanvas'&&mode==='Wireflow'?<span>Canvas</span>:destination(x)}
    </React.Fragment>)}
   </div>
   <button className="jump-trigger" aria-label="Search Studio" aria-keyshortcuts="Control+k Meta+k" onClick={()=>show('search')}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><span>Search</span><kbd>Ctrl K</kbd>
   </button>
   <gw-nav theme-only="yes"/>
  </header>
  {open&&<><button tabIndex={-1} aria-label="Close menu" className="shade" onClick={()=>toggle(false)}/><nav ref={menu} id="menu" aria-label="Project navigation">
   <small>PROJECT{m.sharing&&<span style={{letterSpacing:'normal'}}> · {previewMode(m.sharing)}</span>}</small>{project.map(menuLink)}
   <small>DOMAINS</small>
   {domains.map((name,i)=>{
    const links=children(m,i),visible=expanded===i
    return <div key={name}><div className="domain">
     {destination(name,root===name&&(parent<0||!visible),i)}
     {!!links.length&&<button aria-label={name+' menu'} aria-expanded={visible} onClick={()=>expand(visible?-1:i)}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.7" fill="none"/></svg></button>}
    </div>{visible&&!!links.length&&<div className="sub">{links.map(menuLink)}</div>}</div>
   })}
   <small>TOOLS</small>{tools.map(menuLink)}
   <div className="nav-bottom"><button onClick={()=>show('settings')}>Project settings</button><footer>Genora {version} · Local</footer></div>
  </nav></>}
  {panel&&<Panel kind={panel} m={m} onClose={()=>show('')}/>}
 </>
}
const canvasIcons={
 Sitemap:'M9 3h6v5H9zM12 8v4M5 16v-4h14v4M2 16h6v5H2zM16 16h6v5h-6z',
 'User flow':'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h14m-4-4 4 4-4 4',
 Wireflow:'M2 4h7v16H2zM15 4h7v16h-7zM2 8h7m6 0h7M9 13h6m-2-2 2 2-2 2'
}
export function CanvasTabs({mode,go}){
 return <div className="flow-tabs" role="group" aria-label="Canvas views">
  {canvasModes.map(x=><button key={x} type="button" aria-pressed={mode===x} onClick={()=>go(x)}>
   <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={canvasIcons[x]}/></svg>
   {navLabel(x)}
  </button>)}
 </div>
}
export function ToolFocus({mode}){
 const tool=selectedTool(mode)
 const marker=useRef(null)
 const [missing,report]=useState('')
 useEffect(()=>{
  if(mode==='Validasi'){
   function jump(){
    if(restoreTestOrigin()){report('');return}
    const hash=location.hash
    const record=/^#(case|run|finding|proof)-/.test(hash)
    const found=record?focusTestRecord(hash):focusTestSection(hash)
    report(found===false?hash.slice(1):'')
   }
   let frame
   const afterRender=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(jump)}
   if(history.state?.studioOrigin?.mode!==mode)afterRender()
   window.addEventListener('popstate',afterRender)
  window.addEventListener('hashchange',afterRender)
   return ()=>{cancelAnimationFrame(frame);window.removeEventListener('popstate',afterRender);window.removeEventListener('hashchange',afterRender)}
  }
 },[mode])
 useEffect(()=>{
  if((mode==='Validasi'&&location.hash)||!tool||(mode==='Kesehatan'&&(history.state?.healthReturn||new URLSearchParams(location.search).has('check'))))return
  // The registry owns its return target. Keep the workspace title in view on first entry.
  if(['Relasi','Kesehatan','Validasi','Memori','Simulasi','Teknis'].includes(mode)||tool.view==='Paspor'||tool.view==='Aset')return
  if(history.state?.studioOrigin?.mode===mode||new URLSearchParams(location.search).has('ft_focus'))return
  const target=document.querySelector('[data-focus~="'+tool.point+'"]')
  if(target){
   target.tabIndex=-1
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'start'})
  }else if(marker.current)marker.current.hidden=false
 },[mode,tool])
 if(mode==='Jelajah')return null
 if(missing)return <RouteNotice href="?view=Testing" action="All tests">Test record not found in this scope · {missing}</RouteNotice>
 const params=new URLSearchParams(location.search)
 const focus=mode==='Memori'?memoryFocus(params):tool?.point
 const href=exploreBack(mode,params)
 const general=mode==='Usage'||(!params.has('point')&&(mode==='Teknis'||mode==='Simulasi'||(mode==='Memori'&&focus)))
 if(general||tool){
  const group=tool&&directory.find(g=>g.items.includes(tool))
  return <div className="tool-focus quality-origin">
   <a href={href} title={group?'Return to Explore · '+group.title:'Return to Explore'}>Explore</a>
   {tool&&<span className="ui-topic" title={tool.name}><span aria-hidden="true">/ </span>{group?.title} · {tool.point}</span>}
   <span ref={marker} hidden> · No matching records for this project.</span>
  </div>
 }
 return params.get('point')?<RouteNotice href={href} action="Explore →">Topic unavailable in this view · {params.get('point')}</RouteNotice>:null
}
