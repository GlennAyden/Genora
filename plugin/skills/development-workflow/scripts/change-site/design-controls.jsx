import React,{useState,useRef,useEffect} from 'react'
import {named,views} from './canvas-model.mjs'
import {screenLink} from './experience-model.mjs'
import {designSearch,variantName} from './experience-preview.mjs'

export function ScreenChooser({m,a,list,pick}){
 const [open,setOpen]=useState(false),[q,search]=useState('')
 const root=useRef(),trigger=useRef()
 const name=x=>[x.platformId&&named(m.targets,x.platformId),x.name||x.id].filter(Boolean).join(' · ')
 const rows=designSearch(list,q)
 function close(){setOpen(false);search('')}
 useEffect(()=>{
  if(!open)return
  function blur(e){if(!root.current?.contains(e.target))close()}
  document.addEventListener('pointerdown',blur)
  return ()=>document.removeEventListener('pointerdown',blur)
 },[open])
 if(list.length===1)return null
 const choose=x=>{if(x){pick(x.id);close();trigger.current.focus()}}
 return <div className="dr-chooser" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}
  onKeyDown={e=>{
   if(e.key==='Escape'&&open){e.stopPropagation();close();trigger.current.focus()}
   if(open&&['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault()
    const items=[...root.current.querySelectorAll('input,.dr-match')]
    items[(items.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
   }
  }}>
  <button type="button" ref={trigger} aria-label={'Screen · '+name(a)} title={name(a)} aria-expanded={open}
   onClick={()=>open?close():setOpen(true)}>{name(a)} ▾</button>
  {open&&<div className="dr-search">
   <input type="search" autoFocus aria-label="Find screen" placeholder="Name, ID or route" value={q}
    onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')choose(rows[0])}}/>
   {!rows.length&&<p role="status">No matching screens.</p>}
   {rows.map(x=><button className="dr-match" key={x.id} aria-current={x===a?'true':undefined} onClick={()=>choose(x)}>
    {name(x)}<small>{[x.id,x.route].filter(Boolean).join(' · ')}</small>
   </button>)}
  </div>}
 </div>
}

export function Filmstrip({a,v,onVariant}){
 const all=views(a),rail=useRef()
 useEffect(()=>{
  const bar=rail.current
  if(!bar)return
  const hints=()=>{
   bar.dataset.before=String(bar.scrollLeft>2)
   bar.dataset.after=String(bar.scrollWidth-bar.clientWidth-bar.scrollLeft>2)
  }
  const reveal=()=>{
   const active=bar.querySelector('[data-selected=true]')
   if(active){
    bar.scrollLeft=active.offsetLeft-(bar.clientWidth-active.offsetWidth)/2
    bar.scrollTop=active.offsetTop-(bar.clientHeight-active.offsetHeight)/2
   }
   hints()
  }
  reveal()
  const observer=new ResizeObserver(reveal)
  observer.observe(bar)
  bar.addEventListener('scroll',hints,{passive:true})
  return ()=>{observer.disconnect();bar.removeEventListener('scroll',hints)}
 },[v,all.length])
 if(all.length<2)return null
 const index=all.findIndex(t=>t===v||!!t.id&&t.id===v.id)
 function move(i){if(all[i])onVariant(all[i])}
 return <>
 <div className="dr-pager">
  <button aria-label="Previous variant" disabled={index<=0} onClick={()=>move(index-1)}>←</button>
  <span aria-live="polite">{index<0?'Choose a variant':'Variant '+(index+1)+' of '+all.length}</span>
  <button aria-label="Next variant" disabled={index>=all.length-1} onClick={()=>move(index+1)}>→</button>
 </div>
 <div className="dr-variants" ref={rail} role="group" aria-label={'All variants · '+all.length}>
  {all.map((t,i)=>{
   const image=t.design||t.actual||t.prototypeImage
   const name=variantName(t)||t.id||'Variant '+(i+1)
   const active=t===v||!!t.id&&t.id===v.id
   const status=t.comparison?.verified?'Verified':!image?'No image':t.warning?'Check evidence':t.design?'Design':t.actual?'Capture':'Prototype'
   return <div key={t.id||i} data-selected={active}>
    <button type="button" aria-pressed={active} onClick={()=>{if(!active){
      onVariant(t)
      requestAnimationFrame(()=>{
       const panel=document.querySelector('.design-review [role=tabpanel]:not([hidden])')
       if(panel&&panel.getBoundingClientRect().bottom<innerHeight*.25){
        document.querySelector('.dr-tabs [aria-selected=true]')?.focus({preventScroll:true})
        document.querySelector('.dr-tabs')?.scrollIntoView({block:'center'})
       }
      })
     }}}
     title={[t.id,t.note,t.width&&t.height&&t.width+' × '+t.height].filter(Boolean).join(' · ')}>
     {image&&<img loading="lazy" src={image} alt=""/>}
     <span>{name}<small>{active?'Current · ':''}{status}</small></span>
    </button>
    {image&&<a href={image} target="_blank" rel="noreferrer" aria-label={'Open original · '+name}>↗</a>}
   </div>
  })}
 </div>
 </>
}

export function DesignLinks({a,v,d,s}){
 const link=(view,extra)=>screenLink(view,a.id,{device:v.device||d,state:v.state||s,variant:v.id,...extra})
 return <nav className="dr-links" aria-label="Related records">
  <a href={link('ScreenMap')}>Screens →</a>
  <a href={link('Prototype')}>Prototype →</a>
  <a href={screenLink('Assets','',{as_screen:a.id})}>Assets →</a>
  <a href={link('Testing',{scope:'screen'})}>Validation →</a>
 </nav>
}

