import {featureIndex} from './feature-index.mjs'
import {recentEvents,criterionStatus,featureItems,records,caption,groupBy as by} from './product-data.mjs'
import {statusLabel} from './ui-status.mjs'

export const metrics={
 all:'Total features',progress:'In progress',verified:'Verified',attention:'Needs attention'
}
export const fields=['q','role','platform','stage','verification','issues','dependency','sort','group','metric','preview','detail','origin']
export const distinct=values=>[...new Set(values.filter(Boolean))]
const context=['explore_q','explore_group','xp_from']
export const featureDefaults=point=>Object.fromEntries(fields.map(key=>[key,key==='group'&&point==='09'?'stage':'']))
export function readFilters(params){
 const state=featureDefaults(params.get('point'))
 for(const key of fields)state[key]=params.get('ft_'+key)??state[key]
 for(const key of context)if(params.has(key))state[key]=params.get(key)
 return state
}
export function hasFeatureFilters(state,point){
 const defaults=featureDefaults(point)
 return fields.some(k=>!['preview','detail','origin'].includes(k)&&(state[k]??defaults[k])!==defaults[k])
}
export const featureAnchor=point=>point==='08'?'#dependencies':point==='09'?'#lifecycle':''
export function featureURL(state={},id,point,focus,scroll){
 const params=new URLSearchParams({view:id?'FeaturePassport':'Features'})
 if(id)params.set('feature',id)
 if(point)params.set('point',point)
 if(point==='09')params.set('ft_group',state.group??'stage')
 for(const key of context)if(state[key])params.set(key,state[key])
 for(const key of fields)if(state[key])params.set('ft_'+key,state[key])
 if(focus)params.set('ft_focus',focus)
 if(focus&&scroll!=null&&Number.isFinite(+scroll))params.set('ft_y',String(+scroll))
 return '?'+params
}
export function featureRows(m,only){
 const c=m.content||{},targets=records(m.targets),tasks=records(m.tasks)
 const matrix=by(c.testing?.matrix,'featureId'),results=by(c.environmentResults,'caseId')
 const linked=by(c.findings,'regressionCaseId'),allFindings=records(c.findings)
 const criteria=records(m.criteria)
 const index=featureIndex(m)
 const events=records(recentEvents(m))
 const order=new Map([...events.keys()].map((id,i)=>[id,i]))
 const featureNames=records(c.features)
 const related=ids=>Array.isArray(ids)?distinct(ids).map(id=>({id,name:featureNames.get(id)?.name,available:featureNames.has(id)&&!!c.passports?.[id]})):null
 return featureItems(m,only).map(f=>{
  const data=c.passports?.[f.id],scope=data?.scope||{}
  const rows=matrix.get(f.id)||[]
  const cases=distinct([...rows.flatMap(row=>row.caseIds||[]),...(scope.cases||[])])
  const runs=cases.flatMap(id=>results.get(id)||[])
  const findingIds=distinct([...(scope.findings||[]),...cases.flatMap(id=>(linked.get(id)||[]).map(x=>x.id))])
  const findings=findingIds.map(id=>allFindings.get(id)).filter(Boolean)
  const open=findings.filter(x=>x.state==='Open')
  const failed=runs.filter(r=>['failed','blocked'].includes(r.result))
  const ids=distinct([...(scope.targets||[]),...runs.map(r=>r.platformId),...findings.map(x=>x.platformId)])
  const platforms=ids.map(id=>({id,name:caption(targets.get(id))||id}))
  const needs=related(data?.dependsOn??f.dependsOn),consumers=related(data?.consumers)
  const dependencies=[needs?.length&&'Depends on',consumers?.length&&'Used by'].filter(Boolean)
  const stageHistory=distinct(data?.events||[]).map(id=>events.get(id))
   .filter(e=>e?.affectedIds?.includes(f.id)&&(e.fromStage||e.toStage))
   .sort((a,b)=>order.get(a.id)-order.get(b.id))
  const work=f.taskIds.map(id=>tasks.get(id)).filter(Boolean)
  const blocked=work.some(task=>task.status==='Blocked')
  const stage=f.lifecycle||'Not recorded'
  const verification=statusLabel(criterionStatus(f))
  const flags={all:true,progress:stage.toLowerCase()==='in progress',verified:statusLabel(f.status)==='Verified',attention:!!(open.length||failed.length||blocked)}
  const issues=[open.length&&'Open findings',failed.some(x=>x.result==='failed')&&'Failed tests',failed.some(x=>x.result==='blocked')&&'Blocked tests',blocked&&'Blocked tasks'].filter(Boolean)
  const criteriaText=f.criteria.map(id=>[id,criteria.get(id)?.text].filter(Boolean).join(' · '))
  return {...f,needs,consumers,stageHistory,stage,verification,flags,issues,dependencies,platforms,rows,runs,findings,open,failed,criteriaText,
   work,cases,...index(f,data||{},cases,runs,findings,platforms)}
 })
}
export function selectFeatures(items,s){
 const q=s.q?.trim().toLowerCase()
 const rows=items.filter(f=>
  (!q||f.index.includes(q))&&(!s.role||f.roles.includes(s.role))&&
  (!s.platform||f.platforms.some(t=>t.id===s.platform))&&
  (!s.stage||f.stage===s.stage)&&(!s.verification||s.verification===f.verification)&&
  (!s.issues||f.issues.includes(s.issues))&&(!s.dependency||f.dependencies.includes(s.dependency))&&
  (!Object.hasOwn(metrics,s.metric)||f.flags[s.metric]))
 const name=(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})
 if(s.sort==='name')rows.sort(name)
 if(s.sort==='attention')rows.sort((a,b)=>Number(b.flags.attention)-Number(a.flags.attention)||name(a,b))
 if(s.sort==='id')rows.sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}))
 // Keep the selected sort for all related results, even within grouped lists.
 const exact=q?rows.findIndex(f=>f.id.toLowerCase()===q):-1
 if(exact>0)rows.unshift(...rows.splice(exact,1))
 return ['stage','verification'].includes(s.group)?by(rows,s.group):new Map([['',rows]])
}
