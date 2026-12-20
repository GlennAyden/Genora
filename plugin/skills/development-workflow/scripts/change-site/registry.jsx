import {CodeLink} from './code-link.jsx'
import React,{useMemo,useLayoutEffect,useState,useRef} from 'react'
import {directory} from './directory.mjs'
import {registryModel,paths,typeOf,sorted,matches,sources} from './registry-model.mjs'
import {registryURL,registryFocus,registryTab,registryPage,readRegistry,registryBatch} from './registry-tools.mjs'
import {Reports} from './registry-reports.jsx'
import {Inspector,Network} from './registry-network.jsx'
import './registry.css'

const tabs=['Registry','Relationships','Sources','Integrity','Revisions','Compatibility']
const params=()=>new URLSearchParams(location.search)
const columns={id:'ID',name:'Name',type:'Type',source:'Source',count:'Relations',status:'Status'}
function filters(model,rows,s,update){
 const statuses=[...new Set(rows.map(x=>model.state(x.id)))]
 return <>
  <select aria-label="Entity type" value={s.kind} onChange={e=>update({kind:e.target.value})}>
   <option value="">All types</option>
   {s.kind&&!model.types.some(([k])=>k===s.kind)&&<option value={s.kind}>Unavailable · {s.kind}</option>}
   {model.types.map(([k,v])=><option key={k} value={k}>{v}</option>)}
  </select>
  {(statuses.length>1||s.status)&&<select aria-label="Revision status" value={s.status} onChange={e=>update({status:e.target.value})}>
   <option value="">All statuses</option>
   {[...new Set([...statuses,s.status].filter(Boolean))].map(v=><option key={v}>{v}</option>)}
  </select>}
 </>
}
const media=matchMedia('(max-width:760px)')
const pageSize=()=>registryBatch(media.matches)
function More({s,total,update}){
 if(s.limit>=total)return null
 return <button className="rg-more" onClick={()=>{
  update({limit:s.limit+pageSize()})
  requestAnimationFrame(()=>document.querySelectorAll('[data-page-row]')[s.limit]?.focus())
 }}>Show more · {s.limit} of {total}</button>
}
function SourceGroups({model,rows,s,update,link}){
 const files=sources(rows)

 return <>
  <h2>Source files by record</h2>
  <p>{files.length} files · Each record can have one owner and several linked files.</p>
  {files.slice(0,s.limit).map(([path,group])=><details className="rg-file" key={path}>
   <summary data-page-row="">{path} <span>{group.length} {group.length===1?'record':'records'}</span></summary>
   {model.docs.get(path)&&<a href={model.docs.get(path)}>Open source ↗</a>}
   {group.map(x=><div className="rg-line" key={x.id}>{link(x,path)}<small>{typeOf(x)} · {x.source===path?'Source':'Linked code'}</small></div>)}
  </details>)}
  <More {...{s,update,total:files.length}}/>
 </>
}
function Directory({model,s,update,point,link}){
 const input=useRef()
 const connected=point==='02',byFile=point==='03'
 const all=model.rows.filter(r=>connected?model.degree(r.id):!byFile||paths(r).length)
 const rows=sorted(all.filter(r=>matches(model,r,s)),s.sort,model)
 const omitted=model.rows.length-all.length
 const sort=k=>update({sort:s.sort===k?'-'+k:k})
 return <div className="rg-box">
  <div className="rg-search">
   <input ref={input} type="search" aria-label="Search entities" placeholder="Search by ID, name, path, or hash…" value={s.q} onChange={e=>update({q:e.target.value})}/>
   {filters(model,all,s,update)}
   {!byFile&&<select className="rg-mobile-sort" aria-label="Sort entities" value={s.sort} onChange={e=>update({sort:e.target.value})}>
    <option value="">Index order</option>
    {Object.entries(columns).flatMap(([key,name])=>[<option key={key} value={key}>{name} ↑</option>,<option key={'-'+key} value={'-'+key}>{name} ↓</option>])}
   </select>}
   {(s.q||s.kind||s.status||s.sort)&&<button onClick={()=>{update({q:'',kind:'',status:'',sort:''});input.current.focus()}}>Reset filters</button>}
  </div>
  <p className="rg-result-count" role="status">
   <button className="rg-jump" onClick={()=>{input.current.focus({preventScroll:true});input.current.scrollIntoView({block:'center'})}}>Search ↑</button>
   {rows.length?rows.length+(rows.length===1?' entity found':' entities found'):all.length?'No matches.':!model.available?'No index available.':connected?'No linked entities.':byFile?'No sources mapped.':'No entities mapped yet.'}
   {!!omitted&&<> · {omitted} {connected?'without relationships':'without a source'} · <a href={registryTab(params(),'01')}>All entities</a></>}
  </p>
  {byFile?<SourceGroups {...{model,rows,s,update,link}}/>:rows.length>0&&<>
   <table className="rg-table" aria-label={connected?'Connected entities':'Entity registry'}>
    <thead><tr>{Object.entries(columns).map(([k,name])=><th key={k} scope="col" aria-sort={s.sort===k?'ascending':s.sort==='-'+k?'descending':'none'}>
     <button onClick={()=>sort(k)}>{name} <span aria-hidden="true">{s.sort===k?'↑':s.sort==='-'+k?'↓':'↕'}</span></button>
    </th>)}</tr></thead>
    <tbody>{rows.slice(0,s.limit).map(row=>{
     const count=model.degree(row.id)
     return <tr key={row.id}>
      <td data-label="ID"><code>{row.id}</code></td>
      <td data-label="Name">{link(row,null,true)}</td>
      <td data-label="Type">{typeOf(row)}</td>
      <td data-label="Source">{paths(row).length?paths(row).map(path=>model.docs.get(path)?<a key={path} href={model.docs.get(path)}>{path} ↗</a>:<code key={path}>{path}</code>):'Unmapped'}</td>
      <td data-label="Relations">{count?<a aria-label={'Graph for '+row.id+' · '+count+' references'} href={registryTab(params(),'02',row.id)}>{connected?model.incoming.get(row.id).length+' in · '+model.outgoing.get(row.id).length+' out':count}</a>:'0'}</td>
      <td data-label="Status">{model.state(row.id)}</td>
     </tr>
    })}</tbody>
   </table>
   <More {...{s,update,total:rows.length}}/>
  </>}
 </div>
}

export function Registry({m}){
 const model=useMemo(()=>registryModel(m),[m])
 const [s,set]=useState(()=>readRegistry(params(),pageSize()))
 useLayoutEffect(()=>{
  function resize(){
   // Keep any explicitly expanded, focused or partially read list in place.
   const p=params()
   if(p.has('rg_limit')||registryFocus(p,history.state)||scrollY>innerHeight)return
   set(current=>({...current,limit:pageSize()}))
  }
  media.addEventListener('change',resize)
  return ()=>media.removeEventListener('change',resize)
 },[])
 const p=params(),id=p.get('id'),point=registryPage(p),topic=directory[0].items[Number(point)-1]
 const focus=registryFocus(p,history.state)
 const url=(key,file)=>{
  const next=new URLSearchParams(registryURL(p,key,key))
  next.set("rg_limit",s.limit)
  if(file)next.set('rg_file',file)
  return '?'+next
 }
 function link(row,file,compact=false){
  const active=row.id===focus&&(!file||!s.file||file===s.file)
  return <a data-entity-id={row.id} data-page-row={compact?'':undefined} data-entity-return={active?'':undefined}
   href={url(row.id,file)} aria-label={(row.name||row.id)+(row.name&&row.name!==row.id?' · '+row.id:'')}
   onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)history.replaceState({...history.state,registryFocus:row.id},'')}}>
   {row.name||row.id}{!compact&&row.name&&row.name!==row.id&&<code> · {row.id}</code>}
  </a>
 }
 function update(patch){
  const filtering=['q','kind','status','sort'].some(k=>Object.hasOwn(patch,k))
  const next={...s,...(filtering?{limit:pageSize(),file:''}:{}),...patch}
  const u=new URL(location.href)
  u.searchParams.delete('rg_focus')
  const defaults=readRegistry(new URLSearchParams(),pageSize())
  for(const [key,value] of Object.entries(next)){
   if(value&&(value!==defaults[key]||key==='limit'&&!filtering))u.searchParams.set('rg_'+key,value)
   else u.searchParams.delete('rg_'+key)
  }
  history.replaceState({...history.state,registryFocus:null,studioOrigin:null},'',u)
  set(next)
 }
 useLayoutEffect(()=>{
  if(id||history.state?.studioOrigin)return
  const frame=requestAnimationFrame(()=>{
   const target=document.querySelector('[data-entity-return]')
   if(target){
    for(let el=target.closest('details');el;el=el.parentElement.closest('details'))el.open=true
    target.focus({preventScroll:true});target.scrollIntoView({block:'center'})
   }
  })
  return ()=>cancelAnimationFrame(frame)
 },[])
 const props={s,point,model,link,update}
 const graph=point==='02'&&(s.layout==='graph'||!!s.center)
 return <section className="home registry" data-registry={point}>
  <div className="rg-title"><h1>{directory[0].title}</h1>
   <span>{model.available?model.rows.length+' entities · '+model.links.length+' relationships':'Index unavailable'}</span>
   <a href={registryTab(p,'04')}>{model.available?model.issues.length+' to review':'Check integrity'}</a>
   <span>Revision <code>{model.revision||'unavailable'}</code></span>
  </div>
  <CodeLink m={m} area="Explore"/>
  <div className="rg-tabs" role="navigation" aria-label="Data and relationships">
   {directory[0].items.map((t,i)=><a key={t.point} aria-current={point===t.point?'page':undefined} href={registryTab(p,t.point)}>{tabs[i]}</a>)}
  </div>
  <div className="rg-heading" data-network={point==='02'}><div>{point!=='02'&&point!=='03'&&<h2>{topic.name}</h2>}<p>{topic.detail}</p></div>
   {point==='02'&&!!model.rows.length&&<div className="rg-actions">
    <button aria-pressed={!graph} onClick={()=>update({layout:'list',center:''})}>List</button>
    <button aria-pressed={!!graph} onClick={()=>update({layout:'graph'})}>Graph</button>
   </div>}
  </div>
  {graph?<Network {...props}/>:point<='03'?<Directory {...props}/>:<Reports {...props}/>}
  {id&&<Inspector {...{model,id,p}}/>}
 </section>
}
