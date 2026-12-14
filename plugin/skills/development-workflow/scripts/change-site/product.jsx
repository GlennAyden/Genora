import {DomainHeader} from './studio-ui.jsx'
import React,{useState,useMemo} from 'react'
import {Guides} from './guidance.jsx'
import {Block} from './product-block.jsx'
import {definition,productAction,productAttention,reviewPrompt} from './product-model.mjs'
import {requirementsModel} from './requirements-model.mjs'
import {BackToProduct,useProductNavigation} from './product-navigation.jsx'
import './product.css'

import {Icon} from './studio-icon.jsx'
function Brief({docs,doc,section,update}){
 if(!doc)return <div className="pb-card pb-pad pb-brief">
  <h2>Start with user needs</h2>
  <p>No product document yet. Use the Codex prompt on this page to define goals, users and scope.</p>
 </div>
 const sections=doc.sections||[]
 const current=sections.find(x=>x.id&&x.id===section)||sections[0]
 const data=doc.dataBlocks||[]
 return <div className="pb-card pb-brief">
  <div className="pb-dochead">
   <h2><Icon name="book"/>{docs.length===1?(doc.title==='Product'?'Product brief':doc.title):'Product documents'}</h2>
   <a href={doc.url}>View source <Icon name="open"/></a>
  </div>
  {docs.length>1&&<select aria-label="Product documents" value={doc.url} onChange={e=>update({doc:e.target.value,section:''})}>
   {docs.map((d,i)=><option key={d.url} value={d.url}>{d.title}</option>)}
  </select>}
  {sections.length>0&&<div className="pb-parts" role="group" aria-label="Document sections">
   {sections.map((item,i)=><button key={i} aria-pressed={item===current} onClick={()=>update({section:item.id||''})}>{item.label}</button>)}
  </div>}
  <div className="pb-content">
   {current?.blocks.length?current.blocks.map((block,i)=><Block key={i} block={block}/>):<div>
    <p>{!sections.length&&data.length?'Structured data only. No narrative recorded.':'No narrative recorded in this section.'}</p>
    {!sections.length&&data.map(group=><div className="pb-data" key={group.label}>
     <b>{group.label.split(' · ')[0]}</b>
     <span>{group.counts.map(item=>item.label+' '+item.count).join(' · ')||'Open the source for details'}</span>
    </div>)}
   </div>}
  </div>
  {current?.id&&<a className="pb-source" href={doc.url+'#'+encodeURIComponent(current.id)}>View section in document <Icon name="arrow"/></a>}
 </div>
}
export function Prompt({text,items,chosen,update,baseLabel="Requirements and acceptance criteria"}){
 const [notice,setNotice]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(text);setNotice('Prompt copied.')}
  catch{setNotice('Select and copy the prompt above.')}
 }
 return <div className="pb-card pb-pad pb-prompt">
  <h2><Icon name="terminal"/>Continue in Codex</h2>
  {items.length>0&&<label>Review focus
   <select aria-label="Review focus" value={chosen?.id||''} onChange={e=>update({item:e.target.value,help:'1'})}>
    <option value="">{baseLabel}</option>
    {items.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}
   </select>
  </label>}
  <p>{text}</p>
  <button onClick={copy}><Icon name="copy"/>Copy prompt</button>
  <div role="status">{notice}</div>
 </div>
}

function List({entries}){
 if(entries.length===1)return <span>{entries[0]}</span>
 return <><ul>{entries.slice(0,4).map(x=><li key={x}>{x}</li>)}</ul>
  {entries.length>4&&<details><summary>Show {entries.length-4} more</summary>
   <ul>{entries.slice(4).map(x=><li key={x}>{x}</li>)}</ul></details>}</>
}
function Definition({info,isStructured}){
 const metrics=info.goals.filter(x=>x.metric)
 return <div className="pb-card pb-pad pb-definition">
  <h2>Product definition</h2>
  <dl>
   {info.goals.length>0&&<div><dt>Goals</dt><dd><List entries={[...new Set(info.goals.map(x=>x.name))]}/></dd></div>}
   {info.fields.filter(([,values])=>values.length).map(([label,values])=>
    <div key={label}><dt>{label}</dt><dd><List entries={values}/></dd></div>)}
   {metrics.length>0&&<div><dt>Success metrics</dt><dd>{metrics.map(x=>
    <div key={x.id}>{metrics.length>1&&<b>{x.name} · </b>}{x.metric}
     {['target','current'].map(k=>['number','string'].includes(typeof x[k])&&<small key={k}> · {k==='target'?'Target':'Current'} {x[k]}</small>)}
    </div>)}</dd></div>}
  </dl>
  {info.missing.length>0&&<p className="pb-missing">{isStructured?'Not mapped yet':'Not recorded'} · {info.missing.join(', ')}</p>}
 </div>
}
export function ManualReview({checks,warning,href,domain="Product",recheck,inReviewHref}){
 const {total,passed,unchecked,stale,issues}=checks
 return <div className="pb-card pb-pad pb-review" tabIndex={-1} id="pb-review">
  <h2><Icon name="check"/>Manual review</h2>
  {warning?<p role="status">{warning}</p>:<>
   <div className="pb-count"><strong>{total?passed+' of '+total+' passed':'No applicable checks'}</strong>
    <span>{unchecked>0&&unchecked+' not reviewed'}</span>
   </div>
   {total>0&&<progress value={passed} max={total} aria-label={domain+' checks passed'}/>}
   {inReviewHref&&checks.inReview>0&&<a href={inReviewHref}>{checks.inReview} in review</a>}
   {!!(issues.length||stale)&&<p>{!!issues.length&&issues.length+' need work'}{!!issues.length&&!!stale&&' · '}{!!stale&&(recheck?<a href={recheck}>{stale} to recheck</a>:stale+' to recheck')}</p>}
  </>}
  <a href={href}>Review this domain <Icon name="arrow"/></a>
 </div>
}

function initial(){
 const params=new URLSearchParams(location.search)
 return Object.fromEntries(['doc','section','item','help'].map(key=>[key,params.get('pb_'+key)||'']))
}
export default function Product({m,docs,checks,href,prompt}){
 const [state,setState]=useState(initial)
 const root=useProductNavigation('Product')
 const items=useMemo(()=>productAttention(m,checks),[m,checks])
 const info=useMemo(()=>definition(m),[m])
 const counts=useMemo(()=>requirementsModel(m),[m])
 const doc=docs.find(x=>x.url===state.doc)||docs[0]
 const legacy=!m.content?.features?.length&&!counts.total&&!counts.totalCriteria&&m.screens.length>0
 const manual=checks.results[m.review.domains.indexOf('Product')]
 const action=productAction(items,counts,legacy,manual)
 const chosen=items.find(x=>x.id===state.item)
 function update(patch){
  const next={...state,...patch}
  const params=new URLSearchParams({view:'Product'})
  for(const [k,v] of Object.entries(next))if(v)params.set('pb_'+k,v)
  history.replaceState(history.state,'','?'+params)
  setState(next)
 }
 function jump(e){
  if(!action.href.startsWith('#'))return
  e.preventDefault()
  const target=document.getElementById(action.href.slice(1))
  if(!target)return
  if(target.tagName==='DETAILS')target.open=true
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'nearest'})
 }
 return <section ref={root} className="product-brief" aria-labelledby="pb-title">
  <BackToProduct/>
  <DomainHeader number={1} title="Product" id="pb-title" description={info.description} actions={<a className="primary pb-action" href={action.href} onClick={jump}>{action.label} <Icon name="arrow"/></a>}/>
  {((state.doc&&doc?.url!==state.doc)||(state.item&&!chosen)||(state.section&&!doc?.sections?.some(x=>x.id===state.section)))&&
   <div role="status" className="pb-warning">Part of this link is no longer available. Showing the available product brief. <button onClick={()=>update({doc:'',section:'',item:''})}>Reset selection</button></div>}
  <div className="pb-layout" data-attention={!!items.length}>
   <Definition info={info} isStructured={m.schemaVersion===1}/>
   <AttentionList items={items}/>
   <div className="pb-card pb-pad pb-requirements">
    <h2><Icon name="grid"/>{legacy?'Screen inventory':'Requirements'}</h2>
    {legacy?<a href="?view=Requirements">View criteria for {m.screens.length} {m.screens.length===1?'screen':'screens'} →</a>:<>
     <div className="pb-links">
      <a href="?view=Requirements">{counts.total} {counts.total===1?'requirement':'requirements'} →</a>
      {counts.withoutCriteria>0&&<a href="?view=Requirements&rq_gap=missing">{counts.withoutCriteria} without criteria →</a>}
      {counts.totalCriteria>0&&<a href="?view=Requirements&rq_gap=verified">{counts.verified} / {counts.totalCriteria} {counts.totalCriteria===1?'criterion':'criteria'} verified →</a>}
      {counts.unverified>0&&<a href="?view=Requirements&rq_gap=unverified">{counts.unverified} unverified →</a>}
     </div>
     {!counts.totalCriteria&&<p>No acceptance criteria recorded.</p>}
    </>}
   </div>
   <ManualReview checks={manual} warning={checks.warning} href={href}/>
   <Brief docs={docs} doc={doc} section={state.section} update={update}/>
   <details className="pb-help" id="pb-help" tabIndex={-1} open={!!state.help}
    onToggle={e=>{if(e.currentTarget.open!==!!state.help)update({help:e.currentTarget.open?'1':''})}}>
    <summary>Guides and Codex prompt</summary>
    <Prompt key={[chosen?.id,doc?.url].join('|')} text={m.schemaVersion===1&&!chosen?prompt:reviewPrompt(chosen,doc,m.requirements||[],prompt)} baseLabel={m.schemaVersion===1&&!m.content?.features?.length?'Product brief and first feature':undefined} items={items} chosen={chosen} update={update}/>
    <Guides m={m} domain="Product"/>
   </details>
  </div>
 </section>
}

export function AttentionList({items}){
 return !!items.length&&<div className="pb-card pb-pad pb-attention" id="pb-attention" tabIndex={-1}>
    <h2>Needs attention <span>{items.length}</span></h2>
    {items.map(x=><a key={x.id} href={x.href}><span>{x.title}</span><b>{x.action} →</b></a>)}
   </div>
}
