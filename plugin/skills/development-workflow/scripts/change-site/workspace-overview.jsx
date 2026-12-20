import React from 'react'
import {workspaceTaskURL} from './development-route.mjs'
import {useWorkspace,Metrics,Button,Panel,Row,Details,Empty,Meter,Pager,Icon,Records} from './workspace-ui.jsx'
import {link,label,labels,media} from './workspace-route.mjs'
import {ScreenThumbnail} from './workspace-design-thumbnail.jsx'
import {focusOwner,upcomingMilestone} from './workspace-overview-model.mjs'
import {ProjectSheet,HealthSheet,TestSheet,TargetSheet,TaskSheet,MilestoneSheet,readiness,milestoneDate} from './workspace-overview-panels.jsx'

const domains={Experience:'Design',Engineering:'Architecture',Validation:'Quality'}
const icons={Product:'i24',Design:'i25',Architecture:'i26',Delivery:'i27',Quality:'i28',Operations:'i29'}
const shortDate=at=>at?new Date(at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):null
const health=link('Quality','Health')
const domainLink=({name,href})=>name==='Delivery'?href:link(domains[name]||name)

// Preserve object-specific classic paths where a Workspace equivalent does not exist.
function destination(r,data){
 const q=new URLSearchParams(r.href?.split('#')[0]),view=q.get('view')
 if(view==='Tasks'&&q.size===2&&q.get('task')===r.id&&r.taskIds?.includes(r.id))return workspaceTaskURL(r.id)||r.href
 if(view==='Design'&&q.has('screen'))return link('Design',r.action==='Review design'?'Compare':'Exploration',q.get('screen'))
 if(view==='Health'&&q.size===1)return health
 if(view==='Review'&&q.size===1)return link('Quality','Review')
 if(view==='Memory')return link('Knowledge','Project Memory',null,{section:'Timeline'})
 if(view==='Releases'&&q.has('release'))return link('Releases','Versions',q.get('release'))
 if(view==='Testing'&&r.action==='Review affected tests')return link('Quality','Cases & evidence',r.id)
 if(view==='Testing'&&r.action==='Review coverage')return link('Quality','Coverage')
 if(r.domain==='Operations'&&data.operations.incidents.some(item=>item.id===r.id))return link('Operations','Incidents',r.id)
 return r.href
}

function Project({p,version}){
 const {open}=useWorkspace()
 const targets=p.targets.map(t=>label(t)||t.platform).filter(Boolean)
 return <div className="gw-between gw-intro">
 <div><div className="gw-bar"><h1>Overview</h1><h3>{p.title}</h3>{version&&<span className="gw-chip">{version}</span>}
 <small>{labels([p.stage,targets.join(' & ')])}</small></div>
 <p>{p.description}<a href={link('Product')}>View product　↗</a></p></div>
 <Button onClick={()=>open('Project details',<ProjectSheet version={version} targets={targets}/>)}>Project details　↗</Button>
 </div>
}

function Snapshot({d}){
 const {open}=useWorkspace(),s=d.snapshot
 const tests=d.passedTests!=null&&s.tests>0
 return <Metrics items={[
 [s.features,'Features','In this project',link('Features')],
 [s.screens,'Screens','In the gallery',link('Design','Screens')],
 [s.activeWork,'Active work',s.activeWork==null?'Not assessed':s.activeWork===1?'Active task':'Active tasks','?development=roadmap'],
 [s.openIssues,'Open issues','Health findings',()=>open('Project snapshot',<HealthSheet/>)],
 [tests?d.passedTests+'/'+s.tests:s.tests,tests?'Tests passed':'Recorded tests',tests?s.tests-d.passedTests+' to verify':'Testing',
  ()=>open('Project snapshot',<TestSheet/>)]
 ]}/>
}

function Focus({d}){
 const {data,open}=useWorkspace()
 const f=d.focus[0],next=f?.nextTask||(!f?.taskIds?.length?d.nextTask:null)
 const related=focusOwner(f,data.features.items)
 const screen=data.design.screens.find(s=>!s.ambiguous&&(f?.href?.startsWith('?view=Design&')&&s.id===f?.id||related?.screenIds.includes(s.id))&&media(s))
 const progress=related?.progress||f?.progress?.total&&f.progress||d.progress
 const title=label(f)||label(next)||'No active work'
 const description=f?.detail||related?.description||related?.outcome||screen?.goal
 const href=f&&destination(f,data)
 return <Panel css="gw-focus">
 <div className="gw-focus-body">
 {screen&&<a className="gwo-image" aria-label={'Preview '+label(screen)} href={link('Design','Preview',screen.id)}><ScreenThumbnail screen={screen} variant="focus"/></a>}
 <div className="gwo-summary"><div className="gw-between"><b className="gw-note">Current focus</b><span className="gw-chip">{related?'Feature':f?.status||'Project'}</span></div>
 <h2>{title}</h2>{description&&<p>{description}</p>}
 <div className="gw-between gwo-progress"><span>{related?.stage||f?.status||'Tasks'}</span>
 <span>{progress.total?progress.done+' of '+progress.total+' tasks':'—'}{progress.percent!=null?'  ·  '+progress.percent+'%':''}</span></div></div></div>
 <Meter percent={progress.percent}/>
 <div className="gw-between gwo-continue">{next?<button onClick={()=>open('Next task',<TaskSheet task={next} feature={related}/>)}>Next　/　{label(next)} ↗</button>:<span/>}
 <Button kind="primary" href={href||'?development=overview'}>{f?.action||'Continue development'}<span aria-hidden="true">→</span></Button></div>
 </Panel>
}

function Attention({rows}){
 const {data,open,go,params}=useWorkspace()
 const counts=data.quality.health.counts
 const start=Math.min(Math.max(0,Math.ceil(rows.length/3)-1),Math.max(0,parseInt(params.get('attention'),10)-1||0))*3
 const set=offset=>go(link('Overview',null,null,{attention:offset?offset/3+1:null}))
 return <Panel css="gw-attention" title={<>Needs attention<span className="gw-chip">{rows.length}</span></>} action={<Pager start={start} total={rows.length} size={3} set={set}/>}>
 {rows.slice(start,start+3).map(r=>{
  const domain=domains[r.domain]||r.domain,href=destination(r,data),title=r.shortTitle||r.title||r.action
  return <div className="gwo-line" key={r.id||title} title={title}><Row title={title} note={domain} icon={domain==='Design'?'i3':domain==='Quality'?'i5':icons[domain]||'i4'}
   href={href} onClick={href?null:()=>open(title,<Details record={r}/>)}/></div>
 })}
 {!rows.length&&<Empty>No recorded findings</Empty>}
 <a className="gw-between gwo-bottom" href={health}>Project health ↗{counts&&<small>{counts.review} need review　·　{counts.unknown} unknown</small>}</a></Panel>
}

function DomainStatus({d}){
 const review=d.domains.every(r=>r.total!=null)?d.domains.reduce((n,r)=>n+r.total,0):null
 return <Panel css="gwo-status" title="Domain status" action={<a href={link('Quality','Review')}>Review{review?'　·　'+review+' checks':''} ↗</a>}>
 <div className="gw-domains">{d.domains.map(r=>{
  const name=domains[r.name]||r.name
  return <a key={name} href={domainLink(r)}>
  <div className="gw-bar"><Icon name={icons[name]}/>{name}<Icon name="i" size={14}/></div>
  <div className="gw-between"><small>{r.checked??'—'} / {r.total??'—'}</small><small>{r.status||'Not assessed'}</small></div>
  <Meter percent={r.total?100*r.checked/r.total:0}/></a>
 })}</div>{!d.domains.length&&<Empty state={d.availability.domains}/>}</Panel>
}

function Readiness({d,version}){
 const {data,open}=useWorkspace()
 const targets=d.release.platforms
 return <Panel css="gwo-ready" title="Release readiness" action={<span className="gw-chip">{d.release.state}</span>}>
 {targets.slice(0,2).map(t=>{
  const platform=data.project.targets.find(p=>p.id===t.id)?.platform
  const note=t.total?t.passed+' of '+t.total+' required checks passed.':'No required checks recorded.'
  return <button className="gwo-target" key={t.id} onClick={()=>open('Release readiness',<TargetSheet target={t} version={version}/>)}>
   <Icon name={['ios','android'].includes(platform)?'i31':'i30'}/><strong>{label(t)}</strong><span data-state={t.state}>{t.state}</span><Icon name="i" size={14}/><small>{note}</small></button>
 })}
 {!targets.length&&<Records rows={d.release.gates.slice(0,2).map(g=>({...g,name:g.label}))} state={d.availability.platforms}/>}
 <div className="gw-between gwo-bottom"><small>{targets.length>2?targets.length+' targets':version?'Candidate　'+version:'—'}</small><a href={readiness()}>View release checks ↗</a></div></Panel>
}

function History({d}){
 const {data,open}=useWorkspace()
 const upcoming=d.milestones.filter(upcomingMilestone).slice(0,2)
 return <>
 <Panel css="gwo-activity" title="Recent activity" action={<a href={link('Knowledge','Project Memory',null,{section:'Timeline'})}>View all activity ↗</a>}>
 {d.recent.slice(0,2).map((r,i)=><Row key={r.id||i} title={label(r)} icon={i?'i33':'i32'} href={destination(r,data)} note={shortDate(r.at)||r.status}/>)}
 {!d.recent.length&&<Empty state={d.availability.activity}/>}</Panel>
 <Panel css="gwo-activity" title="Next milestones" action={<a href="?development=roadmap" target="_blank" rel="noopener">View roadmap ↗</a>}>
 {upcoming.map((r,i)=><Row key={r.name} title={label(r)} icon={i?'i35':'i34'} note={milestoneDate(r)||(r.progress.unknown?'Needs review':r.progress.done+' / '+r.progress.total+' tasks')} onClick={()=>open('Next milestone',<MilestoneSheet entry={r}/>)}/>)}
 {!upcoming.length&&<Empty state={d.availability.milestones}>{d.availability.milestones==='ready'?'No upcoming milestones':null}</Empty>}</Panel>
 </>
}

export default function Overview(){
 const {data}=useWorkspace(),{project:p,overview:d}=data
 const version=p.version&&p.version.replace(/^v?/,'v')
 return <div className="gw-stack"><Project p={p} version={version}/><Snapshot d={d}/>
 <div className="gw-cols"><Focus d={d}/><Attention rows={d.attention}/>
 <DomainStatus d={d}/><Readiness d={d} version={version}/><History d={d}/></div></div>
}
