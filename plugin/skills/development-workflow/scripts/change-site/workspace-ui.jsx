import React,{createContext,useContext,useEffect,useRef,useState} from 'react'
import icons from './workspace-icons.json'
import {classicURL,link,label,labels,message} from './workspace-route.mjs'
export const Context=createContext(null)
export const useWorkspace=()=>useContext(Context)
export function Icon({name,size=18}){
 const src=icons[name]||icons[name?.replace(/Active$/,'')]
 return src?<img alt="" className="gw-icon" src={src} width={size} height={size}/>:null
}
export function Button({href,children,kind='',...props}){
 const T=href?'a':'button'
 return <T className={'gw-btn '+kind} href={href} {...props}>{children}</T>
}
export function Select({label:caption,value,options,onChange}){
 return <select aria-label={caption} value={value} onChange={e=>onChange(e.target.value)}>
  {options.map(x=>{const [id,title]=Array.isArray(x)?x:[x,x];return <option key={id} value={id}>{title}</option>})}
 </select>
}
export function PageHead({tabs,active,actions,tools,detail}){
 const {page,data,open}=useWorkspace()
 return <><div className="gw-head"><div><h1>{page}</h1><small title={labels([data.project.title,detail||active])}>{data.project.title}  /  {detail||active}</small></div>
 <div className="gw-bar">{actions??<><Button href={classicURL('Handoff')}>Handoff　↗</Button><Button href={link('Quality','Review')}>Review　　 ↗</Button></>}</div></div>
 <div className="gw-tabs"><div role="navigation" aria-label={page+' sections'}>{tabs.map((t,i)=><a key={t} href={link(page,i?t:null)} aria-current={active===t?'page':undefined}>{t}</a>)}</div>
 <div className="gw-bar">{tools??<Button onClick={()=>open('Devices',<Records rows={data.project.targets}/>) }>Devices</Button>}</div></div></>
}
export function Metrics({items,current}){
 return <div className="gw-metrics gw-panel">{items.map(([value,title,note,action])=>{
  const T=typeof action==='function'?'button':'a'
  return <T key={title} aria-current={current===title?'true':undefined} {...(T==='a'?{href:action}:{onClick:action})}><strong>{value??'—'}</strong><span>{title}<small>{note}</small></span><Icon name="i" size={14}/></T>
 })}</div>
}
export function Panel({title,action,children,css=''}){
 return <section className={'gw-panel '+css}>{title&&<div className="gw-between"><h2>{title}</h2>{action}</div>}{children}</section>
}
export function Row({title,detail,note,icon,href,onClick,children,current}){
 const T=href?'a':onClick?'button':'div'
 return <T className="gw-row" aria-current={current?'true':undefined} onClick={onClick} href={href}>{icon&&<Icon name={icon}/>}<span>{title}{detail&&<small>{detail}</small>}</span>{children}{note&&<small>{note}</small>}{(href||onClick)&&<Icon name="i" size={14}/>}</T>
}
export function Empty({state,children}){return <p role="status" className="gw-empty">{children||message(state)}</p>}
export function Meter({percent}){
 return <div className="gw-meter"><div style={{width:Math.min(100,Math.max(0,Number(percent)||0))+'%'}}/></div>
}
export function Pager({start,set,total,size}){
 if(total<=size)return null
 return <div className="gw-pager"><span>{Math.floor(start/size)+1} / {Math.ceil(total/size)}</span>
 <button aria-label="Previous page" disabled={!start} onClick={()=>set(start-size)}><Icon name="i1" size={14}/></button>
 <button aria-label="Next page" disabled={start+size>=total} onClick={()=>set(start+size)}><Icon name="i2" size={14}/></button></div>
}
export function Records({rows=[],select,state}){
 const [offset,set]=useState(0)
 rows=Array.isArray(rows)?rows.filter(r=>r!=null):[]
 const start=offset<rows.length?offset:0
 if(!rows.length)return <Empty state={state}/>
 return <>{rows.slice(start,start+25).map((r,i)=><Row key={i} title={label(r)||label(r?.description)||label(r?.role)||label(r?.platform)||'—'}
 detail={labels([r?.description||r?.summary||r?.reason,r?.route,r?.path])} note={labels([r?.status,r?.stage])}
 onClick={select?()=>select(r):null}/>)}<Pager start={start} set={set} size={25} total={rows.length}/></>
}
export function Details({record}){
 if(!record)return <Empty/>
 const entries=Object.entries(record).filter(([,v])=>Array.isArray(v)?!!labels(v):v!=null&&v!==''&&typeof v!=='object')
 if(!entries.length)return <Empty/>
 return <dl>{entries.map(([k,v])=><div key={k}><dt>{k.replace(/([A-Z])/g,' $1')}</dt><dd>{Array.isArray(v)?labels(v):String(v)}</dd></div>)}</dl>
}
export function Dialog({title,body,close,standalone=false}){
 const ref=useRef(null)
 useEffect(()=>{
  const el=ref.current,trigger=document.activeElement
  el.showModal()
  el.querySelector('input[type=search]')?.focus()
   return ()=>{
    el.close()
    const target=trigger?.isConnected&&trigger.getClientRects().length?trigger:
     trigger?.closest('#gw-side')?document.querySelector('#gw [aria-controls=gw-side]'):null
    target?.focus({preventScroll:true})
   }
 },[])
 useEffect(()=>{ref.current.scrollTop=0},[title])
 function exitSearch(e){
  if(e.key!=='Escape'||e.defaultPrevented||e.nativeEvent.isComposing||!e.target.matches('input[type=search]'))return
  // A native search input consumes the first Escape to clear its contents.
  e.preventDefault()
  e.stopPropagation()
  close()
 }
 return <dialog ref={ref} aria-label={standalone?title:undefined} aria-labelledby={standalone?undefined:'gw-title'} onKeyDown={exitSearch} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
 {standalone?body:<div><div className="gw-between"><h2 id="gw-title">{title}</h2><Button aria-label="Close" onClick={close}>×</Button></div>{body}</div>}</dialog>
}
