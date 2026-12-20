import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {decisionExample} from './development-data-design-decision-demo.mjs'
import {decisionRecords} from './development-data-design-decision-records.mjs'
import {selectDesignDecision} from './development-data-design-decision-state.mjs'

function consequences(ctx,design,road,record){
 const {screen,variant}=design.selection
 const scoped=uniqueIndex(road.tasks.filter(t=>design.work.taskIds.includes(t.id)))
 const affected=new Set([screen.id,variant.viewId].filter(Boolean))
 const declared=uniqueIndex(ctx.input.tasks)
 const tasks=[]
 for(const [id,t] of scoped){
  const raw=declared.get(id)
  const direct=cleanIds(raw?.screenIds,raw?.viewIds,raw?.relatedIds,[raw?.screenId,raw?.viewId])
  const matched=direct.some(key=>affected.has(key))&&(!raw?.viewId||raw.viewId===variant.viewId)&&
   (!raw?.platformId||raw.platformId===variant.platformId)&&(!raw?.screenId||raw.screenId===screen.id)
  if(design.example?!(variant.screenId==='SCR-LP'&&id===design.active?.taskId):!matched)continue
  tasks.push({id,title:t.title,status:t.status,destination:t.destination})
 }
 const decisions=rows(ctx.workspace.design.decisions).filter(d=>d.id&&d.affectedIds.includes(screen.id)&&
  (!record.visual.at||d.at===record.visual.at))
 const official=record.visual.at&&decisions.length===1?ref('decision',decisions[0].id):null
 const cases=cleanIds(record.proposal?.caseIds,tasks.flatMap(t=>scoped.get(t.id).caseIds))
 const recheck=refs([...cases.map(id=>ref('case',id)),...tasks.map(t=>ref('task',t.id))])
 return {affected:record.scope,taskIds:tasks.map(t=>t.id),tasks,recheck,decision:official}
}

function sources(design,record){
 const {variant:v}=design.selection
 const params={item:v.screenId,variant:v.viewId,device:v.device,state:v.state,platform:v.platformId}
 const link=tab=>intent('Design',{tab,...params},'workspace')
 const desktop=design.example&&v.device==='Desktop'
 const comparison=!!record.comparison.actual||desktop
 return {design:intent('design',{change:design.work.id}),workspace:design.actions.workspace,
  history:design.actions.history,task:design.actions.task,planning:intent('planning',{change:design.work.id}),
  compare:comparison?link('Compare'):null,exploration:record.options.length?link('Exploration'):null,
  prototype:desktop||!design.example&&(record.comparison.planned||record.comparison.prototype)?link('Prototype'):null}
}

export function designDecisionData(ctx,design,road,proofs){
 const {work,title,active,revision,example}=design
 const {variant,screen,reference,references}=design.selection
 const issues=[...(design.inspector?.limitations??[])]
 const actions={design:work?intent('design',{change:work.id}):null,workspace:design.actions.workspace,
  compare:null,exploration:null,prototype:null,history:design.actions.history,task:null,planning:design.actions.planning}
 const base={work,title,active,revision,example,issues,context:null,contextKey:null,mode:null,screen:null,variant:null,
  reference:null,references:[],visual:{optionId:null,at:null,reason:null,scope:[],state:'Unavailable'},
  proposal:null,prototype:null,prototypeSourceId:null,evidence:null,options:[],candidate:null,phase:'idle',viewedOptionId:null,
  canPreview:false,canChoose:false,canCompare:false,actions,baseActions:actions,comparison:null,baseline:null,
  consequences:{affected:[],taskIds:[],tasks:[],recheck:[],decision:null}}
 if(!work||!variant||!screen||!design.actions.decision)
  return {...base,state:design.state==='pending'?'pending':'unavailable',
   reason:design.selection.reason||design.reason||'Choose an unambiguous screen and variant in Design.'}
 const record=example?decisionExample(design):decisionRecords(ctx,design,proofs,issues)
 const {mode,options,visual,prototype,comparison,proposal,explorationId}=record
 const context={changeId:work.id,screenId:screen.id,viewId:variant.viewId,key:variant.key,
  target:variant.target,platformId:variant.platformId,device:variant.device,state:variant.state,theme:variant.theme,
  orientation:variant.orientation,width:variant.width,height:variant.height,explorationId,mode}
 const contextKey=JSON.stringify([ctx.project.id,work.id,screen.id,variant.key,explorationId,revision,variant.revision,
  visual.at,visual.optionId,prototype?.revision,prototype?.approvedRevision])
 const baseActions=sources(design,record)
 const canPreview=!!(example&&design.canCorrect&&revision&&!variant.missing)
 const evidence=record.evidence??{title:comparison.comparable?'Matching capture':'Evidence limits',
  summary:comparison.reason??'The recorded comparison applies only to this variant.'}
 // A rejected scope or older prototype cannot retain an approval badge
 // just because its exported image still matches a file name.
 const currentReferences=references.map(r=>r.approval&&
  (r.kind==='prototype'?!prototype?.current:r.approval.id!==visual.optionId)?
  {...r,approval:null,validity:'unverified'}:r)
 if(record.archiveCapture)currentReferences.push(record.archiveCapture)
 const page={...base,context,contextKey,mode,variant,screen,reference:currentReferences[references.indexOf(reference)]??null,
  references:currentReferences,visual,options,prototype,proposal,
  prototypeSourceId:record.prototypeSourceId??null,
  comparison,baseline:comparison,evidence,canPreview,canCompare:!!baseActions.compare,canChoose:canPreview&&!!proposal,
  consequences:consequences(ctx,design,road,record),actions:baseActions,baseActions,
  state:issues.length?'partial':'ready',reason:issues[0]?.reason??null}
 return ctx.options.decisionSelection?selectDesignDecision(page,ctx.options.decisionSelection):page
}
