import {DomainHeader} from './studio-ui.jsx'
import React from 'react'
import {Tag,Panel} from './overview.jsx'
import {releaseSummary} from './overview-readiness.mjs'
import {deliveryIndex,deliveryURL,progress,milestones,taskStatus} from './delivery-model.mjs'
import {recordURL,testLink} from './record-links.mjs'
import {targetLabel} from './project-panels.jsx'
import {statusLabel} from './ui-status.mjs'
import {Guides} from './guidance.jsx'
import {ManualReview} from './product.jsx'

export function Progress({data:d,label}){
 return <div className="dl-progress">
  <span>{d.done} / {d.total} done{d.unknown?' · '+d.unknown+' unclassified':''}{d.cancelled?' · '+d.cancelled+' cancelled':''}</span>
  {!!d.total&&!d.unknown&&<progress aria-label={label} value={d.done} max={d.total}/>}
 </div>
}
export function Attention({m,index}){
 const blocked=[...index.tasks.values()].filter(t=>taskStatus(t)==='Blocked')
 const issues=(m.content?.findings||[]).filter(x=>x.state==='Open'&&x.blocking)
 return <Panel title="Needs attention" label={<Tag value={blocked.length||issues.length?'Blocked':''}/>}>
  {blocked.slice(0,4).map(t=>{
   const pending=(t.depends||[]).filter(id=>taskStatus(index.tasks.get(id)||{})!=='Done')
   return <div className="dl-row" key={t.id}>
    <a href={recordURL('tasks',t.id)}><b>{t.name||t.id}</b></a>
    <small>{t.id} · Blocked</small>
    {pending.length?pending.map(id=><small key={id}>Prerequisite · {index.tasks.has(id)?<a href={recordURL('tasks',id)}>{id} · {taskStatus(index.tasks.get(id))}</a>:id+' · Not mapped'}</small>):<small>Check the task and its source for the reason.</small>}
   </div>
  })}
  {blocked.length>4&&<a href="?view=Tasks&task_status=Blocked">All blocked tasks ({blocked.length}) →</a>}
  {issues.slice(0,3).map(i=><div className="dl-row" key={i.id}><a href={testLink('finding',i.id)}>{i.name||i.id}</a><small>Blocking finding · {i.id}</small></div>)}
  {issues.length>3&&<a href="?view=Testing">All blocking findings ({issues.length}) →</a>}
  {!issues.length&&!blocked.length&&<p>No recorded blockers.</p>}
 </Panel>
}
export function DeliveryHome({m,checks,docs,href,prompt,copy,notice,warning}){
 const tasks=m.tasks||[],index=deliveryIndex(m),phases=milestones(tasks),releases=m.releases||[]
 const open=tasks.filter(t=>taskStatus(t)==='In progress')
 const planned=tasks.filter(t=>taskStatus(t)==='Planned')
 const work=open.length?open:planned.filter(t=>(t.depends||[]).every(id=>index.tasks.get(id)?.status==='Done'))
 const summary=releaseSummary(m,checks)
 const legacy=m.history?.length||0
 const byDate=releases.every(r=>Number.isFinite(Date.parse(r.at)))
 const recent=byDate?[...releases].sort((x,y)=>Date.parse(y.at)-Date.parse(x.at)):releases
 const ready='?view=Releases&tab=readiness'
 const metrics=['Tasks','Planned','In progress','Blocked','Done']
 return <section className="ov dl">
  <DomainHeader number={4} title="Delivery" description="Planning and releases" actions={<><a href="?view=Releases">Releases</a><a className="primary" href="?view=Tasks">Roadmap and tasks →</a></>}/>
  <div className="dl-metrics">{metrics.map((label,i)=>{
   const n=i?tasks.filter(t=>taskStatus(t)===label).length:tasks.length
   return <a key={label} href={deliveryURL('Tasks',{task_status:i?label:null})}><b data-tone={n&&i===3?'risk':n&&i===4?'good':''}>{n}</b><span>{label}</span></a>
  })}</div>
  <div className="dl-pair dl-home">
   <div className="dl-stack">
    <Panel title="Milestone progress" href="?view=Tasks&task_layout=roadmap" action="Roadmap">
     <Progress data={progress(tasks)} label="Overall task completion"/>
     {phases.slice(0,5).map(d=><a key={d.name} className="dl-phase" href={deliveryURL('Tasks',{task_layout:'roadmap',task_milestone:d.name})}>
      <div><b>{d.name||'No milestone'}</b><small>{[...new Set(d.items.map(taskStatus))].join(' · ')}</small></div>
      <Progress data={d} label={'Completed · '+(d.name||'No milestone')}/>
     </a>)}
     {!tasks.length&&<p>No tasks mapped yet.</p>}
    </Panel>
    <Panel title={open.length?'Active tasks':'Planned tasks'} href="?view=Tasks&task_layout=list" action="All tasks">
     {work.slice(0,5).map(t=><a className="dl-line" key={t.id} href={recordURL('tasks',t.id)}>
      <div><b>{t.name||t.id}</b><small>{[t.id,t.milestone].filter(Boolean).join(' · ')}</small></div><Tag value={taskStatus(t)}/>
     </a>)}
     {!work.length&&<p>No active tasks or planned tasks with all prerequisites complete.</p>}
    </Panel>
    <Panel title="Documents">{docs.map(d=><a className="dl-line" key={d.url} href={d.url}>View source · {d.title} →</a>)}{!docs.length&&<p>No Delivery documents in this version.</p>}</Panel>
    <Guides m={m} domain="Delivery"/>
   </div>
   <div className="dl-stack">
    <Attention m={m} index={index}/>
    <Panel title="Releases" href="?view=Releases" action="Release history">
     <a href={ready} className="dl-line"><b>Release readiness</b><Tag value={summary.state}/></a>
     <small className="dl-count">{releases.length} release {releases.length===1?'record':'records'}{legacy?' · '+legacy+' historical '+(legacy===1?'note':'notes'):''}</small>
     {recent.slice(0,3).map(r=><a className="dl-line" key={r.id} href={recordURL('releases',r.id)}><div><b>{r.name||r.id}</b><small>{targetLabel(m,r)}</small></div><Tag value={statusLabel(r.status)}/></a>)}
     <a className="dl-line" href="?view=Technical&point=33">Technical release checks →</a>
    </Panel>
    <ManualReview domain="Delivery" checks={checks.results[m.review.domains.indexOf('Delivery')]} warning={warning} href={href}/>
    <Panel title="Continue in Codex"><p>{prompt}</p><button onClick={copy}>Copy instructions</button> <span role="status">{notice}</span></Panel>
   </div>
  </div>
 </section>
}
