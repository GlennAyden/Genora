import React from 'react'
import {Panel,Row,Button,Empty,Details} from './workspace-ui.jsx'
import {label,labels,link,unique} from './workspace-route.mjs'
import {useQuality,qlink,Lines,Paged,plural,value,tone,display,groupBy,CaseDetail,qualityStatus} from './workspace-quality-common.jsx'
import {Gaps,RequiredChecks} from './workspace-quality-sheets.jsx'

function Attention({compact=false}){
 const {q,data,open}=useQuality()
 const targets=new Map(data.project.targets.map(t=>[t.id,label(t)]))
 const results=groupBy(q.results,'caseId')
 const problems=q.cases.filter(c=>display(c.status)!=='Passed')
 const priority=c=>({'Failed':0,'Blocked':1,'Retest required':2})[display(c.status)]??3
 problems.sort((a,b)=>priority(a)-priority(b))
 return <>
 {problems.slice(0,2).map(c=>{
  const pending=(results.get(c.id)||[]).filter(r=>r.result!=='passed')
  const item=pending.length===1?pending[0]:null
  const detail=labels([...unique(pending.map(r=>targets.get(r.platformId)||r.platformId)),!compact&&item&&!item.runId&&!item.conflictingRunId?'Run not recorded':qualityStatus(c.status)])
  return <Row key={c.id} title={c.id+'　/　'+label(c)} detail={detail} onClick={()=>open(c.id+'　/　'+label(c),<CaseDetail id={c.id} selected={item}/>)}/>
 })}
 {!problems.length&&<Row title="Review blockers" detail={plural(q.attention.length,'item')} onClick={()=>open('Needs attention',<Lines rows={q.attention}/>)}/>}
 {!compact&&<Row title="Source and revision" detail={q.scope.sourceScope?.baseline?'Inspect the baseline':'Inspect the missing baseline'}
 onClick={()=>open('Source and revision',<><Details record={q.scope.sourceScope}/><Row title="Import & integrity" href={qlink('Import & integrity')}/></>)}/>}
 </>
}

function Metric({name,amount,detail,href,onClick,warn}){
 const T=href?'a':'button'
 return <T className="gq-metric" href={href} onClick={onClick}>{name}<strong data-tone={warn?'warn':''}>{amount}</strong><small>{detail}</small></T>
}
function Outcome({scope}){
 const {q,open}=useQuality()
 const s=q.summary
 const buckets=[['passed',s.passed,'pass'],['failed',s.failed,'fail'],['blocked',s.blocked,'warn'],['pending',s.pending,'neutral']].filter(([,n])=>n>0)
 const status=s.status==='Incomplete'?'Evidence incomplete':display(s.status)
 return <Panel title="Validation outcome" css="gq-outcome">
 <h3 data-tone={tone(status)}>{status}</h3>
 <p>{s.total==null||s.passed==null?'The current snapshot does not include a complete case summary.':
 !s.total?'No cases have been recorded.':s.total===s.passed?'All recorded cases passed.':
 plural(s.total-s.passed,'case')+' still '+(s.total-s.passed===1?'needs':'need')+' a result or an evidence review.'}</p>
 {buckets.length?<div className="gq-progress">{buckets.map(([key,n,t])=><div data-tone={t} key={key} style={{flexGrow:n}}><div/>{n} {key}</div>)}</div>:<Empty state={q.availability.cases}/>}
 <div className="gw-bar"><Button kind="selected" href={qlink('Retest',null,{...scope,filter:'attention'})}>Review blockers</Button>
 <Button onClick={()=>open('Required checks',<RequiredChecks/>)}>Required checks</Button>
 <Button onClick={()=>open('Goal outcome',<><Lines rows={q.scope.outcomes}/><Row title="Goals & Metrics" href={link('Product','Goals & Metrics')}/></>)}>Goal outcome</Button></div>
 </Panel>
}
function Platforms(){
 const {data,q,scope,open}=useQuality()
 const targets=groupBy(q.results,'platformId')
 const cases=new Map(q.cases.map(c=>[c.id,c]))
 const names=new Map(data.project.targets.map(t=>[t.id,label(t)]))
 const ids=unique([...names.keys(),...targets.keys()])
 const platforms=new Map(q.platforms.map(t=>[t.id,t]))
 return <Panel title="Results by target" css="gq-targets">
 <Paged rows={ids} size={3} state={q.availability.results}>{id=>{
  const records=targets.get(id)||[],platform=platforms.get(id),kinds=unique(records.map(r=>cases.get(r.caseId)?.kind))
  const count=unique(records.map(r=>r.caseId)).length
  const passed=platform?.passed,total=platform?.total
  const note=total?total!==passed?total-passed+' open':passed+' passed':count?plural(count,'case'):'No run'
  return <Row key={id} title={names.get(id)||id} detail={labels([plural(count,'case'),kinds.join(', ')||platform?.state])}
   href={records.length?qlink('Runtimes',null,{...scope,target:id}):undefined}
   onClick={records.length?undefined:()=>open(names.get(id)||id,<><Details record={platform}/><Button href={link('Architecture','Inventory',id)}>Platform scope</Button></>)}><span data-tone={total?total===passed?'pass':'warn':'neutral'}>{note}</span></Row>
 }}</Paged></Panel>
}
export function Validation(){
 const {q,open,scope}=useQuality()
 const s=q.summary,health=q.health.groups.flatMap(g=>g.items)
 const reviews=health.filter(r=>r.level==='review').length
 const unknown=health.filter(r=>r.level==='unknown').length
 const attention=s.total==null||s.passed==null?null:s.total-s.passed
 const pending=q.results.filter(r=>r.required!==false&&r.result!=='passed')
 const platforms=unique(pending.map(r=>r.platformId))
 const one=platforms.length===1&&unique(pending.map(r=>r.caseId)).length===attention?q.platforms.find(p=>p.id===platforms[0]):null
 const checked=q.availability.health!=='unavailable'&&q.availability.health!=='pending'
 return <div className="gq-validation">
 <div className="gq-metrics">
 <Metric name="Recorded cases" amount={plural(s.total,'case')} detail={value(s.passed)+' passed　/　'+value(attention)+' open'} href={qlink('Cases & evidence',null,scope)}/>
 <Metric name="Requires attention" amount={attention==null?'—':attention+' '+(one?.name?.toLowerCase()||'open')} warn={attention>0} detail={[value(s.pending)+' pending',value(s.failed)+' failed',s.blocked?s.blocked+' blocked':null].filter(Boolean).join(' / ')} href={qlink('Retest',null,{...scope,filter:'attention'})}/>
 <Metric name="Acceptance coverage" amount={plural(s.unmappedCriteria,'gap')} warn={s.unmappedCriteria>0} detail={s.unmappedCriteria==null?'Coverage unavailable':'Criteria without mapped tests'} onClick={()=>open('Criteria without tests',<Gaps/>)}/>
 <Metric name="Project health" amount={checked?reviews+' to review':'—'} detail={checked?unknown+' unknown　/　'+health.length+' total':'No source available'} href={qlink('Health')}/>
 </div>
 <div className="gq-grid"><div className="gw-stack"><Outcome scope={scope}/><Platforms/></div>
 <div className="gw-stack">
 <Panel title="Needs attention" css="gq-attention">
 <Attention/>
 </Panel>
 <Panel title="Validation scope" css="gq-scope">
 <Row title="Feature, phase and goal" detail="Follow the acceptance criteria" onClick={()=>open('Scope and revision',<><Details record={q.scope.sourceScope}/><Lines rows={q.scope.phaseReviews}/><Row title="Requirements" href={link('Product','Requirements')}/></>)}/>
 <Row title="End-to-end journeys" detail="Success, denial and recovery" onClick={()=>open('End-to-end outcomes',<><Lines rows={q.scope.outcomes}/><Row title="User journeys" href={link('Design','Canvas')}/></>)}/>
 <Row title="Public export" detail="Check privacy and supporting evidence" onClick={()=>open('Public export checks',<><Details record={q.scope.sharing}/><Lines rows={q.health.groups.filter(g=>/privacy|sharing|export/i.test(g.name)).flatMap(g=>g.items)}/><Row title="Validation" href="?view=Validation"/></>)}/>
 </Panel></div></div></div>
}

export function CompactSummary(){
 const {q,open,scope}=useQuality()
 const s=q.summary
 return <div className="gq-compact-summary">
 <Row title={value(s.passed)+' passed　/　'+(s.total==null||s.passed==null?'—':s.total-s.passed)+' open'} detail={plural(s.total,'recorded case')} href={qlink('Cases & evidence',null,scope)}/>
 <Attention compact/>
 <Row title={plural(s.unmappedCriteria,'acceptance gap')} detail="Inspect unmapped criteria" onClick={()=>open('Criteria without tests',<Gaps/>)}/>
 <Row title="Required checks" detail="Goals and release gates" onClick={()=>open('Required checks',<RequiredChecks/>)}/>
 </div>
}
