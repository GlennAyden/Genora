import React,{useState} from 'react'
import {views,names,named} from './canvas-model.mjs'
import {captureLabel,coverageChecks,screenLink} from './experience-model.mjs'
import {statusLabel} from './ui-labels.mjs'
import {previewOf,pageSize} from './screen-list.mjs'

export function Preview({a,view,large=false}){
 const preview=previewOf(a,view)
 const [broken,fail]=useState(null)
 const show=preview&&broken!==preview.image
 return <span className={'si-preview'+(large?' si-large':'')}>
  {show?<img loading={large&&view?'eager':'lazy'} decoding="async" src={preview.image} onError={()=>fail(preview.image)} alt={a.name+' · '+preview.label}/>:<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m4 16 5-5 4 4 3-3 5 5"/><circle cx="16" cy="9" r="1"/></svg>}
  {large&&<small>{show?preview.label:preview?'Image unavailable':'No preview'}</small>}
 </span>
}
const columns=['Screen / Platform','Feature','Design','Implementation','Visual review','Canvas']
function Record({m,a,active,open,onSelect,url,grid}){
 const label=[a.name,a.platformId&&named(m.targets,a.platformId),a.id].filter(Boolean).join(' · ')
 const count=views(a).filter(x=>x.actual).length
 const capture=captureLabel(a)
 const design=statusLabel(a.designStatus||a.designPhase||'—')
 const status=statusLabel(a.status||'Perlu definisi')
 const review=coverageChecks.verified(a)?'Verified':'Unverified'
 const feature=names(m.features,a.featureIds)||'—'
 const Row=grid?'article':'tr',Cell=grid?'div':'td',Head=grid?'div':'th'
 const textId=React.useId()
 return <Row className="xp-record" data-active={active&&open} onClick={e=>{
  if(!e.target.closest('a,button')&&!window.getSelection()?.toString())onSelect(a)
 }}>
  <Head scope={grid?undefined:'row'}>
   <button className="xp-select" aria-label={'Screen details · '+label} aria-describedby={textId}
    aria-expanded={active&&open} aria-current={active} aria-controls={active&&open?'xp-detail':undefined} onClick={()=>onSelect(a)}>
    <Preview a={a} large={grid}/>
    <span><strong>{a.name}</strong><small>{[a.platformId&&named(m.targets,a.platformId),a.id,a.roles?.join(' / ')].filter(Boolean).join(' · ')}</small></span>
   </button>
   <span hidden id={textId}>Feature {feature}. Design {design}. Implementation {status}. {capture}. Visual review {review}.</span>
  </Head>
  <Cell data-label="Feature">{feature}</Cell>
  <Cell data-label="Design">{design}</Cell>
  <Cell data-label="Implementation">{status}<small>{capture}{count>0&&' · '+count+'/'+views(a).length}</small></Cell>
  <Cell data-label="Visual review"><span className="si-review" data-ok={review==='Verified'}>{review}</span></Cell>
  <Cell data-label="Canvas"><a className="ps-item xp-open" aria-label={'Open Wireflow · '+label} href={url}>Wireflow →</a></Cell>
 </Row>
}
export function Results({m,entries,selected,open,state,onSelect,variant}){
 const grid=state.layout==='grid'
 const page=Math.floor(entries.findIndex(x=>x.screen===selected)/pageSize)
 const start=page*pageSize,end=Math.min(entries.length,start+pageSize)
 const groups=new Map()
 for(const {group,screen} of entries.slice(start,end)){
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(screen)
 }
 function jump(i){
  onSelect(entries[i].screen,true)
 }
 return <div className="xp-table">
  {entries.length>pageSize&&<nav aria-label="Screen pages" className="si-pages">
   <button disabled={!start} onClick={()=>jump(start-pageSize)}>Previous</button>
   <span>{start+1}–{end} of {entries.length}</span>
   <button disabled={end===entries.length} onClick={()=>jump(end)}>Next</button>
  </nav>}
  {[...groups].map(([group,items])=>{
   const rows=items.map(a=><Record key={a.id} {...{m,a,grid,open,onSelect}} active={a===selected} url={screenLink('Wireflow',a.id,variant(a))}/>)
   return <div key={group.key} className="si-block">
    {state.group&&<h2>{group.label} <small>{group.items.length}</small></h2>}
    {grid?<div className="si-grid">{rows}</div>:
     <table aria-label={state.group?group.label:'Screen inventory'}>
      <thead><tr>{columns.map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead>
      <tbody>{rows}</tbody>
     </table>}
   </div>
  })}
 </div>
}
