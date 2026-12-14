import React,{useMemo,useRef,useState} from 'react'
import {screenLink} from './experience-resources.mjs'
import {catalogDefaults,catalogIndex,catalogResults} from './catalog-model.mjs'
import {useResourceFilters,useResourceFocus,ResourceSelect,ResourceLayout} from './resource-filters.jsx'
import {CatalogDetail,TokenSample} from './catalog-detail.jsx'
import {InspectImage} from './design-viewer.jsx'
import './experience-catalog.css'

function Component({row,active,select,grid,sourceGroup}){
 const {c,screens,category,preview,code,uncertain}=row
 const single=screens.length===1&&screens[0]
 const path=!sourceGroup&&code[0]
 return <article className="ec-component" data-active={active}>
  {grid&&preview&&<InspectImage className="ec-preview" src={preview} title={c.name}/>}
  <div className="ec-desc">
   <h3><button className="ec-pick" aria-expanded={active} aria-controls={active?'xp-detail':undefined} onClick={()=>select(row)}>{c.name} <span aria-hidden="true">›</span></button></h3>
   {(category||c.id)&&<small>{[c.id,category].filter(Boolean).join(' · ')}</small>}
   {grid&&c.note&&<p>{c.note}</p>}
  </div>
  {path&&<code className="ec-path" title={code.join('\n')}>{path.split(/[\\/]/).at(-1)}{code.length>1?' +'+(code.length-1):''}</code>}
  <div className="ec-usage">
   {grid&&screens.length>0&&<small>Used on</small>}
   {single?<a href={screenLink(single.id)} title={'Used on '+single.id}>{single.name} →</a>:
    screens.length?<button onClick={()=>select(row)}>{screens.length} screens →</button>:
    <small>{uncertain.length?'Ambiguous name':'No screen mapping'}</small>}
   {screens.length>0&&uncertain.length>0&&<small>Check names</small>}
  </div>
 </article>
}

function FilterBar({index,f,update,tokenMode,grid,options,applied}){
 const [expanded,toggle]=useState(false)
 const tab=tokenMode?'tokens':'components'
 const sort=[['name','Name A–Z'],['usage','Most used']]
 const grouping=[...(index.categories.length?[['category','By category']]:[]),
  ...(index.components.some(row=>row.code.length)?[['source','By source']]:[])]
 const display=options.filter(([k,,,xs])=>(k==='token')===tokenMode&&xs.length>0)
 const filter=([key,label,empty,items])=>{
  const value=f[key],known=items.some(([id])=>id===value)
  return <ResourceSelect key={key} label={label} empty={empty} value={value}
   options={value&&!known?[[value,'Unavailable · '+value],...items]:items}
   change={v=>update({[key]:v,tab})}/>
 }
 const order=!tokenMode&&index.components.length>1
 return <>
  <div className="ec-toolbar">
   <input type="search" aria-label="Search catalog" placeholder="Search catalog…" title="Search names, IDs, screens, tokens or code"
    value={f.q} onChange={e=>update({q:e.target.value,tab:e.target.value.trim()?'':tab})}/>
   {(display.length>0||order)&&<button aria-expanded={expanded} aria-controls={expanded?'ec-filters':undefined} onClick={()=>toggle(!expanded)}>{expanded?'Hide filters':'Filters'}</button>}
   {!tokenMode&&<ResourceLayout label="Component layout" grid={grid} change={layout=>update({layout:layout||'list'},true)}/>}
  </div>
  {expanded&&<div id="ec-filters" className="si-more ec-controls">
   {display.map(filter)}
   {order&&<>
    {grouping.length>0&&<ResourceSelect label="Group components" value={f.group} options={grouping} empty="No grouping" change={group=>update({group},true)}/>}
    <ResourceSelect label="Sort components" value={f.sort} options={sort} empty="Project order" change={sort=>update({sort},true)}/>
   </>}
  </div>}
  {(applied.length>0||f.q)&&<div className="xp-applied" aria-label="Active catalog filters" role="group">
   {applied.map(([key,label,,items])=>{
    const value=items.find(([id])=>id===f[key])?.[1]
    return <button key={key} onClick={()=>update({[key]:'',tab},false,true)}
     aria-label={'Remove '+label+' filter'}>{tokenMode&&key!=='token'?'Components · ':''}{label} · {value||'Unavailable ('+f[key]+')'} ×</button>
   })}
   <button onClick={()=>update({q:'',category:'',screen:'',use:'',token:'',tab},false,true)}>Reset filters</button>
  </div>}
 </>
}

const cleared={id:'',name:'',key:'',variants:''}
export default function Catalog({m}){
 const index=useMemo(()=>catalogIndex(m,x=>CSS.supports('color',x)),[m])
 const [f,set]=useResourceFilters('cat',catalogDefaults)
 const [local,selectLocal]=useState(null)
 const root=useRef()
 const {inspect,restore}=useResourceFocus(root)
 const {components,tokens,groups,categories,screens,consumers,missing,unresolved}=index
 const {rows,visible,tokenMode,sections,selected:fromURL,conflict,linked,linkedScreens}=catalogResults(index,f)
 const selected=fromURL||(!tokenMode&&rows.includes(local)?local:null)
 const variants=new URLSearchParams(f.variants)
 function chooseVariant(id,value){
  if(value)variants.set(id,value)
  else variants.delete(id)
  set({variants:variants.toString()})
 }
 const grid=(f.layout||index.defaultLayout)==='grid'
 const both=!!(components.length&&tokens.length)
 const ambiguous=components.some(r=>r.usage==='ambiguous')
 const filterOptions=[
  ['category','Category','All categories',categories.map(name=>[name,name])],
  ['screen','Component screen','All screens',screens.map(s=>[s.id,s.name+' · '+s.id])],
  ['use','Component usage','All usage',components.length?[['used','Screen mapped'],['unmapped','No screen mapping'],...(ambiguous?[['ambiguous','Ambiguous name']]:[])]:[]],
  ['token','Token group','All token groups',groups.map(name=>[name,name])]
 ]
 const applied=filterOptions.filter(([k])=>f[k])
 const options=filterOptions.map(([k,label,empty,values])=>{
  if(k==='use'&&f.screen&&!conflict)values=values.filter(([v])=>v==='used')
  if(k==='screen'&&f.use&&f.use!=='used'&&!f.screen)values=[]
  if(!f[k]&&values.length===1&&(k==='token'||k==='screen'&&components.every(r=>r.screens.length)||k==='category'&&components.every(r=>r.category)))values=[]
  if(k==='use'&&!f.use&&(f.screen||components.length<2))values=[]
  return [k,label,empty,values]
 })
 const noResults=!rows.length&&!visible.length
 function update(patch,keep=false,focus=false){
  if(!keep)selectLocal(null)
  set(keep?patch:{...cleared,...patch})
  if(focus)requestAnimationFrame(()=>root.current?.querySelector('input')?.focus({preventScroll:true}))
 }
 function open(item,token,cross=false){
  const field=token?{key:item.name}:item.stable?(item.c.id?{id:item.c.id}:{name:item.c.name}):{}
  selectLocal(!token&&!item.stable?item:null)
  set({...cleared,...field,tab:token?'tokens':'components',...(cross?(token?{q:'',token:''}:{q:'',use:'',category:'',screen:''}):{})})
  inspect()
 }
 function close(){
  restore()
  update(cleared)
 }
 if(!components.length&&!tokens.length)return <div className="ec-empty">
  <h2>Catalog is empty</h2><p>Record reusable components or design tokens in Experience to see them here.</p>
  <a href="?view=Experience">Open Experience →</a>
 </div>
 const counted=tokenMode?visible:rows,total=tokenMode?tokens.length:components.length
 const label=tokenMode?'token':'component'
 const other=tokenMode?rows.length:visible.length
 return <div className="experience-catalog xp-inventory" ref={root}
  onKeyDown={e=>{if(e.key==='Escape'&&selected&&!e.defaultPrevented&&!root.current.querySelector('dialog[open]')&&!e.target.closest('dialog,select,input'))close()}}>
  {both?<div className="si-gaps" role="group" aria-label="Catalog sections">
   <button aria-pressed={!tokenMode} onClick={()=>update({tab:'components'})}>Components <b>{rows.length}</b></button>
   <button aria-pressed={tokenMode} onClick={()=>update({tab:'tokens'})}>Design tokens <b>{visible.length}</b></button>
  </div>:<h2>{tokenMode?'Design tokens':'Components'}</h2>}
  <FilterBar {...{index,f,update,tokenMode,grid,options,applied}}/>
  <div className="ec-count">
   <p role="status">{counted.length} of {total} {label}{total===1?'':'s'}{tokenMode&&applied.some(([k])=>k!=='token')?' · Project-wide tokens':''}
    {!tokenMode&&(f.sort||f.group)&&<span> · {[f.sort==='name'?'Name A–Z':f.sort==='usage'?'Most used':'',f.group==='source'?'By source':f.group==='category'?'By category':''].filter(Boolean).join(' · ')}</span>}</p>
   {(missing.length>0||unresolved.length>0)&&<details><summary>Unresolved references · {missing.length+unresolved.length}</summary>
    {missing.map(name=><p key={name}>Unknown token · {name} ({consumers.get(name).length})</p>)}
    {unresolved.map(({s,ref},i)=><p key={i}><a href={screenLink(s.id)}>{s.name}</a> · Unknown component {ref}</p>)}
   </details>}
  </div>
  {!selected&&(f.id||f.name||f.key)&&<p role="status">The requested item is missing, ambiguous or filtered out. <button onClick={close}>Clear selection</button></p>}
  {conflict?<div className="ec-empty" role="alert">This usage filter excludes components mapped to the selected screen.
   <button onClick={()=>update({use:''},false,true)}>Keep screen</button>
   <button onClick={()=>update({screen:''},false,true)}>Keep usage</button>
  </div>:!counted.length?<div className="ec-empty">
   <strong>{noResults?'No catalog matches':tokenMode?'No matching tokens':'No matching components'}</strong>
   <p>Try another search or remove a filter.</p>
   {f.q&&applied.length>0&&<button onClick={()=>update({q:'',tab:tokenMode?'tokens':'components'},false,true)}>Clear search</button>}
   {other>0&&<button onClick={()=>update({tab:tokenMode?'components':'tokens'})}>View {tokenMode?'components':'design tokens'} ({other})</button>}
  </div>:<div className="xp-pair ec-pair" data-open={!!selected}>
   <div className="ec-results">
    {!grid&&!tokenMode&&<div className="ec-headings" aria-hidden="true">
     <span>Component</span><span>{f.group!=='source'&&rows.some(r=>r.code.length>0)?'Source':''}</span><span>Used on</span>
    </div>}
    {both&&sections.some(([group])=>!group)&&<h2 className="gw-sr">{tokenMode?"Design tokens":"Components"}</h2>}
    {sections.map(([group,items])=><div key={group} className="si-block">
     {group&&<h2>{group} <small>{items.length}</small></h2>}
     {tokenMode?<div className="ec-tokens">{items.map(t=>
      <button className="ec-pick" key={t.name} aria-expanded={t===selected} aria-controls={t===selected?'xp-detail':undefined} onClick={()=>open(t,true)}>
       <TokenSample token={t}/><span><strong>{t.name}</strong><code>{t.value}{t.unit}</code>
        <small>{[t.type,t.theme,consumers.has(t.name)?consumers.get(t.name).length+' linked':'No links recorded'].filter(Boolean).join(' · ')}</small></span>
      </button>)}</div>:
      <div className="ec-list" data-grid={grid}>{items.map(r=>
       <Component key={r.key} row={r} active={r===selected} grid={grid} sourceGroup={f.group==='source'} select={item=>open(item,false)}/>)}</div>}
    </div>)}
   </div>
   {selected&&<CatalogDetail key={tokenMode?'token:'+selected.name:selected.key} {...{m,index,selected,close,tokenMode,linked,linkedScreens,variantsByScreen:variants,chooseVariant}}
    openToken={t=>open(t,true,true)} openComponent={r=>open(r,false,true)}/>}
  </div>}
 </div>
}
