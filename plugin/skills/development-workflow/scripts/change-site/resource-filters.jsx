import React,{useState,useRef,useLayoutEffect} from 'react'

export function ResourceInspector({title,className='',close,children}){
 const panel=useRef()
 const [mobile,setMobile]=useState(()=>matchMedia('(max-width: 760px)').matches)
 useLayoutEffect(()=>{
  const media=matchMedia('(max-width: 760px)')
  const resize=()=>setMobile(media.matches)
  media.addEventListener('change',resize)
  return ()=>media.removeEventListener('change',resize)
 },[])
 useLayoutEffect(()=>{
  if(mobile&&!panel.current.open)panel.current.showModal()
 },[mobile])
 const Panel=mobile?'dialog':'aside'
 return <Panel ref={panel} id="xp-detail" className={('ec-detail '+className).trim()} tabIndex={-1} aria-label={title}
  onCancel={mobile?e=>{if(e.target===e.currentTarget){e.preventDefault();close()}}:undefined}>
  <div className="ec-top"><strong>{title}</strong><button onClick={close}>Close</button></div>
  {children}
 </Panel>
}

// Selection can originate from a name, usage button, or a cross-reference inside the inspector.
export function useResourceFocus(root){
 const opener=useRef(null)
 function inspect(){
  const source=document.activeElement
  if(source?.closest('.ec-results'))opener.current=source
  requestAnimationFrame(()=>{
   const panel=root.current?.querySelector('#xp-detail')
   if(!panel)return
   panel.scrollTop=0
   panel.focus({preventScroll:true})
   const top=panel.getBoundingClientRect().top
   if(!panel.open&&(top>innerHeight/2||top<60))panel.scrollIntoView({block:'start'})
  })
 }
 function restore(){
  const fallback=root.current?.querySelector('.ec-results [aria-expanded=true]')
  const source=opener.current
  opener.current=null
  requestAnimationFrame(()=>{
   const target=[source,fallback].find(x=>x?.isConnected&&x.getClientRects().length)
   ;(target||root.current?.querySelector('input[type=search]'))?.focus()
  })
 }
 return {inspect,restore}
}

export function ResourceLayout({label,grid,change}){
 return <div className="si-layout" role="group" aria-label={label}>
    <button aria-pressed={!grid} onClick={()=>change('')}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 3h2m2 0h10M1 8h2m2 0h10M1 13h2m2 0h10" stroke="currentColor" strokeWidth="2"/></svg>List</button>
    <button aria-pressed={grid} onClick={()=>change('grid')}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h4v4H2zM10 2h4v4h-4zM2 10h4v4H2zM10 10h4v4h-4z" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>Grid</button>
   </div>
}

export function ResourceSelect({label,empty,options,value,change}){
 return <select aria-label={label} value={value} onChange={e=>change(e.target.value)}>
  <option value="">{empty}</option>
  {options.map(o=>{
   const [id,name]=Array.isArray(o)?o:[o,o]
   return <option key={id} value={id}>{name}</option>
  })}
 </select>
}
export function useResourceFilters(prefix,defaults){
 const [filters,set]=useState(()=>{
  const params=new URLSearchParams(location.search)
  return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,params.get(prefix+'_'+k)??v]))
 })
 function update(patch){
  const next={...filters,...patch}
  const url=new URL(location.href)
  for(const [key,value] of Object.entries(next)){
   const param=prefix+'_'+key
   if(value===defaults[key])url.searchParams.delete(param)
   else url.searchParams.set(param,value)
  }
  history.replaceState(history.state,'',url)
  set(next)
 }
 return [filters,update,()=>update(defaults),Object.keys(filters).some(k=>filters[k]!==defaults[k])]
}
