import {safeText} from './workspace-data-shared.mjs'
import {cleanIds,intent,targetFor} from './development-data-context.mjs'
import {check,planText} from './development-data-planning-checks.mjs'
import {evidenceDenied} from './development-data-task-evidence.mjs'
import {validationCriteria} from './development-data-final-validation-assessments.mjs'
import {domainChecks,goalAssessment,scopeBoundary,validationSummary} from './development-data-final-validation-outcome.mjs'
import {bindValidation,exampleCriteria,finalStage} from './development-data-final-validation-selection.mjs'

function resolve(criteria,preferred,example,issues){
 const invalid=reason=>{
  issues.push(check('selection',reason))
  return {selected:null,criterion:null,target:null}
 }
 const {criterion,target}=preferred
 const selected=criterion!=null?criteria.find(c=>c.id===criterion):example?criteria.find(c=>c.id==='AC-2'):
  criteria.find(c=>c.required&&c.state!=='Passed')??criteria[0]
 if(criterion!=null&&!selected||target!=null&&criterion==null)return invalid('The requested criterion is outside this development.')
 const choices=selected?.targets.filter(t=>!t.unavailable)??[]
 if(target!=null&&!choices.some(t=>t.platformId===target))return invalid('The requested target is unavailable for this criterion.')
 return {selected:selected??null,criterion:selected?.id??null,target:target??(choices.length===1?choices[0].platformId:null)}
}

function validationActions(work,selected,target,stage,implementation){
 const change=work.id
 const links=selected?.repairLinks.filter(r=>!target||r.target?.platformId===target)??[]
 const single=new Set(links.map(r=>r.taskId)).size===1?links[0]:null
 const destination=single?.destination
 const history=stage==='failed'&&selected?.id==='AC-2'&&single?.taskId===implementation.focus?.taskId
 const task=history?implementation.actions.task:destination??null
 const checks=selected?.assessments.filter(a=>!target||a.target.platformId===target)??[]
 const quality=checks.length===1?checks[0].destination:null
 return {task,quality,workspace:intent('Quality',{},'workspace'),history:intent('change-history',{change}),
  implementation:single?.implementation??null,requirements:intent('requirements',{change,criterion:selected?.id,target}),
  handoff:intent('completion-handoff',{change})}
}

export function finalValidationData(ctx,road,requirements,implementation,project){
 const {work,title}=requirements
 const change=work?.id,revision=ctx.snapshot.revision
 const marker={projectId:ctx.project.id,changeId:change??null,baseRevision:revision,testingRevision:ctx.snapshot.testingRevision}
 const empty={work,title,scope:null,revision,displayRevision:revision,example:false,stage:null,canSimulate:false,
  state:requirements.state,reason:requirements.reason,criteria:[],assessments:[],checks:[],repairLinks:[],
  summary:{total:null,applicable:null,passed:null,open:null,openIds:[],excluded:null,unmapped:null,partial:true},
  goalOutcome:null,selection:{...marker,criterion:null,target:null,stage:null},selected:null,actions:{},
  issues:[],actionReason:null,implementationSelection:null}
 if(!work)return empty
 const issues=requirements.issues.filter(i=>i.code!=='selection')
 const saved=ctx.options.finalValidationSelection
 const stale=saved&&Object.entries(marker).some(([key,value])=>saved[key]!=null&&saved[key]!==value)
 const preferred=stale?{}:saved??ctx.options
 const boundary=scopeBoundary(ctx,work)
 const hidden=evidenceDenied(ctx)||implementation.detail?.availability.evidence==='denied'
 const example=implementation.example&&!hidden
 const stage=example?finalStage(implementation,preferred):null
 const records=validationCriteria(ctx,requirements,road,boundary.asOf)
 const criteria=example?exampleCriteria(records,stage):records
 const summary=validationSummary(requirements,criteria)
 const assessments=criteria.flatMap(c=>c.assessments)
 const targets=cleanIds(work.targets.map(t=>t.platformId),criteria.flatMap(c=>c.targets.map(t=>t.platformId)))
 const scope={changeId:change,revision:ctx.snapshot.testingRevision,criterionIds:criteria.map(c=>c.id),asOf:boundary.asOf,
  targets:targets.map(id=>targetFor(ctx.targets,id)).filter(Boolean),
  goal:example?'Resume on the phone at the second saved on the laptop.':planText(work.goal)??planText(requirements.scope.summary)}
 const checks=domainChecks(ctx,work,assessments)
 const goalOutcome=goalAssessment(ctx,scope,criteria,summary,boundary,checks)
 const {selected,criterion,target}=stale?{selected:null,criterion:null,target:null}:resolve(criteria,preferred,example,issues)
 if(stale)issues.push(check('selection','The selected evidence belongs to another project, development or revision.'))
 const selection={...marker,stage,criterion,target}
 const actions=validationActions(work,selected,target,stage,implementation)
 const repairLinks=criteria.flatMap(c=>c.repairLinks)
 const canSimulate=example&&revision==='r18'&&!ctx.snapshot.offline&&ctx.options.canEdit!==false&&
  !ctx.options.readOnly&&!ctx.input.readOnly&&['repair','step4','finished','retested'].includes(implementation.stage)&&
  (implementation.canSimulate||implementation.historical)&&!stale
 const state=requirements.state==='pending'?'pending':issues.length||summary.partial?'partial':criteria.length?'ready':'empty'
 const reason=issues[0]?.reason??(criteria.length?null:'No acceptance criteria are available for this development.')
 const page={...empty,state,reason,issues,scope,stage,example,criteria,summary,selected,selection,actions,
  assessments,repairLinks,goalOutcome,checks,canSimulate,implementationSelection:implementation.selection,
  displayRevision:example&&stage==='baseline'?'42313507':safeText(scope.revision)}
 return bindValidation(page,implementation,project)
}
