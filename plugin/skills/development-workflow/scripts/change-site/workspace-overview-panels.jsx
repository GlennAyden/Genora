import React from 'react'
import {useWorkspace,Button,Records} from './workspace-ui.jsx'
import {link,label,labels} from './workspace-route.mjs'
import {workspaceTaskURL} from './development-route.mjs'
import {recordURL} from './record-links.mjs'
import {recordedCases,runtimeProof,upcomingMilestone} from './workspace-overview-model.mjs'

const tests=link('Quality','Cases & evidence')
const roadmap='?development=roadmap'
export const readiness=target=>link('Releases','Readiness',null,{section:target?'Checklist':'Platforms',rel_target:target,target})
const mobile=platform=>['ios','android','mobile'].includes(platform)
export function milestoneDate(milestone){
 const due=milestone?.dueAt&&new Date(milestone.dueAt)
 return due&&Number.isFinite(due.getTime())?due.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):null
}

function Sheet({title,summary,rows,actions}){
 return <div className="gwo-sheet">
 <h3>{title}</h3><p>{summary}</p>
 <dl>{rows.map(([key,value],i)=><div key={i}><dt>{key}</dt><dd>{value??'—'}</dd></div>)}</dl>
 <div className="gwo-actions">{actions.map(([name,action],i)=><Button key={i} kind={i?'':'primary'}
 {...(typeof action==='function'?{onClick:action}:{href:action})}>{name}<span aria-hidden="true">↗</span></Button>)}</div>
 </div>
}

export function ProjectSheet({version,targets}){
 const {data,model}=useWorkspace(),p=data.project
 const n=data.knowledge.documents.length
 return <Sheet title={p.title||'Project'} summary={p.description||p.id}
 rows={[['Project version',version],['Stage',p.stage],['Targets',targets.join(' & ')||null],['Source',model.demo?'Illustrative demo':'Local snapshot']]}
 actions={[['Product brief',link('Product')],['Stack & architecture',link('Architecture')],
 ['Source scope',link('Quality','Health')],[n?n+(n===1?' document':' documents'):'Documents',link('Knowledge')]]}/>
}

export function HealthSheet(){
 const {data}=useWorkspace(),{counts,total}=data.quality.health
 const n=data.overview.snapshot.openIssues
 const summary=n==null?'Project health has not been assessed.':n===0?'No open issues are recorded. Missing evidence still needs a separate review.':
  'Review open issues and check the supporting evidence in the health report.'
 return <Sheet title="Project health" summary={summary}
 rows={[['Open issues',n],['Needs review',counts?.review],['Unknown',counts?.unknown],['Checks',total!=null?total+' total':null]]}
 actions={[['Health report',link('Quality','Health')],['Registry integrity',link('Knowledge','Registry',null,{section:'Integrity'})],
 ['Source documents',link('Knowledge')],['Diagnostics',link('Settings','Diagnostics')]]}/>
}

export function TestSheet(){
 const {data}=useWorkspace(),{quality:q,overview:d}=data
 const summary=d.snapshot.tests===0?'No test cases are recorded for this project.':d.passedTests==null?'Review the available records before assessing test coverage.':
  d.passedTests+' of '+d.snapshot.tests+' cases passed. '+(d.passedTests<d.snapshot.tests?'Check the remaining evidence.':'')
 const rows=data.project.targets.slice(0,2).map(t=>{
  const value=recordedCases(q.cases,t.id)
  return [label(t),value.includes(' of ')?<span className="gwo-check">{value}</span>:value]
 })
 for(const c of q.cases.filter(c=>c.declared&&c.status!=='Passed').slice(0,4-rows.length)){
  rows.push([c.id,<a href={link('Quality','Cases & evidence',c.id)}>{label(c)}</a>])
 }
 return <Sheet title="Test results" summary={summary} rows={rows}
 actions={[['All cases',tests],['Coverage',link('Quality','Coverage')],['Visual evidence',link('Quality','Visual')],['Testing',link('Quality','Testing')]]}/>
}

export function TargetSheet({target:t,version}){
 const {data}=useWorkspace()
 const evidence=runtimeProof(data.quality.runtimes,t.id)
 const status=<span className={t.state==='Ready'?'gwo-ready':'gwo-check'}>{t.state||'Not assessed'}</span>
 const name=label(t)
 const platform=data.project.targets.find(p=>p.id===t.id)?.platform
 const milestone=data.overview.milestones.find(m=>m.targetId===t.id&&upcomingMilestone(m))
 const next=milestoneDate(milestone)||label(milestone)||null
 if(mobile(platform)){
  const pending=data.quality.cases.filter(c=>c.declared&&c.status!=='Passed'&&c.targets?.length&&c.targets.every(x=>x.targetId===t.id))
  const scope={target:t.id}
  const review=link('Quality','Cases & evidence',null,scope)
  const detail=pending[1]||pending[0]
  const rows=pending.slice(0,2).map(c=>[label(c),<span className="gwo-check">{c.status||'Not assessed'}</span>])
  if(!rows.length)rows.push(['Recorded tests',recordedCases(data.quality.cases,t.id)])
  if(rows.length<2)rows.push(['Runtime evidence',evidence.length?evidence.length+' recorded':'Check required'])
  return <Sheet title={name} summary={labels([version&&'Candidate '+version,pending.length===1?'One case requires verification.':pending.length?pending.length+' cases require verification.':'Check the recorded evidence before release.'])}
   rows={[['Release status',status],...rows,['Next milestone',next]]}
   actions={[['Review tests',review],detail?[label(detail),link('Quality','Cases & evidence',detail.id,scope)]:['Runtime evidence',link('Quality','Runtimes',null,scope)],
    ['Visual evidence',link('Quality','Visual',null,scope)],[name+' release',readiness(t.id)]]}/>
 }
 return <Sheet title={name} summary={labels([version&&'Candidate '+version,'Review the evidence before making a release decision.'])}
 rows={[['Release status',status],['Recorded tests',recordedCases(data.quality.cases,t.id)],
 ['Runtime evidence',evidence.length?evidence.length+' recorded':'Check required'],
 ['Next milestone',next]]}
 actions={[['Runtime evidence',link('Quality','Runtimes',null,{target:t.id})],[name+' release',readiness(t.id)],
 ['Deployment',link('Releases','Distribution',null,{section:'Deployments',rel_target:t.id})],['All releases',link('Releases')]]}/>
}

export function TaskSheet({task,feature}){
 const {data}=useWorkspace()
 const refs=new Map(data.overview.tasks.map(t=>[t.id,t]))
 const deps=task.depends.map(id=>refs.get(id)||{id,status:'Unknown'})
 const explicit=(refs.get(task.id)?.caseIds||task.caseIds||[]).filter(id=>data.quality.cases.some(c=>c.declared&&c.id===id))
 const cases=explicit.length?explicit:feature?.caseIds||[]
 const complete=deps.filter(t=>t.status==='Done').length
 const prerequisite=!deps.length?null:complete===deps.length?'Complete':complete+' of '+deps.length+' complete'
 return <Sheet title={label(task)} summary={labels([task.milestone,feature?.stage,task.id])}
 rows={[[deps.length>1?'Previous steps':'Previous step',deps.length?labels(deps):'None recorded'],['Prerequisite',prerequisite],
 [explicit.length?'Test case':'Feature tests',cases.length?labels(cases):null],['Status',task.status]]}
 actions={[['Implementation',recordURL('tasks',task.id)],['Task steps',workspaceTaskURL(task.id)],
 ['Dependencies',link('Architecture',null,feature?.id&&data.architecture.nodes.some(n=>n.id===feature.id)?feature.id:null)],
 ['Test evidence',cases.length===1?link('Quality','Cases & evidence',cases[0]):tests]]}/>
}

export function MilestoneSheet({entry}){
 const {open,data}=useWorkspace()
 const members=new Set(entry.taskIds),rows=data.overview.tasks.filter(t=>members.has(t.id))
 const list=()=>open('Milestone tasks',<Records rows={rows} select={t=>open('Task details',<TaskSheet task={t}/>)}/>)
 const {done,total,unknown}=entry.progress
 const target=entry.targetId&&data.project.targets.find(t=>t.id===entry.targetId)
 const date=milestoneDate(entry)
 if(target){
  const scope={target:target.id}
  const status=data.overview.release.platforms.find(t=>t.id===target.id)?.state
  const phone=mobile(target.platform)
  return <Sheet title={entry.name} summary={date?'Target date · '+date:'No target date recorded.'}
   rows={[['Platform',label(target)],['Release status',status],phone?['Next task',label(entry.nextTask)||null]:['Candidate',data.project.version],
    ['Verification',phone?recordedCases(data.quality.cases,target.id):'Runtime evidence']]}
   actions={[['Roadmap',roadmap],[label(target)+' release',readiness(target.id)],
    phone?['Tests',link('Quality','Cases & evidence',null,scope)]:['Runtime evidence',link('Quality','Runtimes',null,scope)],
    phone?['Milestone tasks',list]:['Distribution',link('Releases','Distribution',null,{rel_target:target.id})]]}/>
 }
 return <Sheet title={entry.name} summary={entry.orderConflict?'Review the task order before proceeding.':'Review progress and the next available task.'}
 rows={[['Completed tasks',done+' of '+total],['Unknown status',unknown],['Next task',label(entry.nextTask)||null],['Status',unknown?'Needs review':'In progress']]}
 actions={[['View roadmap',roadmap],['Milestone tasks',list],['Release checks',readiness()],['All activity',link('Knowledge','Project Memory',null,{section:'Timeline'})]]}/>
}
