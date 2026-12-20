import React from 'react'
import {Button,Details,Empty,Panel,Row,Select} from './workspace-ui.jsx'
import {DeliveryHeader,Field,Handoff,Paged,useDelivery} from './workspace-releases-shared.jsx'
import {Versions,ReleaseTable,version} from './workspace-releases-versions.jsx'
import {Readiness,Distribution} from './workspace-releases-readiness.jsx'
import {link,label,labels,unique} from './workspace-route.mjs'
import {Attention,Related,ReleaseMap,Scenarios,StatusGuide,Summary,RehearsalDetail} from './workspace-releases-panels.jsx'
import {candidate,releaseScope,selectRecord,verifiedSummary,lifecycle,usable} from './workspace-releases-scope.mjs'
import {timelineGroups} from './workspace-timeline.mjs'

const sections={
 Overview:[],Versions:['Summary','Changes','Notes','Compare','History'],
 Readiness:['Checklist','Platforms','Approval','Rehearsal','Blockers'],
 Distribution:['Builds & artifacts','Deployments','Verification','Rollback']
}
function Timeline({ctx,history}){
 const {path,d,targetName}=ctx
 const sequence=timelineGroups(history)
 return <Panel title={<>Release timeline <span>Archived　→　Production　→　Candidate</span></>}
  action={<a href={path('Versions','History')}>Version history　↗</a>} css="wr-timeline">
 {!sequence.length?<Empty state={d.availability?.items}>{d.items.length?'No matching releases.':d.availability.items==='empty'?'No releases yet':null}</Empty>:
 <div className="wr-points">{sequence.map(group=>{
  const x=group.find(candidate)||group[0],combined=group.length>1
  const state=unique(group.map(lifecycle))
  const tone=group.every(r=>lifecycle(r)==='Archive')?'archived':group.every(r=>lifecycle(r)==='Production')?'production':group.every(r=>r.verified)?'verified':'candidate'
  const summary=combined?unique(group.map(r=>targetName(r.platformId))).join(' + '):[targetName(x.platformId),x.verified?'Verified':x.environment].filter(Boolean).join('　/　')
  return <a key={x.id} className={tone} href={path('Versions','Summary',x.id,{target:x.platformId})}>
   <span className="wr-dot"/><h3>{version(x)}</h3>
   <div><span>{state.length===1?state[0]:'Mixed'}</span><small>{summary||'Target not recorded'}</small></div>
  </a>})}</div>}</Panel>
}
function Highlights({ctx,history}){
 const {d,path,targetName,state}=ctx
 const {previous,targets,total}=verifiedSummary(d.latestVerified,state)
 const upcoming=history.find(candidate)
 const builds=upcoming?.version?history.filter(r=>r.version===upcoming.version&&candidate(r)):upcoming?[upcoming]:[]
 const progress=r=>d.readiness.platforms.find(p=>p.id===r.platformId)?.state||'Not assessed'
 const summary=builds.map(r=>labels([targetName(r.platformId),builds.some(x=>x!==r&&x.platformId===r.platformId)?r.environment:null,progress(r)])).join('　 /　 ')
 return <div className="wr-pair">
 <Panel css="wr-highlight verified">
 <div className="gw-note">Last verified {previous?targetName(previous.platformId):''} release</div>
 <div className="gw-bar"><strong>{previous?version(previous):total>1?targets+' '+(targets===1?'target':'targets'):'—'}</strong>
 {previous&&<span>{[targetName(previous.platformId),previous.environment].filter(Boolean).join('　/　')}</span>}</div>
 <small>{previous?labels(['Verified record',previous.build,previous.at]):total>1?total+' target and environment combinations':d.availability.latestVerified==='partial'?'Check release dates and matching evidence':'No verified release recorded'}</small>
 <a href={previous?path('Versions','Summary',previous.id):path('Distribution','Verification')}>{previous?'View release':'Verification'}　→</a></Panel>
 <Panel css="wr-highlight candidate"><div className="gw-note">Upcoming release</div>
 <div className="gw-bar"><strong>{upcoming?version(upcoming):'—'}</strong>
 <span>{upcoming?summary:'No candidate recorded'}</span></div>
 <small>{upcoming?.reason||d.readiness.state}</small><a href={path('Readiness','Platforms',upcoming?.id)}>Compare targets　→</a></Panel></div>
}
function Overview({ctx}){
 const {data,d,path,open,change,state}=ctx
 const history=releaseScope(d.history,state)
 const candidates=history.filter(candidate)
 const focus=candidates[0],rows=focus?.version?candidates.filter(x=>x.version===focus.version):candidates.length?candidates:history
 const tasks=new Set(rows.flatMap(x=>x.taskIds||[]))
 const work=data.overview.tasks.filter(t=>tasks.has(t.id))
 const options=unique([...d.targets.map(t=>t.id),...d.items.map(x=>x.platformId)]).map(id=>[id,ctx.targetName(id)])
 const related=()=>open('Related developments',<Related ctx={ctx} work={work} record={focus||rows[0]}/>)
 const first=d.attention.find(x=>rows.some(r=>r.id===x.id))||d.attention[0]
 const record=first&&d.items.find(r=>usable(r)&&r.id===first.id)
 return <div className="wr-overview"><Timeline {...{ctx,history}}/><Highlights {...{ctx,history}}/>
 <Panel title={<>Platform status <span>{focus?.version}</span></>} css="wr-platform" action={
 <>{state.rel_env&&<Button onClick={()=>change({rel_env:null})}>{state.rel_env} ×</Button>}<Field caption="All targets" value={state.rel_target} options={options} onChange={rel_target=>change({rel_target,target:null,release:null,build:null})}/></>}>
 <ReleaseTable ctx={ctx} rows={rows} mode="platform" size={5}/></Panel>
 <div className="wr-pair wr-lower">
 <Panel title="Related developments" action={work.length>1&&<button onClick={related}>All　↗</button>}>
 {work[0]?<Row title={label(work[0])} detail={labels([work[0].status,'Confirm inclusion'])} onClick={related}/>:<Empty>No linked work</Empty>}</Panel>
 <Panel title="Needs attention" action={<button onClick={ctx.attention}>{d.availability.items==='pending'||d.availability.items==='unavailable'&&!d.attention.length?'—':d.attention.length} open items　↗</button>}>
 {first?<Row title={record?labels([first.priority,ctx.targetName(record.platformId),record.build]):label(first)} detail={first.detail} onClick={record?()=>open(label(first),<Attention ctx={ctx} focus={first}/>):ctx.attention}/>:<Empty>No recorded blockers</Empty>}</Panel></div></div>
}
export default function Releases(){
 const scope=useDelivery('Releases',sections)
 const {data,open,item,tab,path,section,state}=scope,d=data.releases
 const names=new Map(d.targets.map(t=>[t.id,label(t)]))
 const targetName=id=>names.get(id)||id||'Target not recorded'
 const active=item||state.release
 const selected=selectRecord(d,state,active)
 const ctx={...scope,d,selected,targetName,sections}
 ctx.map=()=>open('Release map',<ReleaseMap ctx={ctx}/>)
 ctx.guide=()=>open('Status guide',<StatusGuide ctx={ctx}/>)
 ctx.attention=()=>open('Needs attention',<Attention ctx={ctx}/>)
 ctx.scenarios=()=>open('Release scenarios',<Scenarios ctx={ctx}/>)
 ctx.simulate=()=>open('Release rehearsal　 /　 Impact path',<RehearsalDetail ctx={ctx}/>)
 ctx.scopeDetails=()=>open('Release rehearsal',<RehearsalDetail ctx={ctx} section="scope"/>)
 ctx.recovery=()=>open(labels(['Recovery feasibility',selected?.version]),<RehearsalDetail ctx={ctx} section="recovery"/>)
 ctx.summary=()=>open(labels([(tab==='Overview'?releaseScope(d.history,state).find(candidate)||selected:selected)?.version,'Release readiness']),<Summary ctx={ctx}/>)
 const tools=<button className="wd-link" onClick={ctx.guide}>Status guide　↗</button>
 const actions=tab==='Overview'?<>
 <Button onClick={ctx.summary}>Readiness summary</Button><Button onClick={ctx.scenarios}>Scenarios</Button></>:
 section==='Rehearsal'?<Button onClick={ctx.simulate}>Impact path</Button>:
 tab==='Readiness'?<><Button onClick={ctx.summary}>{section==='Checklist'&&selected?labels([version(selected),selected.build]):'Release readiness'}</Button>
 {section==='Checklist'&&<Button onClick={ctx.attention}>{d.attention.length} open items</Button>}</>:
 section==='History'?<><Button onClick={()=>open('Combine filters',<p>Combine a release or build with a target, environment and status. Reset clears the filters and restores newest first.</p>)}>Combine filters</Button>
 <Button onClick={()=>document.querySelector('.wr-filters input')?.focus()}>Build lookup</Button></>:
 selected&&<><Button onClick={()=>open('Source records',<Details record={selected}/>)}>{tab==='Distribution'?(selected.build||selected.id)+'　·　Artifact':labels([version(selected),lifecycle(selected)])}</Button>
 {tab==='Distribution'&&<Button href={path(tab,'Deployments',selected.id)}>Delivery log</Button>}</>
 const selectBuild=<Select label="Choose build" value="" options={[[ '', 'Choose build'],...d.items.filter(usable).map(x=>[x.id,labels([x.build||version(x),x.environment,x.id])])]}
 onChange={id=>scope.go(path(tab,section,id,{target:null,release:null,build:null}))}/>
 return <><DeliveryHeader ctx={ctx} tools={tools} actions={actions} handoff={<Handoff scope={scope} record={selected}/>}>
 {tab==='Distribution'&&d.items.length>0?selectBuild:tab==='Versions'?<Button href={path(tab,'Compare',selected?.id)}>Compare versions　⌄</Button>:tab==='Readiness'&&selected?<Button href={path('Versions','Summary',selected.id)}>{labels([version(selected),lifecycle(selected)])}　↗</Button>:null}
 </DeliveryHeader>
 {(active||state.build)&&!selected&&<Panel><Row title="Release unavailable" detail="Return to the available records." href={link('Releases','Versions',null,{section:'History'})}/></Panel>}
 {tab==='Overview'?<Overview ctx={ctx}/>:tab==='Versions'?<Versions ctx={ctx}/>:tab==='Readiness'?<Readiness ctx={ctx}/>:<Distribution ctx={ctx}/>}</>
}
