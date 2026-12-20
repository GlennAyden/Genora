import {readCode} from './code-view.mjs'
import {consumerWalk} from './code-consumers.mjs'
import {comparison} from './simulation-contract.mjs'
import {diagnostic,statusLabel} from './ui-labels.mjs'
import {traceConsumers} from './consumer-graph.mjs'

// The Studio and test planner share edge direction. Additional edges below
// express physical file imports and relationships used only for display.
const support=new Set(['cases','findings','runs','evidence','documents','events','requirements','criteria','decisions','constraints','lessons','tasks','controls','releases','goals','projects'])
export function pathGroup(type){
 if(['cases','findings','runs','evidence'].includes(type))return 'Testing & evidence'
 if(support.has(type))return 'Project records'
 if(['implementations','endpoints','services','entities','components','actions','bindings','screens','modules','code','targets','views','flows','prototypes','features'].includes(type))return 'Implementation & product'
 return 'Other references'
}
export function pathTo(node,byId){
 const path=[],visited=new Set()
 while(node&&!visited.has(node.id)){
  visited.add(node.id)
  path.unshift(node)
  node=byId.get(node.via)
 }
 return path
}
export function traceImpact(m,id){
 const {registry={},testing={},architecture,features=[],findings=[]}=m.content||{}
 const {entries=[],links=[]}=registry
 const type=new Map(entries.map(x=>[x.id,x.type]))
 const adjacency=new Map(),seen=new Set([id]),chain=[],limits=[]
 const add=(a,b,k)=>{
  if(!adjacency.has(a))adjacency.set(a,[])
  adjacency.get(a).push({id:b,field:k})
 }
 traceConsumers(links,k=>type.get(k),seen,add)
 for(const {from,to,field:k} of links){
  if(['imports','source','testFile','codePrototype','prototypeImage','designAssetId','actualAssetId','uses','depends'].includes(k))add(to,from,k)
  if(k==='platformId'&&type.get(from)==='implementations')add(from,to,k)
  if(k==='source'&&from===id)for(const edge of links)if(edge.field==='imports'&&edge.to===to)add(id,edge.from,'imports')
 }
 chain.push({id,depth:0})
 for(const node of chain)for(const edge of adjacency.get(node.id)||[]){
  if(seen.has(edge.id))continue
  seen.add(edge.id)
  chain.push({...edge,via:node.id,depth:node.depth+1})
 }
 chain.shift()
 const impacted=new Set(features.filter(f=>seen.has(f.id)||[f.screens,f.endpointIds,f.criteria,f.taskIds].some(ids=>ids?.some(k=>seen.has(k)))).map(x=>x.id))
 for(const i of m.implementations||[])if(seen.has(i.id)&&i.featureId)impacted.add(i.featureId)
 const cases=testing.caseInfo||{},tests=[],gates=[],risks=[]
 const linked=x=>x.featureIds?.some(f=>impacted.has(f))
 for(const [k,x] of Object.entries(cases))if(linked(x))seen.add(k)
 const bugs=findings.filter(f=>seen.has(f.id)||seen.has(f.targetId)||seen.has(f.regressionCaseId||f.regression?.caseId))
 const byCase=new Map()
 for(const f of bugs){
  const test=f.regressionCaseId||f.regression?.caseId
  risks.push(f.id+' · '+f.name+' · '+(test||'no regression test mapped'))
  if(test){
   seen.add(test)
   if(!byCase.has(test))byCase.set(test,[])
   byCase.get(test).push(f.id)
  }
 }
 const byId=new Map(chain.map(x=>[x.id,{...x,group:pathGroup(type.get(x.id))}]))
 const runs=new Map((m.runs||[]).map(x=>[x.id,x]))
 const testNames=new Map((m.cases||[]).map(x=>[x.id,x.name]))
 const results=new Map()
 for(const row of m.content?.environmentResults||[]){
  if(!results.has(row.caseId))results.set(row.caseId,[])
  const run=runs.get(row.runId)
  const outdated=row.result==='unverified'||!!testing.runIssues?.[row.runId]?.length||run?.evidenceIds?.some(k=>m.content.evidenceState?.[k]&&m.content.evidenceState[k]!=='Valid')
  results.get(row.caseId).push({...row,run,outdated})
 }
 for(const k of new Set([...Object.keys(cases),...testNames.keys(),...byCase.keys()]))if(seen.has(k)){
  const x=cases[k]||{},bugIds=byCase.get(k)||[],regression=x.regression||bugIds.length>0
  const targets=results.get(k)||[]
  const failed=['Gagal','Failed','failed'].includes(x.status)||targets.some(t=>['failed','blocked'].includes(t.result))
  tests.push({id:k,name:testNames.get(k),status:x.status,bugIds,targets,regression,
   priority:failed?0:regression?1:byId.has(k)?2:3,reason:regression?'Permanent regression test':byId.has(k)?'Linked dependency':'Affected feature'})
 }
 tests.sort((a,b)=>a.priority-b.priority)
 const gaps=(testing.matrix||[]).filter(x=>impacted.has(x.featureId)&&x.required&&x.status!=='Lulus'&&x.status!=='Passed')
 for(const f of features.filter(x=>impacted.has(x.id))){
  const blockers=new Set([...(f.readiness?.before||[]),...(f.readiness?.after||[])].map(x=>diagnostic(x)))
  const unknown=[]
  if(typeof f.readiness?.done!=='boolean')unknown.push('Readiness criteria unavailable.')
  for(const x of gaps.filter(x=>x.featureId===f.id)){
   const gap=x.kind+' · '+statusLabel(x.status)
   risks.push(f.id+' · '+gap)
   blockers.add('Required test · '+gap)
  }
  const targetIssues=new Set()
  for(const t of tests)if(cases[t.id]?.featureIds?.includes(f.id)){
   for(const r of t.targets)if(r.required&&(r.result!=='passed'||r.outdated))
    targetIssues.add([t.id,r.platformId,r.device,r.environment,r.outdated?'Retest required':r.result].filter(Boolean).join(' · '))
  }
  for(const control of m.controls||[])if(control.affectedIds?.some(k=>k===f.id||seen.has(k))){
   const state=m.content.technical?.find(g=>g.point===36)?.items?.find(x=>x.id===control.id)
   if(state?.level==='issue')blockers.add(control.id+' · '+control.name)
   else if(state?.level!=='verified')unknown.push(control.id+' · control evidence unconfirmed')
  }
  gates.push({id:f.id,name:f.name,blockers:[...blockers],targetIssues:[...targetIssues],unknown,assessed:typeof f.readiness?.done==='boolean',ready:!!f.readiness?.done&&!blockers.size&&!targetIssues.size})
 }
 if(!chain.length)limits.push('No consumers mapped in the registry. Other dependencies may exist.')
 if(!tests.length)limits.push('No confirmed test links.')
 if(!gates.length)limits.push('No linked features to assess.')
 if(!architecture||architecture.nonRelative||architecture.skipped?.length||architecture.dependencyGaps?.length)limits.push('Some code dependencies are outside the scope of analysis.')
 limits.push('Based on recorded relationships and current test results. Simulations do not run tests or release changes.')
 return {chain:[...byId.values()],byId,tests,bugs,gaps,gates,risks,limits,entry:entries.find(x=>x.id===id)}
}
function columnReview(m,id,change,limits){
 const entity=m.entities?.find(n=>n.id===id)
 const fields=[...change.removed||[],...change.changed||[]]
 if(!entity||!fields.length)return []
 const flow=m.content.flow
 if(!flow?.code){limits.push('No code projection for these columns. Review all recorded consumers.');return []}
 const index=readCode(flow)
 const source=entity.source?.replaceAll('\\','/').replace(/^\.\//,'').split('#')[0].replace(/:\d+(?::\d+)?$/,'')
 if(fields.length>12)limits.push('Only the first twelve changed columns have individual traces.')
 return fields.slice(0,12).map(field=>{
  const matches=index.nodes.filter(n=>n.kind==='column'&&n.label===entity.name+'.'+field&&(!source||n.path===source))
  const base={field,change:change.removed.includes(field)?'remove':'change'}
  if(matches.length!==1)return {...base,consumers:[],status:'No unique declaration'}
  const selected=matches[0],{queue,byId,limits:notes}=consumerWalk(index,selected)
  for(const reason of notes)if(!limits.includes(reason))limits.push(reason)
  return {...base,id:selected.id,status:'Static candidates only',revision:index.revision,total:queue.length-1,
   consumers:queue.slice(1,41).map(({id,distance,relation,via,confidence})=>({id,distance,relation,via,confidence,label:byId.get(id).label}))}
 })
}
export function simulate(m,scenario,scope=traceImpact(m,scenario.id)){
 const change=comparison(m,scenario,scope.entry)
 const {mode,assumption}=change
 const limits=[...scope.limits],breaking=[]
 const consumers=scope.chain.filter(x=>x.depth===1&&x.group==='Implementation & product')
 const proposed=['add','change','remove'].includes(mode)
 const mismatch=!!change.mismatches?.length
 if(mode==='remove'&&consumers.length)breaking.push('Removal may disrupt '+consumers.length+' direct product or implementation reference'+(consumers.length===1?'':'s')+'.')
 if(mode==='change'){
  if(mismatch)breaking.push(...change.mismatches)
  else if(change.removed?.length)breaking.push('Removed columns · '+change.removed.join(', '))
  else breaking.push('Review '+(scenario.field||'contract')+' compatibility with mapped consumers.')
  if(change.unmapped?.length)limits.unshift('Unmapped IDs · '+change.unmapped.join(', '))
  if(!change.known)limits.unshift('The previous value is unknown. The contract impact is an estimate.')
 }
 if(mode==='same'||mode==='unknown')limits.unshift(assumption)
 if(mode==='add')limits.unshift('No integration evidence for the new consumer. Check load, permissions, and compatibility.')
 const assessment=mismatch?'Declared type mismatch':mode==='same'?'No change':mode==='baseline'?'Current revision':!proposed?'Not assessed':
  mode==='add'?'New consumer · unverified':!consumers.length||change.unmapped?.length?'Insufficient mapping':'Potential incompatibility'
 const columns=mode==='change'&&scenario.field==='columns'?columnReview(m,scenario.id,change,limits):[]
 return {...scope,columns,change,assessment,proposed,consumers,assumption,breaking,limits,
  gates:scope.gates.map(g=>({...g,simulatedReady:false,additional:mismatch?breaking:[],
   outcome:!proposed?assessment:mismatch?'Blocked by declaration':'Unverified'}))}
}
