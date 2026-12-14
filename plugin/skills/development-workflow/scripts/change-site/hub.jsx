import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {viewLabel} from './ui-labels.mjs'
import {coverageGapURL} from './testing-view.mjs'
import {Icon} from './studio-icon.jsx'
import {searchIndex} from './navigation.mjs'
import {preferredTopic,categories,readExplore,exploreURL,toolURL,projectMatchURL,summaries,signals,storageKey,preferences,remember,exploreResults} from './explore-model.mjs'
import './hub.css'

const icons=['trace','grid','check','book','branch','terminal']
const short=['All','Data','Features & Assets','Quality','Decisions','Impact','Technical']
function usePersonal(m){
 const key=storageKey(m)
 function load(){
  try{return {data:preferences(localStorage.getItem(key))}}
  catch{return {data:preferences(null),failed:true}}
 }
 const [state,set]=useState(load)
 useEffect(()=>{
  const refresh=e=>{if(!state.failed&&(!e.key||e.key===key))set(load())}
  window.addEventListener('storage',refresh)
  window.addEventListener('pageshow',refresh)
  return ()=>{window.removeEventListener('storage',refresh);window.removeEventListener('pageshow',refresh)}
 },[key,state.failed])
 function save(field,id){
  const current=state.failed?state:load()
  const data=remember(current.failed?state.data:current.data,field,id)
  try{localStorage.setItem(key,JSON.stringify(data));set({data})}
  catch{set({data,failed:true})}
 }
 return {...state,save}
}

export function Hub({m}){
 const [state,set]=useState(()=>readExplore(new URLSearchParams(location.search)))
 const {query,group}=state
 const root=useRef(),search=useRef(),bar=useRef()
 const {data,failed,save}=usePersonal(m)
 const needsIndex=!!query.trim()&&!group
 const index=useMemo(()=>needsIndex?searchIndex(m):[],[m,needsIndex])
 const scope=useMemo(()=>summaries(m),[m])
 const badges=useMemo(()=>signals(m),[m])
 const {groups,list,utility,links,personal}=exploreResults(m,index,state,data)
 const choices=[{key:'',title:'All'},...categories,{key:'favorites',title:'Favorites'},{key:'recent',title:'Recently opened'}]
 useLayoutEffect(()=>{
  const size=()=>root.current.style.setProperty('--hub-offset',bar.current.offsetHeight+'px')
  size()
  const observer=new ResizeObserver(size)
  observer.observe(bar.current)
  const focus=history.state?.exploreFocus||state.focus
  if(focus){
   const el=[...root.current.querySelectorAll('[data-point]')].find(a=>a.dataset.point===focus)||
    root.current.querySelector('.hub-matches a')||search.current
   el.focus({preventScroll:true})
   el.scrollIntoView({block:'nearest'})
  }
  return ()=>observer.disconnect()
 },[])
 function update(patch){
  const next={...state,...patch,focus:''}
  history.replaceState({...history.state,exploreFocus:null},'',exploreURL(next))
  set(next)
  if(bar.current.getBoundingClientRect().top<=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar'))+1)
   root.current.scrollIntoView({block:'start'})
 }
 function clear(all=false){update(all?{query:'',group:''}:{query:''});search.current.focus()}
 function open(e){
  const id=e.currentTarget.dataset.point
  if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)
   history.replaceState({...history.state,exploreFocus:id},'',location.href)
  if(id==='gap')save('recent','13')
  else if(!id.startsWith('record:'))save('recent',id)
 }
 function row(t){
  const {name,detail,point,view}=t
  const starred=data.favorites.includes(point)
  const title=name===viewLabel(view)?name:name+' · '+viewLabel(view)
  const gaps=point==='13'&&badges[point]
  return <div className="hub-row" key={point}>
   <a data-point={point} href={toolURL(t,state)} onClick={open} title={title}>
    <span className="hub-index">{point==='usage'?<Icon name="terminal"/>:point}</span>
    <span><strong>{name}</strong><span className="hub-info">{detail}</span>
     {!gaps&&badges[point]&&<span className="hub-flag">{badges[point]}</span>}
    </span>
    <Icon name="arrow"/>
   </a>
   {gaps&&<a className="hub-gap" data-point="gap" onClick={open} href={coverageGapURL(toolURL(t,state))}
    aria-label={'View '+gaps}>{gaps} →</a>}
   <button type="button" className="hub-star" aria-label={'Favorite '+name} aria-pressed={starred}
    title={starred?'Remove from favorites':'Add to favorites'} onClick={e=>{
     if(group==='favorites'&&starred){
      const all=[...root.current.querySelectorAll('.hub-star')],n=all.indexOf(e.currentTarget)
      ;(all[n+1]||all[n-1]||search.current).focus()
     }
     save('favorites',point)
    }}><Icon name="favorite"/></button>
  </div>
 }
 const total=list.length-(utility?1:0)
 const summary=[total||!utility?total+(total===1?' topic':' topics'):'',utility?'1 utility':'',links.length?links.length+(links.length===1?' project match':' project matches'):''].filter(Boolean).join(' · ')
 return <section ref={root} className="home hub">
  <h1>Explore</h1>
  <p>Find tools, trace relationships, and investigate your project.</p>
  <div className="hub-bar" ref={bar}>
   <div className="hub-search">
    <div><Icon name="search"/>
     <input ref={search} type="search" aria-label="Search Studio tools" placeholder="Search tools, IDs or keywords" value={query}
      onChange={e=>update({query:e.target.value})} onKeyDown={e=>{
       if(e.nativeEvent.isComposing)return
       if(e.key==='Escape'&&query){e.preventDefault();clear()}
       if(e.key==='ArrowDown'||e.key==='Enter'){
        const preferred=preferredTopic(group,query,list,links)
        const first=root.current.querySelector(preferred?'[data-point="'+preferred+'"]':'[data-point]')
        if(first){e.preventDefault();if(e.key==='Enter')first.click();else first.focus()}
       }
      }}/>
     {query&&<button type="button" onClick={()=>clear()} aria-label="Clear search" title="Clear search">×</button>}
    </div>
    <span role="status">{summary}</span>
   </div>
   <div className="hub-filters" role="group" aria-label="Explore filters">
    {choices.map(({key,title},i)=><button key={key} type="button" className={i<=6?'hub-category':''}
     aria-label={title} title={title} aria-pressed={group===key} onClick={()=>update({group:group===key?'':key})}>
      {i<=6?<><span className="hub-long">{title}</span><span className="hub-short">{short[i]}</span></>:title}
     </button>)}
    <select aria-label="Category" value={personal?'personal':group} onChange={e=>update({group:e.target.value})}>
     {personal&&<option disabled value="personal">Personal tools</option>}
     {choices.slice(0,7).map(({key,title})=><option key={key} value={key}>{key?title:'All categories'}</option>)}
    </select>
   </div>
  </div>
  {failed&&<p role="alert">Browser storage unavailable. Preferences only last until you leave this page.</p>}
  {!!links.length&&<section className="hub-matches"><h2>Project matches</h2>
   {links.map(({href,name,group:kind})=><a key={href} href={projectMatchURL(href,state)} onClick={open} data-point={'record:'+href}>
    <span>{name}</span><small>{kind}</small><Icon name="arrow"/>
   </a>)}
  </section>}
  {!list.length&&!links.length&&<div className="hub-empty">
   <h2>{query?'No matching tools':group==='favorites'?'No favorites yet':'No recent tools'}</h2>
   <p>{query?'Try a name, topic number or exact record ID.':group==='favorites'?'Select the star beside a tool to save it here.':'Tools you open from Explore will appear here.'}</p>
   {group==='3'&&query?<button type="button" onClick={()=>update({group:''})}>Search all categories</button>:
    <button type="button" onClick={()=>clear(true)}>Show all tools</button>}
  </div>}
  {personal&&list.length>0&&<article className="hub-personal">
   <h2>{choices.find(c=>c.key===group).title}</h2>{list.map(row)}
  </article>}
  {!personal&&<>
   <div className="hub-grid" data-filtered={!!query} data-single={groups.length===1}>
    {groups.map(({title,i,items})=><article key={i} data-stage={i+1}>
     <div className="hub-heading"><span><Icon name={icons[i]}/></span>
      <div><h2>{title}</h2><p>{scope[i]}</p></div>
     </div>
     {i===1?<div className="hub-families">
      {['Paspor','Aset'].map(view=>{
       const topics=items.filter(t=>t.view===view)
       return topics.length?<section key={view}>
        <h3>{view==='Paspor'?'Features':'Assets'}</h3>
        {topics.map(row)}
       </section>:null
      })}
     </div>:items.map(row)}
    </article>)}
   </div>
   {utility&&<article className="hub-utility"><h2>Utilities</h2>{row(utility)}</article>}
  </>}
 </section>
}
