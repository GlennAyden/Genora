import {domainGuidance} from './domain-guidance.mjs'
import {RuntimePanel} from './runtime-panel.jsx'
import {reviewLink} from './navigation.mjs'
import {runtimeLink} from './record-links.mjs'
import {Time} from './studio-time.jsx'
import React from 'react'
import {overview} from './overview-model.mjs'
import {attentionPage} from './overview-attention.mjs'
import {profileText} from './product-domains.jsx'
import './overview.css'

const drawings=[
 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
 'M4 6l2 2 4-4 M13 6h7 M4 16l2 2 4-4 M13 16h7',
 'M12 3a9 9 0 1 0 .01 0 M12 7v6 M12 16v1',
 'M12 3l8 3v6q-1 6-8 9-7-3-8-9V6z M8 12l3 3 5-6'
]
const tone=value=>['Blocked','High','Critical','Failed','Issue','failed','Not ready'].includes(value)?'risk':
 ['Verified','Evidence verified','Checks passed','passed','Met','Done'].includes(value)?'good':
 ['Incomplete','Pending','Review','Needs review','Needs verification','Unverified','Not assessed'].includes(value)?'review':'neutral'
export function Tag({value}){
 return value?<span className="ov-tag" data-tone={tone(value)}>{value}</span>:null
}
export function Panel({title,href,action,children,label}){
 return <section className="ov-panel" aria-label={title}>
  <div className="ov-heading"><h2>{title}</h2>{label}{href&&<a href={href}>{action} →</a>}</div>
  {children}
 </section>
}
function Identity({m,data:d}){
 const targets=(m.targets||[]).map(t=>t.name||t.platform||t.id)
 const about=[...new Set([m.description,m.scope].filter(x=>typeof x==='string'&&x.trim()))]
 return <div className="ov-identity" role="group" aria-label="Project identity">
  <div><div className="ov-name"><h1 lang={m.contentLanguage}>{m.title}</h1><Tag value={m.stage}/></div>
   {about.map(text=><p key={text} lang={m.contentLanguage}>{text}</p>)}
   <div className="ov-meta">{[targets.join(' · ')||profileText(m),d.technologies.join(' · ')].filter(Boolean).map(text=><span key={text}>{text}</span>)}
    <a href="?workspace=overview">Workspace</a>
    <a href="?view=Documents">{m.docs?.length||0} {m.docs?.length===1?'document':'documents'}</a>
    {m.content.sourceScope&&<a href="?view=Health#source-scope">Source scope{m.content.sourceScope.git?.untracked||m.content.sourceScope.git?.deleted?' · Check Git':''}</a>}
   </div>
  </div>
  {(!d.setup||d.version||d.updated)&&<div className="ov-stamp">
   <span>Project version <b>{d.version||'Not recorded'}</b></span>
   {d.updated?<span>Last updated <Time at={d.updated}/></span>:d.recent[0]?.at?<span>Last activity <Time at={d.recent[0].at}/></span>:<span>Update time not recorded</span>}
  </div>}
 </div>
}
function Snapshot({metrics}){
 return <div role="group" aria-label="Project snapshot" className="ov-metrics">
  {metrics.map(([label,value,detail,href],i)=><a key={label} href={href} data-metric={i}>
   <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={drawings[i]}/></svg>
   <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
  </a>)}
 </div>
}
function Focus({focus}){
 return <Panel title="Current focus" href="?view=Changes" action="All changes">
  {focus.map((x,i)=><div className="ov-work" key={x.id||i}>
   <div className="ov-line"><span>{x.id}</span><Tag value={x.status}/></div>
   <h3>{x.name}</h3>
   {!!x.total&&<progress aria-label={'Tasks for '+x.name} value={x.done} max={x.total}/>}
   <div className="ov-line"><span>{[x.total?x.done+' of '+x.total+' tasks complete':null,x.dependencies?x.dependencies+' pending prerequisite'+(x.dependencies===1?'':'s'):null,x.blocked?x.blocked+' blocked':null].filter(Boolean).join(' · ')}</span>
    <a href={x.href}>{x.href.startsWith('?view=Changes')?'Open change':x.href.startsWith('?view=Design')?'Review design':x.href.startsWith('?view=Testing')?'Inspect finding':'Open tasks'} →</a>
   </div>
  </div>)}
  {!focus.length&&<p>No active changes or tasks recorded.</p>}
 </Panel>
}
const alertIcons={
 next:'m9 6 6 6-6 6',back:'m15 6-6 6 6 6',pulse:'M2 12h5l3-8 4 16 3-8h5',arrow:'M4 12h16m-6-6 6 6-6 6',
 alert:'M12 8v4m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 clock:'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 history:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
 file:'M6 2h8l5 5v15H5V2h1m8 0v6h5M9 12h6m-6 4h4',
 layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
 box:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10'
}
function AlertIcon({name,size=16}){
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={alertIcons[name]}/></svg>
}
function AlertRow({item,lang}){
 const {title,priority,domain,action,href}=item
 const icon=domain==='Health'?'box':domain==='Experience'?'layers':action==='Open source'?'file':'alert'
 return <a className="ov-alert" href={href} data-priority={priority}>
  <span className="ov-alert-icon"><AlertIcon name={item.icon||icon} size={19}/></span>
  <div><b lang={lang} title={item.shortTitle?title:undefined}>{item.shortTitle||title}</b>
   <small><strong>{priority}</strong><span>{domain}</span><span>{action}</span></small>
  </div>
  <AlertIcon name="next"/>
 </a>
}
function Attention({data:d,lang}){
 const [requested,setPage]=React.useState(1)
 const {page,pages,total,first,last,items,counts}=attentionPage(d.queue,requested)
 const pager=pages>1&&<div className="ov-pager" role="group" aria-label="Needs attention pages">
  <button type="button" aria-label="Previous attention page" disabled={page===1} onClick={()=>setPage(page-1)}><AlertIcon name="back"/></button>
  <span>{page} / {pages}</span>
  <button type="button" aria-label="Next attention page" disabled={page===pages} onClick={()=>setPage(page+1)}><AlertIcon name="next"/></button>
 </div>
 return <Panel title="Needs attention" label={pager}>
  {total>0?<div className="ov-alert-summary">
   <span role="status" aria-atomic="true">{pages>1?'Showing '+first+'–'+last+' of ':''}{total} {total===1?'item':'items'}</span>
   <div>{[...counts].map(([priority,n])=><span key={priority} data-priority={priority}>
    <AlertIcon name={priority==='Pending'?'clock':'alert'} size={14}/>{n} {priority.toLowerCase()}
   </span>)}</div>
  </div>:<p>{d.counts.unknown?'Some checks lack evidence.':'No outstanding items in the available checks.'}</p>}
  {items.map(item=><AlertRow key={item.id} item={item} lang={lang}/>)}
  <div className="ov-health">
   <a href="?view=Health"><AlertIcon name="pulse" size={17}/>Health<AlertIcon name="arrow" size={14}/></a>
   <div><a href="?view=Health&level=review" aria-label={d.counts.review+' health checks to review'}><b>{d.counts.review}</b> to review</a>
    <a href="?view=Health&level=unknown" aria-label={d.counts.unknown+' unknown health checks'}><b>{d.counts.unknown}</b> unknown</a></div>
  </div>
 </Panel>
}
function Domains({domains}){
 return <Panel title="Domain status" href={reviewLink()} action="Review">
  <div className="ov-domain ov-legend"><span>Domain</span><span>Status</span><span>Attention</span><span>Checks passed</span></div>
  {domains.map(d=><a key={d.name} href={d.href} className="ov-domain"><b>{d.name}</b><Tag value={d.status}/>
   <span aria-label={d.count+(d.count===1?' item':' items')+' needing attention'}>{d.count||'—'}</span>
   <span aria-label={d.total?d.passed+' of '+d.total+' applicable checks passed':'No applicable checks'}>{d.total?d.passed+' / '+d.total:'N/A'}</span>
  </a>)}
 </Panel>
}
export function Readiness({data:d}){
 const empty=d.state==='Not assessed'&&!d.platforms.length&&d.distributionState==='Not assessed'
 const gates=[...d.gates,{label:'Distribution evidence',status:d.distributionState,href:'?view=Technical&point=33'}]
 const blocked=gates.filter(g=>g.status==='Blocked')
 const rest=gates.filter(g=>g.status!=='Blocked')
 const platforms=[...d.platforms].sort((a,b)=>Number(b.state==='Blocked')-Number(a.state==='Blocked'))
 const gate=x=><a className="ov-line ov-gate" key={x.label} href={x.href}>
  <span>{x.label}{x.reason&&<small>{x.reason}</small>}{x.href==='?view=Tasks'&&<small>Roadmap and tasks</small>}</span>
  <span data-tone={tone(x.status)}>{x.status} →</span>
 </a>
 return <Panel title="Release readiness" label={<Tag value={d.state}/>}>
  <div className="rl-checks">
   <small>Project-wide · All required targets</small>
   {empty?<p>Readiness requires mapped tasks and current validation evidence. <a href="?view=Validation">View validation →</a></p>:<>
    {blocked.length>0&&<><h3>Resolve first</h3>{blocked.map(gate)}</>}
    {platforms.length>0&&<h3>Platform checks</h3>}
    {platforms.map(t=><a key={t.id} className="ov-target" href={runtimeLink(t.id)}>
     <div className="ov-line"><b>{t.name}</b><Tag value={t.state}/></div>
     <small>{t.total?t.passed+' / '+t.total+' required test results passed':'No required test results mapped'}</small>
     {t.evidence.map(e=><small key={e.id}>{[e.id,e.env,e.status,e.level==='verified'?'Distribution verified':'Distribution unverified'].filter(Boolean).join(' · ')}</small>)}
    </a>)}
    <h3>Quality gates</h3>{rest.map(gate)}
   </>}
  </div>
 </Panel>
}
function Activity({recent}){
 return <Panel title="Recent activity" href="?view=Memory&point=19&mm_events=all" action="Project history">
  {recent.map((x,i)=><a key={i} className="ov-event" href={x.href}><Time at={x.at}/><span>{x.name}</span><Tag value={x.status}/></a>)}
  {!recent.length&&<p>No recorded activity yet.</p>}
 </Panel>
}
function NextActions({actions}){
 return <Panel title="Recommended next actions">
  <ol>{actions.map(x=><li key={x.href}><a href={x.href}>{x.label} →</a></li>)}</ol>
 </Panel>
}
function Start({m,data:d}){
 const [step]=d.focus
 return <div className="ov-start">
  <section className="ov-intro" aria-label="Current focus">
   <div><small>Getting started</small><h2>{step.name}</h2><p>{step.detail}</p></div>
   <a className="ov-continue" href={step.href}>{step.action} →</a>
  </section>
  <Panel title="Project domains" href="?view=Documents" action="Documents">
   <div className="ov-start-list">{d.domains.map(domain=>
    <a key={domain.name} href={domain.href}>
     <span><b>{domain.name}</b><small>{domainGuidance(m,domain.name).question}</small></span>
     <Tag value={domain.status}/>
    </a>)}</div>
  </Panel>
  <div className="ov-start-links">
   <a href="?view=Health">Health · {d.metrics[2][1]==='—'?'Not assessed':d.counts.issue+' open issues'}</a>
   <a href={reviewLink()}>Review · Checks pending</a>
   <a href="?view=Changes">All changes →</a>
  </div>
  <details className="ov-more">
   <summary>Project snapshot and checks · {d.counts.review} to review · {d.counts.unknown} unknown</summary>
   <p>Missing inputs and unchecked items are listed separately from confirmed issues.</p>
   <Snapshot metrics={d.metrics}/>
   <div className="ov-grid"><div className="ov-column"><Attention data={d} lang={m.contentLanguage}/><Activity recent={d.recent}/></div>
    <div className="ov-column"><Domains domains={d.domains}/><Readiness data={d.release}/></div></div>
  </details>
 </div>
}
export function Overview({m,checks}){
 const d=overview(m,checks)
 return <section className="ov" aria-label="Project overview">
  <Identity m={m} data={d}/>
  <RuntimePanel health={m.runtimeHealth} area="overview"/>
  {d.setup?<Start m={m} data={d}/>:<>
  <Snapshot metrics={d.metrics}/>
  <div className="ov-grid">
   <div className="ov-column"><Focus focus={d.focus}/><Domains domains={d.domains}/><Activity recent={d.recent}/></div>
   <div className="ov-column"><Attention data={d} lang={m.contentLanguage}/><Readiness data={d.release}/><NextActions actions={d.actions}/></div>
  </div>
  </>}
 </section>
}
