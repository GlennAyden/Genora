import {PrivacySummary} from './privacy-summary.jsx'
import {EmptyState} from './studio-ui.jsx'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {selectedTool} from './directory.mjs'
import {ResourceLayout,ResourceSelect,useResourceFilters,useResourceFocus} from './resource-filters.jsx'
import {integrityDetails,thumbnail,assetIndex,assetResults,assetDefaults,assetReset,criteria,statuses,sorts,groups,sizeText,pageSize} from './asset-model.mjs'
import {Inspector,ContextLinks} from './asset-detail.jsx'
import {InspectImage} from './design-viewer.jsx'
import {screenLink} from './experience-resources.mjs'
import './asset-panel.css'

const summary=[['used','Mapped'],['missing','Missing'],['duplicate','Duplicates'],['candidate','Unconfirmed']]
function Overview({results,f,update,tool}){
 const {counts,integrity,base}=results
 const details=integrityDetails(counts)
 function section(point){
  if(!tool){
   update(point==='12'?{tab:'',status:'integrity',group:f.group||'review'}:{tab:'',status:'',group:f.group==='review'?'':f.group})
   return
  }
  const next=new URL(location.href)
  next.searchParams.set('point',point)
  for(const k of ['tab','status','id','limit'])next.searchParams.delete('as_'+k)
  if(!f.group||f.group==='review')next.searchParams.delete('as_group')
  for(const k of ['xp_focus','xp_y','xp_scroll'])next.searchParams.delete(k)
  location.assign(next)
 }
 const choose=status=>update({status:status===f.status?'':status,tab:status&&integrity?'integrity':''})
 return <>
  <div className="si-gaps" role="group" aria-label="Asset sections">
   <button aria-pressed={!integrity&&tool?.point!=='11'} onClick={()=>section('10')}>Library <b>{base}</b></button>
   {tool&&<button aria-pressed={!integrity&&tool.point==='11'} onClick={()=>section('11')}>Usage <b>{results.mapped}</b></button>}
   <button aria-pressed={integrity} onClick={()=>section('12')}>Integrity <b>{counts.integrity}</b></button>
  </div>
  <div className="ap-summary ui-metrics" role="group" aria-label="Asset overview">
   {summary.map(([id,label])=><button key={id} aria-pressed={f.status===id} onClick={()=>choose(id)}
    title={statuses[id]}><b>{counts[id]}</b>{label}</button>)}
  </div>
  {!integrity&&!!details.length&&<p className="ap-explain">Integrity includes {details.map(id=>statuses[id].toLowerCase()+' ('+counts[id]+')').join(', ')}.</p>}
  {integrity&&<div className="ap-review">
   <strong>Review indexed files</strong>
   <p>Findings can overlap. Compare usage before replacing identical files. A missing license record is a documentation gap.</p>
   <div className="xp-applied">{details.map(id=><button key={id}
    aria-pressed={f.status===id} onClick={()=>update({status:f.status===id?'':id})}>{statuses[id]} · {counts[id]}</button>)}</div>
  </div>}
 </>
}
function FilterBar({index,f,results,update,initial}){
 const [open,toggle]=useState(false)
 const {grid,counts}=results
 const fields=index.filters.map(([key,title,empty,options])=>{
  if(key==='status')options=options.map(([id,label])=>[id,label+' ('+counts[id]+')'])
  if(f[key]&&!options.some(([id])=>id===f[key]))options=[[f[key],'Unavailable · '+f[key]],...options]
  return [key,title,empty,options]
 })
 const active=fields.filter(([key])=>f[key]&&!(key==='status'&&f.status==='integrity'))
 const reset=assetReset(initial)
 const changed=Object.keys(reset).some(key=>f[key]!==reset[key])
 const extra=Object.keys(criteria).some(key=>f[key]&&f[key]!==reset[key])
 const restore=changed&&(!extra||['sort','group','tab'].some(key=>reset[key]!==f[key]))
 const clear=Object.fromEntries(Object.keys(criteria).map(key=>[key,reset[key]]))
 const match=f.q&&index.hashes.get(f.q)
 const names=match&&[...new Set(match.flatMap(a=>a.components.map(r=>r.c.name)))]
 const queryLabel=match?(names.length?'Component · '+names.join(', '):'Matching content · '+match[0].filename):''
 return <>
  <div className="ec-toolbar">
   <input type="search" aria-label="Search assets" placeholder="Search assets…" title="Search IDs, paths, screens, components, features, variants, code or licenses"
    value={queryLabel?'':f.q} onChange={e=>update({q:e.target.value})}/>
   <button aria-expanded={open} aria-controls={open?'ap-filters':undefined} onClick={()=>toggle(!open)}>{open?'Hide filters':'Filters'}{active.length?' · '+active.length:''}</button>
   <ResourceLayout label="View assets" grid={grid} change={value=>update({layout:value||'list'},true)}/>
  </div>
  {open&&<div className="si-more ec-controls" id="ap-filters">
   {fields.map(([key,label,empty,options])=>options.length>0&&<ResourceSelect key={key} {...{label,empty,options}}
    value={f[key]} change={v=>update({[key]:v,...(key==='status'&&v==='integrity'?{tab:'',group:f.group||'review'}:{})})}/>)}
  </div>}
  {(active.length>0||changed)&&<div className="xp-applied" role="group" aria-label="Active asset filters">
   {queryLabel&&<button onClick={()=>update({q:''})} aria-label="Remove matching content">{queryLabel} ×</button>}
   {active.map(([key,label,,items])=><button key={key} onClick={()=>update({[key]:''})}
    aria-label={'Remove '+label+' filter'}>{items.find(([id])=>id===f[key])?.[1]}{reset[key]===f[key]?' · Default':''} ×</button>)}
   {extra&&<button onClick={()=>update(clear)}>Clear filters</button>}
   {restore&&<button onClick={()=>update(reset)}>Restore view defaults</button>}
  </div>}
 </>
}

function Consumers({a,open}){
 const components=a.components.map(r=>r.c.name)
 const fields=[['Features',a.features],['Components',components]]
 return <div className="ap-consumers">
  {a.screenUsage.slice(0,2).map(({screen:s,source})=><div key={s.id}>
   <a href={screenLink(s.id)}>{s.name} →</a> <small>{source}</small>
  </div>)}
  {!a.used.length&&<small>No screen mapping confirmed</small>}
  {fields.map(([label,values])=>values.length>0&&<div key={label}><small>{label}</small> {values.slice(0,2).join(', ')}{values.length>2?' +'+(values.length-2):''}</div>)}
  {(a.used.length>2||fields.some(([,values])=>values.length>2))&&<button onClick={open} aria-label={'View all usage for '+a.identity}>View all usage →</button>}
 </div>
}

function Asset({a,active,select,integrity,usage,exact}){
 const [failed,fail]=useState(false)
 const preview=thumbnail(a,failed)
 const flags=a.issues.filter(k=>(k!=='license'||integrity)&&(k!=='duplicate'||!a.shared))
 const single=a.used.length===1&&a.used[0]
 const open=()=>select(a)
 return <div className="ap-item" data-asset-id={a.id} data-active={active}>
  <div className="ap-thumb" onErrorCapture={()=>fail(true)}>
   {preview&&!preview.startsWith('data:')?<InspectImage className="ap-preview" src={preview} title={a.identity}/>:
    <button className="ap-preview" onClick={open} aria-label={'Open details for '+a.identity}>
     {preview?<img alt="" src={preview}/>:<span>{a.type}</span>}</button>}
  </div>
  <div className="ap-description">
   {exact&&<small className="ap-match">{a===exact?'Exact ID':a.duplicates?.includes(exact.id)?'Identical content':'Related match'}</small>}
   <button className="ap-name" aria-label={a.identity} aria-expanded={active} aria-controls={active?'xp-detail':undefined} onClick={open} title={a.path}>{a.title}</button>
   <small>{[...a.usage,sizeText(a.bytes)].join(' · ')}</small>
   <ContextLinks a={a}/>
   {a.filename!==a.title&&<small className="ap-filename" title={a.path}>{a.filename}</small>}
  </div>
  <div className="ap-use">
   {usage?<Consumers a={a} open={open}/>:single?<a href={screenLink(single.id)}>{single.name} →</a>:a.used.length?
    <button onClick={open} aria-label={a.used.length+' screens · '+a.identity}>{a.used.length} screens →</button>:<small>{a.components[0]?.c.name||a.platforms[0]||(a.flags.used?'Mapped':'No screen links')}</small>}
   {!usage&&!!a.features.length&&<small>{a.features.length} {a.features.length===1?'feature':'features'}</small>}
   {!!flags.length&&<small className="ap-flags" data-alert={!!(a.missing||a.broken.length)}>{flags.map(k=>statuses[k]).join(' · ')}</small>}
   {!preview&&!a.missing&&<small>{failed?'Preview unavailable':a.media?'Preview in details':'No bundled preview'}</small>}
  </div>
 </div>
}

function Results({results,select,f,usage}){
 let left=results.limit
 return <div className="ec-results">
  {results.sections.map(({items,key,action})=>{
   if(left<=0)return null
   const shown=items.slice(0,left)
   left-=shown.length
   const identical=['review','content'].includes(f.group)&&key.startsWith('hash:')
   const title=identical?(action||'Identical content')+' · '+items[0].filename+' · '+key.slice(5,13):key
   return <div key={key} className="si-block">
    {f.group&&<h2>{title} <small>· {items.length}</small></h2>}
    <div className={results.grid?'ap-grid':'ap-list'}>
     {shown.map(a=><Asset key={a.id} {...{a,select,usage}} exact={results.exact} active={results.selected===a} integrity={results.integrity}/>)}
    </div>
   </div>
  })}
 </div>
}
export function AssetPanel({m}){
 const index=useMemo(()=>assetIndex(m),[m])
 const tool=selectedTool('Aset')
 const initial=assetDefaults(tool?.point)
 const [f,set]=useResourceFilters('as',initial)
 const root=useRef()
 const {inspect,restore}=useResourceFocus(root)
 const results=useMemo(()=>assetResults(index,f),[index,f])
 const {rows,limit,selected,integrity}=results
 const usage=tool?.point==='11'&&!integrity
 const heading=tool?.name||'Assets'
 useEffect(()=>{
  if(selected&&!history.state?.xpSpot&&!new URLSearchParams(location.search).has('xp_focus'))inspect()
 },[])
 function update(patch,keep=false){
  if(document.activeElement?.closest('.xp-applied,.ec-empty'))requestAnimationFrame(()=>root.current?.querySelector('input[type=search]')?.focus())
  if('status' in patch&&!('tab' in patch)&&f.status==='integrity')patch={tab:'integrity',...patch}
  set(keep?patch:{id:'',limit:'',...patch})
 }
 function select(a){
  set({id:a.id})
  inspect()
 }
 function close(){
  restore()
  set({id:'',limit:limit>pageSize?String(limit):f.limit})
 }
 const total=index.rows.length
 const sortOptions=sorts.filter(([key])=>key!=='size'||index.rows.some(a=>Number.isFinite(a.bytes)))
 const duplicates=results.sections.filter(g=>g.key.startsWith('hash:')&&g.items.length>1).length
 return <section className="home asset-panel xp-inventory" ref={root} data-focus="10 11 12" data-usage={usage}
  onKeyDown={e=>{if(e.key==='Escape'&&selected&&!e.defaultPrevented&&!root.current.querySelector('dialog[open]')&&!e.target.closest('dialog,select,input'))close()}}>
  <div className="xp-head"><h1>{heading}</h1>
   <details className="ap-help"><summary>Library scope</summary>
    <p>Mapped resources and recognized files in <code>.room/assets</code>. Counts reflect indexed links, not proof of runtime usage. Check all references before deleting files.</p>
   </details>
  </div>
  <PrivacySummary sharing={m.sharing} area="assets"/>
  {!total?<EmptyState className="ec-empty" title="No assets identified" href="?view=Experience" action="Open Experience">Link files in Experience or register resources to track usage.</EmptyState>:<>
   <Overview {...{results,f,update,tool}}/>
   <FilterBar {...{index,f,results,update,initial}}/>
   <div className="ap-order">
    <p role="status">{limit<rows.length?'Showing '+limit+' of '+rows.length+' matches · '+total+' total':rows.length+' of '+total+(total===1?' asset':' assets')}
     {['content','review'].includes(f.group)&&' · '+duplicates+' duplicate group'+(duplicates===1?'':'s')}</p>
    <ResourceSelect label="Sort assets" value={f.sort} options={sortOptions} empty="Project order" change={sort=>update({sort},true)}/>
    <ResourceSelect label="Group assets" value={f.group} options={groups} empty="No grouping" change={group=>update({group},true)}/>
   </div>
   {!selected&&f.id&&<p role="status">Asset not found or filtered out. <button onClick={close}>Clear selection</button></p>}
   {!rows.length?<div className="ec-empty">
    <strong>{integrity&&!results.base?'No files in this scope':integrity&&!f.status?'No integrity findings in this scope':'No matching assets'}</strong>
    <p>Check the screen and usage mappings or remove a filter.</p>
    <button onClick={()=>update({...criteria,tab:'',group:f.group==='review'?'':f.group})}>Show all assets</button>
   </div>:<div className="xp-pair ec-pair ap-pair" data-open={!!selected}>
    <Results {...{results,select,f,usage}}/>
    {selected&&<Inspector key={selected.id} a={selected} {...{index,close}}/>}
   </div>}
   {limit<rows.length&&<button className="ap-more" onClick={()=>set({limit:String(limit+pageSize)})}>Show more</button>}
  </>}
 </section>
}
