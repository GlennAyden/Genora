import {cleanIds,ref,intent,targetFor} from './development-data-context.mjs'
import {examplePackage} from './development-data-completion-handoff-demo.mjs'
import {stagePage} from './development-data-path-stages.mjs'
import {check} from './development-data-planning-checks.mjs'
import {identifier,publicRow,shareText,handoffDocuments} from './development-data-completion-handoff-sources.mjs'
import {evidenceDenied} from './development-data-task-evidence.mjs'
import {implementationSession} from './development-data-implementation-demo.mjs'
import {exampleHistory} from './development-data-change-history-demo.mjs'
import {historyRecords,attemptRecords} from './development-data-change-history-records.mjs'
import {historySelection} from './development-data-change-history-selection.mjs'

const pages=new Set(['overview','all-developments','development-path','roadmap','board-list','task-detail',
 'discovery','requirements','impact-analysis','impact-risk','design','design-decision','planning','implementation',
 'final-validation','completion-handoff'])

function returnTo(ctx,work,attempts,validation,issues){
 const origin=ctx.options.historyOrigin
 const change=work.id
 if(origin){
  const {page,area}=origin,p=origin.params??{}
  const item=validation.criteria.find(c=>c.id===p.criterion)
  const valid=area==='development'&&pages.has(page)&&p.change===change&&
   (p.task==null||work.taskIds.includes(p.task))&&(page!=='task-detail'||p.task!=null)&&
   (p.attempt==null||attempts.some(a=>a.taskId===p.task&&a.attemptId===p.attempt))&&
   (p.criterion==null||item)&&(p.target==null||item?.targets.some(t=>!t.unavailable&&t.platformId===p.target))
  if(valid)return intent(page,{change,task:p.task,attempt:p.attempt,criterion:p.criterion,target:p.target,
   stage:stagePage(p.stage),mode:['board','list'].includes(p.mode)?p.mode:null})
  issues.push(check('origin','The opening context no longer matches the record.'))
 }
 return intent(stagePage(work.stage)||'development-path',{change})
}

function revisions(ctx,items,issues){
 const result=[]
 const index=new Map(items.filter(i=>i.ref).map(i=>[i.key,i]))
 for(const item of items){
  if(!item.ref||!item.revision&&!item.priorId&&!item.supersedes&&item.ref.kind!=='decision')continue
  const prior=item.priorId&&index.get(item.ref.kind+':'+item.priorId)
  const supersedes=item.supersedes&&index.get('decision:'+item.supersedes)
  if(item.priorId&&(!prior||prior===item))issues.push(check('prior','A predecessor cannot be established.',[item.ref]))
  const source=item.ref.kind==='event'?ctx.events.get(item.id):null
  const targets=cleanIds(source?.targetIds,[source?.platformId]).map(id=>targetFor(ctx.targets,id)).filter(Boolean)
  result.push({ref:item.ref,revision:item.revision,prior:prior&&prior!==item?prior.ref:null,
   supersedes:supersedes?.ref??null,reason:item.reason,status:item.status,targets})
 }
 return result
}

function recordedComparison(record,items,documents,attempts,ctx,work){
 if(!publicRow(record,ctx)||record.changeId!=null&&record.changeId!==work.id)return null
 const unknown=[]
 const find=r=>{
  if(!publicRow(r,ctx)||!identifier(r.id)||!identifier(r.kind))return null
  const source=r.kind==='document'?documents.included.find(d=>d.id===r.id):
   r.kind==='attempt'?attempts.find(a=>a.attemptId===r.id&&a.taskId===r.taskId):
   items.find(i=>i.ref?.kind===r.kind&&i.id===r.id)
  if(!source||!source.revision||source.revision!==r.revision)return null
  return {...ref(r.kind,r.id),revision:source.revision,title:source.title??null,summary:source.summary??null,
   taskId:source.taskId??null,destination:source.destination??null}
 }
 const before=find(record.before),planned=find(record.planned),actual=find(record.actual)
 const parts=[before,planned,actual].filter(Boolean)
 if(parts.length<3)unknown.push(check('missing','A referenced version is missing or unavailable.'))
 const subjects=new Set(parts.map(r=>r.taskId??r.kind+':'+r.id))
 const keys=['platformId','device','environment','state','theme','orientation']
 const sides=[record.before,record.planned,record.actual].filter(Boolean)
 const different=keys.some(key=>new Set(sides.map(s=>s[key]??null)).size>1)
 const comparable=subjects.size===1&&parts.length>=2&&!different
 if(!comparable)unknown.push(check('scope','The records do not establish a comparable object and target.'))
 const changed=comparable?parts.filter(r=>r.revision!==parts[0].revision).map(r=>ref(r.kind,r.id)):[]
 return {kind:'records',before,planned,actual,changed,unknown,status:unknown.length?'Partial':'Recorded',example:false}
}

export function changeHistoryData(ctx,register,road,requirements,validation,implementation,execution){
 const {project,snapshot,options}=ctx
 const group=ctx.groups.get(options.change)
 const work=publicRow(group,ctx)?ctx.work.get(options.change):null
 const changes=register.items.filter(w=>publicRow(ctx.groups.get(w.id),ctx)&&identifier(w.id))
  .map(w=>({id:w.id,title:shareText(w.title)||w.id,status:w.status,stage:w.stage,progress:w.progress,
   destination:intent('change-history',{change:w.id})}))
 const base={work:null,title:null,revision:snapshot.revision,example:false,state:'empty',reason:null,changes,
  items:[],attempts:[],revisionLinks:[],notes:[],comparison:null,issues:[],canEdit:false,
  actions:{origin:intent('all-developments'),workspace:intent('Knowledge',{},'workspace')},
  documents:{included:[],unavailable:[],conflicts:[],omitted:null},summary:{total:0,visible:0,undated:0,partial:false,
   progress:null,passed:null,applicable:null,open:null}}
 if(!work)return historySelection({...base,state:ctx.workState==='pending'?'pending':options.change==null?'empty':'unavailable',
  reason:'Choose an available development to inspect its history.'},ctx,null)
 const id=work.id,issues=[]
 const session=implementationSession(ctx,work)
 const example=!!session||snapshot.mode==='demo'&&ctx.input.id==='development-demo'&&id==='CHG-002'
 const denied=evidenceDenied(ctx)||ctx.options.canReadHistory===false
 const documents=options.canReadHistory===false?base.documents:session?examplePackage().documents:handoffDocuments(ctx,work)
 const attempts=denied?[]:attemptRecords(ctx,work,execution.ledger)
 const raw=ctx.options.canReadHistory===false?[]:example?exampleHistory(work,road,denied):
  historyRecords(ctx,work,group,documents,attempts,requirements,issues,denied)
 const items=raw.map((item,order)=>({...item,order,detailTitle:item.detailTitle??item.title,detail:item.detail??item.summary}))
 if(work.conflict)issues.push(check('transition','Conflicting transitions prevent a current stage decision.'))
 if(denied)issues.push(check('restricted','Access to part of this history is restricted.'))
 issues.push(...documents.conflicts)
 const revisionLinks=revisions(ctx,items,issues)
 const comparison=denied?null:example?items.find(i=>i.comparison?.kind==='attempts')?.comparison??null:
  recordedComparison(publicRow(group.changeHistory,ctx)?group.changeHistory.comparison:null,items,documents,attempts,ctx,work)
 const notes=items.filter(r=>r.ref?.kind==='note'||!example&&r.category==='notes')
  .map(r=>({id:r.id,revision:r.revision,prior:revisionLinks.find(l=>l.ref===r.ref)?.prior??null,
   text:r.summary??r.title,at:r.at,state:r.status??'Recorded'}))
 const canEdit=!!session&&!denied&&!ctx.input.readOnly&&!options.readOnly&&options.canEdit!==false&&!snapshot.offline
 const target=example?road.tasks.find(t=>t.id===(id==='CHG-001'?'T07':'T12'))?.destination:implementation.actions.task
 const actions={...base.actions,origin:returnTo(ctx,work,attempts,validation,issues),task:target??null,
  validation:intent('final-validation',{change:id,criterion:validation.selection.criterion,target:validation.selection.target}),
  handoff:intent('completion-handoff',{change:id}),knowledge:documents.included[0]?.destination??null,
  requirements:intent('requirements',{change:id}),discovery:intent('discovery',{change:id}),design:intent('design',{change:id})}
 const title=shareText(work.title)||id
 const partial=!!issues.length
 const summary={total:items.length,visible:items.length,undated:items.filter(i=>!i.at).length,partial,progress:work.progress,
  passed:validation.summary.passed,applicable:validation.summary.applicable,open:validation.summary.open}
 const source={...base,work:{id,title,status:work.status,stage:work.stage,progress:work.progress,bucket:work.bucket},
  title,items,revisionLinks,notes,canEdit,comparison,attempts,example,actions,documents,summary,issues,
  state:options.canReadHistory===false?'unavailable':partial?'partial':items.length?'ready':'empty',
  reason:issues[0]?.reason??(!items.length?'No attributable history is available.':null)}
 return historySelection(source,ctx,session?.base??project.id)
}
