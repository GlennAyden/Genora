import {resolvePackage} from './package-alias.mjs'
import {proofRows} from './evaluation.mjs'
import {sourceScope} from './project-scope.mjs'
import MarkdownIt from 'markdown-it'
import {selectDocuments,inspectLinks} from './document-selection.mjs'
import {projectDocuments} from './project-documents.mjs'
import {documentRoutes} from './document-routes.mjs'
import {readReview} from './review.mjs'
import {initialReview,reviewStats} from './review-state.mjs'
import {overview} from './overview-model.mjs'
import {changeRows,sectionPresence} from './change-model.mjs'
import {taskStatus} from './delivery-model.mjs'
import {phase,screenEvidence} from './design-review.mjs'

// CLI projections read the same Markdown, checklist and entity registry as the site.
// Do not access browser storage, create a site, publish media or write the index.
export function reviewDocuments({root:source,manifest},m,inv,options={}){
 const md=new MarkdownIt({html:false,linkify:true})
 const {documents,localLink,warnings}=selectDocuments(md,source,{...options,base:manifest})
 documentRoutes(documents,inv,source,m.id)
 inspectLinks(documents,localLink)
 return {documents,warnings,referenceWarnings:[...warnings]}
}

export function projectSummary(input,m,inv,mode,id,delta,options={}){
 const {root:source,historyPaths}=input
 const {documents,warnings,referenceWarnings}=reviewDocuments(input,m,inv,options)
 projectDocuments(m,documents,source,{inv,historyPaths})
 const packages=m.content.changePages.items
 // Existing event/task identities and their original package links outrank folder aliases.
 if(id&&(mode==='packages'||mode==='resume')){
  const registered=mode==='resume'&&((m.events||[]).some(x=>x.id===id)||(m.tasks||[]).some(x=>x.id===id)||relatedPackages(packages,id).length)
  if(!registered)id=resolvePackage(packages.map(p=>p.id),id)??id
 }
 if(mode==='packages'||mode==='related'){
  if(mode==='related'){
   return changeRows(m,relatedPackages(packages,id))
    .map(g=>({...currentPackage(g),criteria:taskReferences(g,id)}))
  }
  const matches=id?packages.filter(p=>p.id===id):packages
  if(id&&!matches.length)throw Error('Unknown change ID: '+id)
  return {revision:inv.revision,items:changeRows(m,matches).map(g=>({
   ...currentPackage(g),title:g.title,scale:g.scale,docs:g.docs,events:g.events,
   sections:sectionPresence(g),ambiguous:g.ambiguous,tasks:g.scope.tasks,done:g.done,total:g.total,
   cases:g.scope.cases,evidence:g.scope.evidence,
   ...(id?{scope:g.scope,impact:g.testImpact,history:g.history.map(i=>m.history[i])}:{})
  })),unassignedHistory:m.content.changePages.unassigned.length,warnings:[...inv.warnings,...warnings]}
 }
 const {model,catalog}=readReview({source,documents,frontend:import.meta.dirname,projectTitle:m.title,projectId:m.id,content:m.content})
 m.review=model
 const state=initialReview(model,new Set(catalog.items.map(x=>x.id)),{browser:false})
 const stats=reviewStats(model,state)
 if(model.warning)warnings.add(model.warning)
 for(const screen of m.screens)screen.designPhase=phase(m,screen)
 const view=overview(m,stats)
 const coverage={
  screenEvidence:screenEvidence(m),
  documents:documents.length,packages:packages.length,
  reviewFile:model.warning?'unverified':model.saved?'read':'absent',
  reviewRevision:model.revision,staleChecks:state.stale,reviewNotice:stats.warning||undefined,
  browserDrafts:'browser only',visualComparison:'not run',runtime:'not tested',
  scope:options.change?.length||options.reference?.length?'Base project and explicitly selected documents. Index and evidence remain scoped to the base project.':'Source directory only. No external --model, --change or --reference inputs.'
 }
 const projectReadiness={state:view.release.state,gates:view.release.gates,distributionState:view.release.distributionState}
 const scope=sourceScope(input,m,inv,delta)
 if(mode==='resume'){
  const groups=changeRows(m,relatedPackages(packages,id))
  const event=(m.events||[]).find(e=>e.id===id)
  const task=(m.tasks||[]).find(t=>t.id===id)
  if(!groups.length&&!task&&!event)throw Error('Unknown task, package or event ID: '+id)
  const tasks=new Set([id,...groups.flatMap(g=>g.scope.tasks),...task?.depends||[]])
  const pending=(m.tasks||[]).filter(t=>(tasks.has(t.id)||t.depends?.includes(id))&&!['Done','Cancelled'].includes(taskStatus(t)))
    .map(({id,name,status,depends})=>({id,name,status:status||null,depends}))
  const cases=new Set(groups.flatMap(g=>g.scope.cases))
  const results=proofRows(m,(m.content.environmentResults||[]).filter(r=>cases.has(r.caseId)&&r.required!==false))
  const findings=new Set(groups.flatMap(g=>g.scope.findings))
  const previousRevision=options.previousRevision
  return {id,integrity:inv.integrity,revision:inv.revision,previousRevision,stale:previousRevision?previousRevision!==inv.revision:null,
   task:task?{id,status:task.status||null,depends:task.depends}:undefined,
   historicalEvent:event?{id,status:event.status,version:event.version,at:event.at}:undefined,
   packages:groups.map(g=>({...currentPackage(g),docs:g.docs,criteria:taskReferences(g,id)})),pending,
   evidence:{mappedCases:[...cases],results,withoutRequiredResults:[...cases].filter(id=>!results.some(r=>r.caseId===id)),
    openFindings:(m.content.findings||[]).filter(f=>findings.has(f.id)&&f.state==='Open').map(({id,priority,regression})=>({id,priority,regression}))},
   projectReadiness,projectNext:view.actions?.slice(0,3),scope:coverage.scope,
   warnings:[...inv.warnings,...warnings,...(!cases.size?['No linked test cases confirmed. Check the source and runner.']:[]),
    ...(previousRevision&&previousRevision!==inv.revision?['Revision changed. Refresh the source and evidence before continuing.']:[])]}
 }
 if(mode==='audit')return {sourceScope:scope,referenceWarnings,coverage,projectReadiness,warnings:[...warnings]}
 return {sourceScope:scope,featureCandidates:m.content.featureCandidates,id:m.id,title:model.title,stage:m.stage,revision:inv.revision,coverage,projectReadiness,
  metrics:view.metrics,domains:view.domains,focus:view.focus,actions:view.actions,counts:view.counts,
  warnings:[...inv.warnings,...warnings]}
}

function currentPackage(g){
 const e=g.lastEvent
 return {id:g.id,status:g.status,version:g.version,decisions:g.decisions,validation:g.validation,
  latestEvent:e?{id:e.id,at:e.at,status:e.status||e.toStage,version:e.version}:null}
}

// Quote only task-specific text. A mention is a source pointer, never proof of completion.
function taskReferences(g,id){
 const refs=[]
 const mentions=s=>s?.match(/[\p{L}\d_-]+(?:\.[\p{L}\d_-]+)*/gu)?.includes(id)
 for(const p of g.parts){
  for(const b of p.blocks){
   const lines=b.rows?.map(row=>row.join(' | '))??b.items??b.text?.split('\n')??[]
   for(const text of lines)if(mentions(text))refs.push({docId:p.docId,anchor:p.anchor,section:p.section,text})
  }
 }
 return refs
}

function relatedPackages(packages,id){
 return packages.filter(p=>p.events.includes(id)||p.scope.tasks.includes(id)||p.id===id)
}
