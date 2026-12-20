import {intent} from './development-data-context.mjs'
import {rows} from './workspace-data-shared.mjs'
import {impactChains,riskRecords} from './development-data-impact-risk-sources.mjs'
import {riskRetest} from './development-data-impact-risk-retest.mjs'
import {riskExample} from './development-data-impact-risk-demo.mjs'

const notice=(code,reason)=>({code,reason,refs:[]})

// The selection is local to a snapshot. Returning from Quality or a risk
// inspection never changes the parent's visibility, filter or progress.
export function selectImpactRisk(page,{riskId,target,baseRevision}={}){
 const stale=baseRevision!=null&&baseRevision!==page.revision
 const requested=stale?null:riskId===undefined?page.selection.riskId:riskId
 const platform=target===undefined?page.selection.target:target
 const scoped=page.targets.some(t=>t.platformId===platform)?platform:null
 const risk=page.risks.find(r=>r.id===requested)
 const matches=risk&&(!scoped||!risk.targets.length||risk.targets.some(t=>t.platformId===scoped))
 const reason=stale?'The revision changed. Reopen the current impact map.':
  platform!=null&&!scoped?'The requested target is unavailable.':
  requested!=null&&!matches?'The requested risk is unavailable in this scope.':null
 const selection={...page.selection,riskId:!reason&&matches?requested:null,target:stale?null:scoped,
  focus:stale?null:page.selection.focus,reason}
 return {...page,selection}
}

export function impactRiskData(ctx,map,road,proofs){
 const {work,active,title,revision,example}=map
 const change=work?.id
 const selection={riskId:null,focus:map.selection.focus,filter:map.selection.filter,viewMode:map.selection.viewMode,
  target:map.selection.risk?.params.target??null,reason:null}
 const actions={map:intent('impact-analysis',{change}),history:map.actions.history,workspace:map.actions.workspace,
  api:null,task:map.actions.task,retest:null,validation:work?intent('final-validation',{change}):null}
 const base={work,active,title,revision,example,selection,actions,targets:map.targets,canExecute:false,
  state:map.state,reason:map.reason,issues:[],gaps:[],risks:[],impact:[],findings:[],mitigation:[],retest:[]}
 if(!work)return base
 const group=ctx.groups.get(change)
 const config=riskExample(map)??group.impactRisk??{risks:rows(group.risks)}
 const plan=group.testImpact
 const stale=config.revision&&config.revision!==revision||plan?.revision&&plan.revision!==revision
 if(stale||config.private===true||config.shared===false||plan?.private===true||plan?.shared===false)
  return {...base,state:'unavailable',reason:stale?'The recorded risk review belongs to another revision.':'The risk review is restricted.'}
 const issues=map.issues.filter(i=>i.code!=='unconfirmed')
 if(ctx.snapshot.offline)issues.push(notice('offline','Offline snapshot. Later results may be unavailable.'))
 const gaps=map.issues.filter(i=>i.code==='unconfirmed')
 const impact=impactChains(map,config)
 const {risks,mitigation}=riskRecords(ctx,map,config,impact,road,gaps)
 const {findings,retest}=riskRetest(ctx,map,config,road,risks,proofs,gaps)
 const declared=[...map.targets,...risks.flatMap(r=>r.targets),...retest.map(r=>r.target)]
 const targets=[...new Map(declared.filter(t=>t.platformId&&ctx.targets.has(t.platformId)).map(t=>[t.platformId,t])).values()]
 const apis=map.nodes.filter(n=>n.kind==='api'&&n.confirmed)
 if(apis.length===1)actions.api=intent('Architecture',{tab:'Impact',item:apis[0].sourceId},'workspace')
 if(ctx.options.canReadEvidence!==false&&ctx.input.content?.development?.canReadEvidence!==false&&retest.length)
  actions.retest=intent('Quality',{tab:'Retest'},'workspace')
 const present=risks.length||findings.length||retest.length
 const state=!present&&map.state==='pending'?'pending':issues.length||gaps.length?'partial':present?'ready':'empty'
 const reason=present?null:map.reason||'No risk assessment is recorded for this development.'
 const distinct=new Map(gaps.map(g=>[JSON.stringify([g.code,g.refs,g.reason]),g]))
 const page={...base,targets,impact,risks,findings,retest,mitigation,issues,gaps:[...distinct.values()],reason,state}
 return selectImpactRisk(page,ctx.options.riskFilters)
}
