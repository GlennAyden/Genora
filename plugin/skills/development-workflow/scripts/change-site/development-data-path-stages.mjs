import {list,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'

// These aliases describe known destinations, never a default sequence or status.
const destinations=new Map([
 ['discovery','Goal','Reproduce','Reference','Existing feature','Trigger','Baseline','Objective','Scope'],
 ['requirements','Added needs','Source documents','Contract'],
 ['impact-analysis','Impact','Diagnosis','Dependencies','Read-only inspection'],
 ['design','Design update','Alternatives','Direct revision'],
 ['design-decision','Decision','Prototype'],
 ['planning','Migration & rollback'],
 ['implementation','Fix','Data change','Writing'],
 ['final-validation','Validation','Verification','Findings','Visual & behavior tests','Service checks','Regression','Integration tests','Integrity check','Compatibility','Review'],
 ['completion-handoff','Handoff','Closure','Outcome']
].flatMap(([key,...aliases])=>[key,...aliases].map(label=>[slug(label),key])))
const canonical=new Map([['impact','impact-analysis'],['validation','final-validation'],['handoff','completion-handoff'],
 ['decision','design-decision'],['goal','discovery'],['verification','final-validation']])
const sections={discovery:'proposal',requirements:'proposal','impact-analysis':'impact',design:'plan','design-decision':'plan',
 planning:'plan',implementation:'implementation','final-validation':'validation','completion-handoff':'review'}
const stateOf=new Map([['done','done'],['completed','done'],['active','current'],['current','current'],['in-progress','current'],
 ['upcoming','upcoming'],['planned','upcoming'],['skipped','skipped'],['not-applicable','skipped'],['review','review'],
 ['needs-review','review'],['proposed','proposed']])
function slug(value){
 return safeText(value)?.trim().toLowerCase().replace(/\s*&\s*/g,'-').replace(/\s+/g,'-')||null
}
export function stagePage(label){
 return destinations.get(slug(label))??null
}
const keyOf=label=>canonical.get(slug(label))||slug(label)
export const texts=values=>list(values).map(safeText).filter(Boolean)
export function refs(values){
 const map=new Map()
 for(const row of rows(values)){
  const id=safeText(row.id),kind=safeText(row.kind)
  if(!id||!kind)continue
  const section=safeText(row.section),revision=safeText(row.revision)
  map.set(JSON.stringify([kind,id,section,revision]),{kind,id,...section&&{section},...revision&&{revision}})
 }
 return [...map.values()]
}

function documented(group,page){
 return rows(group?.parts).filter(p=>p.section===sections[page]&&group.docs?.includes?.(p.docId)&&
  !(page==='implementation'&&p.planned)).map(p=>({...ref('document',p.docId),section:p.anchor}))
}

function normalize(value,position,group,proposed){
 const row=typeof value==='string'?{label:value}:value
 if(!row||typeof row!=='object')return null
 const label=safeText(row.label)||safeText(row.name)||safeText(row.key)
 const key=safeText(row.key)||keyOf(label)
 if(!key||!label||key.length>256)return null
 const page=stagePage(row.page??key)??stagePage(label)
 const state=stateOf.get(slug(row.state??row.status))||'unknown'
 const skipped=row.applies===false||state==='skipped'
 const source=refs([...rows(row.source),...documented(group,page)])
 return {id:key,key,label,order:Number.isSafeInteger(row.order)&&row.order>=0?row.order:position+1,
  applies:skipped?false:row.applies===true||!['unknown','proposed'].includes(state)?true:null,
  state:skipped?'skipped':proposed?'proposed':state,reason:safeText(row.reason),source,page,
  inspector:{key,goal:safeText(row.goal),owner:safeText(row.owner),inputs:refs(row.inputs),outputs:refs(row.outputs),
   decisions:refs([...rows(row.decisions),...cleanIds(row.decisionIds).map(id=>ref('decision',id))]),
   prerequisites:texts(row.prerequisites),
   blockers:rows(row.blockers).filter(b=>safeText(b.reason)).map(b=>({code:safeText(b.code),reason:safeText(b.reason),refs:refs(b.refs)}))}}
}

export function stageRows({path,group,work,proposal,revisit,issues,review,readOnly}){
 const actual=work&&!work.conflict?safeText(path.currentStage)||work.stage:null
 const declared=list(path.stages)
 const raw=declared.length?declared:actual?[{label:actual,state:'current'}]:[]
 const normalized=raw.map((step,i)=>normalize(step,i,group,proposal)).filter(Boolean)
 const byKey=uniqueIndex(normalized)
 const stages=[...byKey.values()].sort((a,b)=>a.order-b.order)
 const incomplete=stages.length!==raw.length
 if(incomplete)issues.push({code:'invalid-stage',reason:'Some stage keys are missing or duplicated.',refs:[]})
 const resolve=key=>byKey.get(key)?.key??byKey.get(keyOf(key))?.key??
  stages.find(s=>slug(s.label)===slug(key))?.key??null
 const current=new Set(stages.filter(s=>s.state==='current').map(s=>s.key))
 const declaredKey=resolve(actual)
 if(declaredKey)current.add(declaredKey)
 const conflict=!!work?.conflict||current.size>1||!!actual&&!declaredKey||
  declaredKey&&['done','skipped'].includes(byKey.get(declaredKey).state)
 if(conflict)issues.push({code:'stage-conflict',reason:'The current stage cannot be resolved from the recorded transitions.',refs:[]})
 const currentStage=!conflict&&work?[...current][0]??null:null
 const marked=new Set(revisit.map(resolve).filter(Boolean))
 if(revisit.some(k=>!resolve(k)))issues.push({code:'unknown-revisit',reason:'A stage marked for review is no longer in the path.',refs:[]})
 for(const step of stages){
  if(conflict&&step.state==='current')step.state='unknown'
  if(step.key===currentStage){step.state='current';step.applies=true}
  step.needsReview=marked.has(step.key)||step.state==='review'
  if(marked.has(step.key)&&step.key!==currentStage&&step.applies!==false)step.state='review'
  const params={change:work?.id,stage:step.key}
  if(step.page==='implementation'&&review?.taskId)Object.assign(params,{task:review.taskId,attempt:review.attemptId})
  const allowed=step.page&&!conflict&&step.applies!==false&&!(readOnly&&step.page==='implementation')
  step.action=allowed?intent(step.page,params):null
 }
 return {currentStage,stages,revisit:[...marked],conflict:!!conflict}
}
