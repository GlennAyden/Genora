import {DomainHeader} from './studio-ui.jsx'
import {useViewState} from './view-state.jsx'
import React,{useMemo} from 'react'
import {attention} from './overview-attention.mjs'
import {ManualReview,Prompt,AttentionList} from './product.jsx'
import {Guides} from './guidance.jsx'
import {journeys,coverageChecks,screenLink,screenMetrics} from './experience-model.mjs'
import {unique} from './canvas-model.mjs'
import {statusLabel} from './ui-labels.mjs'
import './experience.css'

const screens=(key,value)=>screenLink('ScreenMap','',{['xp_'+key]:value})
function FlowList({data}){
 const {flows,transitions,unmapped}=data
 return <div className="pb-card pb-pad xp-flows">
  <div className="xp-head"><h2>User journeys</h2><a href="?view=UserFlow">Open user flow →</a></div>
  <div className="xp-stats">
   <span><b>{flows.length}</b> {flows.length===1?'Defined flow':'Defined flows'}</span>
   <span><b>{transitions.length}</b> {transitions.length===1?'Detected transition':'Detected transitions'}</span>
   <a href={screens('gap','unmapped')}><b>{unmapped.length}</b> Outside defined flows</a>
  </div>
  {!flows.length&&<p>{transitions.length?'Screen actions connect these screens. No named journeys have been recorded.':'No named journeys recorded yet.'}</p>}
  {flows.map(f=><div className="xp-journey" key={f.id}>
   <div className="xp-head"><strong>{f.name||f.id}</strong><small>{[f.role,f.incomplete&&'Review mapping'].filter(Boolean).join(' · ')}</small></div>
   {f.start&&<p>Starts at {f.start.name}</p>}
   {f.steps.length>0&&<ol>{f.steps.map((t,i)=><li key={i}>{t?<>{t.from.name}<span>{t.action.label} →</span>{t.to?.name||'Unknown destination'}</>:f.actionIds[i]+' · Action not found'}</li>)}</ol>}
   <div className="xp-links">{['Wireflow','Prototype'].map(view=><a key={view} href={screenLink(view,f.start?.id,{flow:f.id,role:f.role})}>{view} →</a>)}</div>
  </div>)}
  {flows.some(x=>x.incomplete)&&<p>Review mapping flags missing or unreachable steps. It does not establish whether a journey is complete.</p>}
  {!flows.length&&transitions.slice(0,4).map(({from,to,action},i)=><a className="xp-edge" key={i} href={screenLink('UserFlow',from.id)}>{from.name} · {action.label} → {to.name}</a>)}
 </div>
}

export default function Experience({m,checks,docs,href,prompt}){
 const data=useMemo(()=>journeys(m),[m])
 const items=attention(m,checks).filter(x=>x.domain==='Experience')
 const [item,setItem]=useViewState('xp_prompt')
 const all=m.screens,phases=unique(all.map(x=>x.designPhase))
 const choices=[...data.flows,...all].map(a=>({id:a.id,title:a.name||a.id}))
 const chosen=choices.find(c=>c.id===item)
 const title=m.title||'Experience'
 const first=items[0]
 const cta=first?{href:'#pb-attention',title:'Review '+items.length+(items.length===1?' finding':' findings')}:all.length?
   {href:data.flows.length?'?view=Wireflow&flow='+encodeURIComponent(data.flows[0].id):'?view=ScreenMap',title:data.flows.length?'Explore journey':'Browse screens'}:
   {href:'#xp-guide',title:'Map the first screen'}
 return <section className="product-brief xp-home">
  <DomainHeader number={2} title="Experience" description={[title,...(m.targets||[]).map(t=>t.name)].filter(Boolean).join(' · ')} actions={<a className="primary pb-action" href={cta.href} onClick={e=>{
    if(first){
     e.preventDefault()
     const card=document.getElementById('pb-attention')
     card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'})
    }
    if(!all.length&&!first)document.getElementById('xp-guide').open=true}}>{cta.title} →</a>}/>
  <div className="xp-layout">
   <div className="xp-col">
    <AttentionList items={items}/>
    <div className="pb-card pb-pad">
     <div className="xp-head"><h2>Screen coverage</h2><a href="?view=ScreenMap">{all.length} {all.length===1?'screen':'screens'} →</a></div>
     {!all.length?<p>No screens mapped yet.</p>:<div className="xp-coverage">{screenMetrics.map(({key,label,gap,description})=>{
      const n=all.filter(coverageChecks[key]).length
      const pending=all.length-n,unit=pending===1?'screen':'screens'
      return <div key={key}>
       <a className="xp-metric" href={screens('gap',key)}><span>{label}</span><strong>{n} <small>/ {all.length}</small></strong><progress max={all.length} value={n} aria-hidden="true"/></a>
       {pending>0&&<a className="xp-gap" href={screens('gap',gap)}>View {pending} {description?unit+' '+description:'unverified '+unit} →</a>}
      </div>
     })}</div>}
     <p className="xp-note">Counts use recorded evidence. A capture alone does not verify an implementation.</p>
    </div>
    <FlowList data={data}/>
   </div>
   <div className="xp-col">
    <div className="pb-card pb-pad">
     <div className="xp-head"><h2>Design progress</h2><a href="?view=Design">Design →</a></div>
     {phases.map(phase=><a key={phase} className="xp-row" href={screens('phase',phase)}><span>{statusLabel(phase)}</span><b>{all.filter(x=>x.designPhase===phase).length} →</b></a>)}
     {!phases.length&&<p>No design phases recorded.</p>}
     <div className="xp-links"><a href="?view=Prototype">Prototype →</a><a href="?view=Sitemap">Sitemap →</a><a href="?view=Wireflow">Wireflow →</a></div>
    </div>
    <div className="pb-card pb-pad">
     <h2>Resources</h2>
     <a className="xp-row" href="?view=Catalog">Catalog <b>{m.components?.length||0} {m.components?.length===1?'component':'components'} →</b></a>
     <a className="xp-row" href="?view=Assets">Asset library <b>Browse →</b></a>
    </div>
    <ManualReview domain="Experience" checks={checks.results[1]} warning={checks.warning} href={href}/>
   </div>
  </div>
  <details open={!!chosen} id="xp-guide" className="pb-help">
   <summary>Documents, guides and Codex prompt</summary>
   {docs.map(d=><p key={d.url}><a href={d.url}>View source · {d.title} →</a></p>)}
   {!docs.length&&<p>No Experience documents in this version.</p>}
   <Prompt text={chosen?'Review '+chosen.id+' ('+chosen.title+'). Trace the mapped journey, states, variants and missing evidence for this selection. Preserve unrelated screens and the source language.':prompt} baseLabel="All user journeys" items={choices} chosen={chosen} update={x=>setItem(x.item)}/>
   <Guides m={m} domain="Experience"/>
  </details>
 </section>
}
