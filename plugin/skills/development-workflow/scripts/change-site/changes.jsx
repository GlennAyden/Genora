import {RouteNotice} from './studio-ui.jsx'
import {TaskSteps} from './task-steps.jsx'
import {TaskLinks} from './task-trace.jsx'
import {milestoneURL} from './task-trace.mjs'
import {testLink,recordURL,focusTestRecord,focusTestSection,restoreTestOrigin} from './record-links.mjs'
import React,{useLayoutEffect,useState} from 'react'
import {Block} from './product-block.jsx'
import {TestingReview,targetLabel} from './project-panels.jsx'
import {records} from './product-data.mjs'
import {statusLabel} from './ui-status.mjs'
import {outcome} from './feature-results.jsx'
import {List,Progress,dateText} from './change-list.jsx'
import {Impact} from './change-impact.jsx'
import {changeRows,changeURL,filters,sections,sectionPresence} from './change-model.mjs'
import './changes.css'

const str=x=>typeof x==='string'?x:''
function Sources({g}){
 if(!g.sources.length)return null
 return <div className="ch-sources"><h3>Source documents</h3>
  {g.sources.map(d=><a className="ch-doc" href={d.url} key={d.id}>{d.file} ↗</a>)}
 </div>
}
function Issues({m,g,url}){
 const cases=records(m.cases)
 const failed=g.runs.filter(r=>['failed','blocked','unverified'].includes(r.result))
 return <article className={g.flags.attention?'ch-attention':''}>
  <h3>{g.flags.attention?'Needs attention':'Validation'} · {g.validation}</h3>
  {failed.map((r,i)=><div key={i}><b>{targetLabel(m,r)} · {outcome([r])}</b>
   <p>{r.caseId} · {cases.get(r.caseId)?.name}</p>
   {r.runId&&<a href={testLink('run',r.runId,url('validation'))}>Inspect run {r.runId} →</a>}</div>)}
  {g.open.map(f=><a key={f.id} href={testLink('finding',f.id,url('validation'))}>{[f.id,f.severity,f.name].filter(Boolean).join(' · ')} →</a>)}
  {g.blocked.map(t=><a key={t.id} href={recordURL('tasks',t.id)}>Blocked · {t.id} →</a>)}
  {!failed.length&&<a href={url('validation')}>View tests and evidence →</a>}
 </article>
}
function Overview({m,g,url}){
 const task=g.work.find(t=>!['Cancelled','Done','Blocked'].includes(t.status))
 const problem=g.parts.find(p=>p.section==='proposal'&&/^(masalah|problem)/i.test(p.title))?.blocks.find(b=>b.type==='text')?.text
 const summary=problem||g.summary
 const counts=[['targets','targets'],['screens','screens'],['endpoints','APIs'],['code','files']].filter(([k])=>g.scope[k]?.length)
 const review=g.parts.some(p=>p.section==='review')
 return <>
  {summary&&!g.parts.some(p=>p.section==='overview'&&p.blocks.some(b=>b.text===summary))&&<p className="ch-lead">{summary}</p>}
  <div className="ch-cards">
   <Issues {...{m,g,url}}/>
   {review&&<article><h3>Review decision</h3><p>{g.decision||(g.decisions.length?'Multiple decisions recorded. Check the review.':'No explicit decision recorded.')}</p><a href={url('review')}>Open review →</a></article>}
   <article><h3>Scope</h3>
    {g.affected.map(f=><a key={f.id} href={recordURL('features',f.id)}>{f.id} · {f.name} →</a>)}
    <p>{counts.map(([k,label])=>g.scope[k].length+' '+(g.scope[k].length===1?label.slice(0,-1):label)).join(' · ')||g.scope.domains.join(' · ')||'Scope not mapped'}</p>
    <a href={url('impact')}>View impact →</a>
   </article>
   <article><h3>Implementation</h3><Progress g={g}/>
    {task&&<a href={recordURL('tasks',task.id)}>{task.id} · {task.name} →</a>}
    <a href={url('implementation')}>View tasks →</a>
   </article>
  </div>
  <Sources g={g}/>
 </>
}
function Implementation({m,g}){
 return <>{!!g.work.length&&<Progress g={g}/>}
 {g.work.map(t=><div className="ch-group" key={t.id}>
  <small><a href={recordURL('tasks',t.id)}>{t.id} →</a> · {statusLabel(t.status)}{t.milestone&&<> · <a href={milestoneURL(t)}>Roadmap · {t.milestone}</a></>}</small><h3>{t.name}</h3>
  {t.depends?.length>0&&<p>Prerequisites · {t.depends.map(id=><a key={id} href={recordURL('tasks',id)}>{id} ↗ </a>)}</p>}
  <TaskSteps task={t}/>
  <TaskLinks m={m} task={t}/>
 </div>)}</>
}
function Timeline({m,g}){
 const events=records(m.events)
 const releases=(m.releases||[]).filter(r=>g.scope.releases.includes(r.id))
 return <div className="ch-timeline">
  {g.events.map(id=>events.get(id)).filter(Boolean).map(e=><div className="ch-point" id={'event-'+e.id} tabIndex={-1} key={e.id}>
   <small><time dateTime={e.at} title={e.at}>{dateText(e.at)}</time> · {g.lastEvent?.id===e.id?'Latest event':'Earlier event'} {e.id}{e.version&&' · Version '+e.version}{e.revision&&' · Revision '+e.revision}</small>
   <h3>{e.name}</h3>{e.reason&&<p>{e.reason}</p>}
   <p>{[e.fromStage,e.toStage].filter(Boolean).map(statusLabel).join(' → ')||statusLabel(e.status)}</p>
   {!!e.affectedIds?.length&&<div className="ch-meta">{e.affectedIds.map(id=><a key={id} href={recordURL(m.content.registry?.entries?.find(x=>x.id===id)?.type,id,m)}>{id}</a>)}</div>}
  </div>)}
  {!!g.history.length&&<h3>Recorded notes</h3>}
  {g.history.map(i=><div className="ch-point" key={i}>{m.history[i]}</div>)}
  {!!releases.length&&<h3>Linked releases</h3>}
  {releases.map(r=><div className="ch-point" key={r.id}><small>{r.id} · {r.environment}</small><h3>{r.name} {str(r.version)}</h3>{statusLabel(r.status)}</div>)}
 </div>
}
function Diagram({doc,number}){
 const [failed,setFailed]=useState(false)
 function loaded({currentTarget:frame}){
  const figure=frame.contentDocument?.getElementById('diagram-'+number)
  setFailed(!figure?.matches('figure.diagram'))
 }
 return <div className="ch-diagram">
  {failed?<p role="status">Diagram preview unavailable. Open the source below.</p>:
   <iframe title={doc.file+' · Diagram '+number} loading="lazy" allowFullScreen src={doc.url+'?figure='+number} onLoad={loaded} onError={()=>setFailed(true)}/>}
  <a href={doc.url+'#diagram-'+number}>Open diagram {number} ↗</a>
 </div>
}
function Parts({g,parts,compact=false}){
 return g.sources.map(d=>{
  const group=parts.filter(p=>p.docId===d.id)
  if(!group.length)return null
  return <div key={d.id} className="ch-group">
   {!compact&&<a className="ch-source" href={d.url}>{d.file} ↗</a>}
   {group.map((p,i)=><div key={i}>
    {p.planned&&<small>Planned steps</small>}
    {p.anchor?<h3><a href={d.url+'#'+encodeURIComponent(p.anchor)}>{p.title} ↗</a></h3>:
     p.title!==g.title&&p.title!==d.file&&<h3>{p.title}</h3>}
    {p.blocks.map((b,j)=>b.type==='diagram'?<Diagram key={d.url+":"+b.number} doc={d} number={b.number}/>:<Block key={j} block={b}/>)}
   </div>)}
  </div>
 })
}
function Panel({m,g,current,url}){
 const [missing,report]=useState('')
 const [key,,subtitle]=current
 const parts=g.parts.filter(p=>p.section===key)
 const Component={overview:Overview,impact:Impact,implementation:Implementation,validation:TestingReview,history:Timeline}[key]
 const scope=g.scope
 const populated=sectionPresence(g)
 useLayoutEffect(()=>{
  if(key==='history'&&location.hash.startsWith('#event-')){
   let id
   try{id=decodeURIComponent(location.hash.slice(1))}catch{return}
   const frame=requestAnimationFrame(()=>{
    const el=document.getElementById(id)
    el?.focus({preventScroll:true})
    el?.scrollIntoView({block:'center'})
   })
   return ()=>cancelAnimationFrame(frame)
  }
  if(key!=='validation')return
  // The viewer mounts after the initial URL fragment may already have been resolved.
  let frame
  const jump=()=>{
   cancelAnimationFrame(frame)
   frame=requestAnimationFrame(()=>{
    const viewer=document.querySelector('.tc-review')
    if(restoreTestOrigin()){report('');return}
    const hash=location.hash
    if(/^#(run|case|finding)-/.test(hash)){
     report(viewer&&focusTestRecord(hash,viewer)?'':hash.slice(1))
    }else{
     report(focusTestSection(hash)===false?hash.slice(1):'')
    }
   })
  }
  jump()
  window.addEventListener('popstate',jump)
  window.addEventListener('hashchange',jump)
  return ()=>{cancelAnimationFrame(frame);window.removeEventListener('popstate',jump);window.removeEventListener('hashchange',jump)}
 },[key])
 return <div className="ch-sheet ch-pad ch-panel" id="detail" aria-labelledby="ch-title">
  <div className="ch-top"><h2 id="ch-title">{subtitle}</h2>
   {key==='plan'&&g.parts.some(p=>p.planned)&&<a href={url('implementation')}>Planned steps and progress →</a>}
   {['validation','review'].includes(key)&&<a href={key==='review'?url('validation'):'#evidence'}>Linked tests · {scope.cases.length} · {g.validation} →</a>}
  </div>
  {key==='validation'&&missing&&<RouteNotice href={'?view=Testing#'+encodeURIComponent(missing)} action="Look in all tests →">Test record not found in this change · {missing}</RouteNotice>}
  {Component&&<Component {...{m,g,url}}/>}
  {key==='validation'&&<p id="sources"><a href="?view=Testing#sources">Project source changes →</a></p>}
  <Parts {...{g,parts}}/>
  {!parts.length&&!populated[key]&&<p className="ch-empty">No data for this section yet.</p>}
 </div>
}
function Compact({m,g,url}){
 return <div className="ch-sheet ch-pad ch-panel">
  <Parts g={g} parts={g.parts} compact/>
  <div className="ch-meta"><Progress g={g}/><a href={url('validation')}>{g.validation} →</a></div>
  {g.flags.attention&&<Issues {...{m,g,url}}/>}
  <Sources g={g}/>
  <a className="ch-expand" href={url('overview')}>Show all sections +</a>
 </div>
}
export function Changes({m}){
 const data=m.content.changePages,params=new URLSearchParams(location.search)
 const id=params.get('change')
 if(!id)return <List m={m} items={changeRows(m,data.items)} unassigned={data.unassigned} params={params}/>
 const [g]=changeRows(m,data.items.filter(x=>x.id===id))
 const state=filters(params),focus=params.get('ch_focus'),y=params.get('ch_y')
 const url=section=>changeURL(state,id,section,focus,y)
 const back=changeURL(state,null,null,focus,y)
 if(!g)return <section className="ch-page"><h1>Change not found</h1><RouteNotice href={back} action="← All changes">Change unavailable · {id}</RouteNotice></section>
 const index=Math.max(0,sections.findIndex(([key])=>key===params.get('section')))
 const here=sections[index]
 const compact=g.compact&&!params.has('section')
 return <section className="ch-page ft-content">
  <div className="ch-meta"><a className="ch-back" href={back}>← All changes</a><a href="?view=Memory">Project memory →</a></div>
  <div className="ch-heading"><small>{[g.id,g.type,g.scale&&'Scale · '+g.scale,g.status||'Status not recorded',g.priority,dateText(g.at),g.version].filter(Boolean).join('  /  ')}</small><h1>{g.title}</h1></div>
  {!!g.ambiguous?.length&&<details><summary>Review uncertain links · {g.ambiguous.length}</summary>
   <p>Confirm by listing the intended IDs individually in the source document. Uncertain ranges do not add progress.</p>
   <ul>{g.ambiguous.map(({docId,text,candidates},i)=><li key={i}>{m.docs.find(d=>d.id===docId)?.title||docId} · {text} · {candidates.join(', ')||'No exact matches'}</li>)}</ul>
  </details>}
  {params.has('section')&&params.get('section')!==here[0]&&<p role="status">Section not found · {params.get('section')}. Showing Overview. <a href={url('overview')}>Open Overview</a></p>}
  {compact?<Compact {...{m,g,url}}/>:<>
   <nav aria-label="Change sections" className="ch-nav">
    {sections.map(([key,name])=><a key={key} aria-current={here[0]===key?'page':undefined} href={url(key)}>{name}</a>)}
   </nav>
   <Panel m={m} g={g} current={here} url={url}/>
   <div className="ch-footer">
    {index>0&&<a href={url(sections[index-1][0])}>← {sections[index-1][1]}</a>}
    {index<sections.length-1&&<a href={url(sections[index+1][0])}>{sections[index+1][1]} →</a>}
   </div>
  </>}
 </section>
}
