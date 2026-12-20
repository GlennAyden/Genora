import {intent,ref} from './development-data-context.mjs'
import {validationIntent} from './development-data-requirements-checks.mjs'
import {check} from './development-data-planning-checks.mjs'
import {handoffDocuments,handoffReleases,closureFor,continuation,shareText} from './development-data-completion-handoff-sources.mjs'
import {purposes,recipients,draftFor} from './development-data-completion-handoff-draft.mjs'
import {closureExample,examplePackage} from './development-data-completion-handoff-demo.mjs'
import {handoffSelection} from './development-data-completion-handoff-selection.mjs'

function openChecks(validation,criteria){
 const open=new Set(validation.summary.openIds)
 const limits=criteria.filter(c=>open.has(c.id)).map(c=>check('criterion',c.reason||c.state,
  [ref('criterion',c.id)],c.destination))
 if(validation.summary.partial)limits.push(check('scope','The agreed scope has incomplete coverage.'))
 if(!limits.length&&validation.goalOutcome.status!=='ready')
  limits.push(check('goal','Review the recorded goal before closure.'))
 return limits
}

export function completionHandoffData(ctx,register,discovery,implementation,validation,refresh){
 const {revision}=ctx.snapshot
 const source=validation.work
 const empty={title:validation.title,state:validation.state,stage:'active',reason:validation.reason,revision,work:null,
  example:false,completedExample:null,completedCount:register.counts.completed,canSimulate:false,issues:[],
  result:null,closure:null,criteria:[],summary:validation.summary,followUp:null,handoff:null,
  documents:{included:[],unavailable:[],omitted:null,conflicts:[]},release:[],preview:{allowed:false,canCopy:false,text:null},
  actions:{},purposes:[],recipients:[],selection:null,actionReason:null,copyRequested:false}
 if(!source)return empty
 const change=source.id,group=ctx.groups.get(change)
 const example=validation.example&&ctx.snapshot.mode==='demo'
 const {documents,release}=example?examplePackage():
  {documents:handoffDocuments(ctx,source),release:handoffReleases(ctx,source,group)}
 // Do not pass the complete source list or unrestricted metadata to the draft.
 const work={...source,source:documents.included.map(d=>ref('document',d.id)),title:shareText(source.title)||change,
  goal:shareText(source.goal)}
 const criteria=validation.criteria.map(c=>({...c,destination:validationIntent(change,c.id,
  c.targets.length===1&&!c.targets[0].unavailable?c.targets[0].platformId:null)}))
 const result={work,revision,goal:shareText(validation.scope.goal),outcome:validation.goalOutcome.status,
  targets:validation.scope.targets,openCriteria:validation.summary.openIds,limits:openChecks(validation,criteria)}
 const closure=closureFor(ctx,work,group,validation,implementation)
 const followUp=continuation(ctx,work,group,register,closure)
 const issues=[...documents.conflicts]
 if(closure.conflict)issues.push(check('closure-conflict','The recorded completion conflicts with current evidence or policy.'))
 const actions={history:intent('change-history',{change}),validation:validationIntent(change,
  validation.selected?.id,validation.selection.target),completed:intent('all-developments',{status:'completed'}),
  all:intent('all-developments'),request:closure.archived?null:intent('new-development'),
  prepare:intent('completion-handoff',{change}),task:null,implementation:null,
  knowledge:documents.included[0]?.destination??null,releases:release.length===1?release[0].destination:null,
  workspace:intent('Knowledge',{tab:'Handoff'},'workspace')}
 const canSimulate=example&&!ctx.snapshot.offline&&!ctx.options.readOnly&&!ctx.input.readOnly&&ctx.options.canEdit!==false
 const base={...empty,title:work.title,work,criteria,result,closure,followUp,actions,issues,documents,release,example,canSimulate,
  purposes,recipients}
 const {handoff,access}=draftFor(ctx,group,base,validation,implementation,discovery)
 return handoffSelection(ctx,{...base,handoff},access,canSimulate?closureExample(ctx,register):null,refresh)
}
