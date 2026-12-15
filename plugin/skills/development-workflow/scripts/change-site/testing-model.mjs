import {regressionPlan} from './regression-plan.mjs'
import {testImpact} from './test-impact.mjs'

const common=['unit','integration','api','database','e2e']
const unique=values=>[...new Set(values)]
const states={failed:'Gagal',blocked:'Terhambat',unverified:'Perlu diuji ulang',untested:'Belum dijalankan',passed:'Lulus'}
const active=c=>c.kind||'unknown'

function ownership(m,inv,features){
 const owners=new Map()
 function add(id,feature){
  if(!id)return
  if(!owners.has(id))owners.set(id,new Set())
  owners.get(id).add(feature)
 }
 for(const f of features){
  for(const id of [f.id,...f.criteria,...f.screens,...f.endpointIds,...f.taskIds])add(id,f.id)
 }
 for(const x of m.requirements||[])add(x.id,x.featureId)
 for(const i of m.implementations||[])for(const id of [i.id,...i.endpointIds||[],...i.serviceIds||[],...i.screenIds||[]])add(id,i.featureId)
 for(const x of [...m.endpoints||[],...m.screens||[]]){
  for(const fid of owners.get(x.id)||[]){
   for(const id of [x.serviceId,...x.entityIds||[],...x.componentIds||[],...x.actionIds||[]])add(id,fid)
  }
 }
 for(const [id,n] of inv.nodes)if(n.parent)for(const f of owners.get(n.parent)||[])add(id,f)
 for(const x of m.bindings||[])for(const f of owners.get(x.screenId)||[])add(x.id,f)
 return owners
}

const priority=info=>x=>info[x.caseId]?.status==='Lulus'?2:info[x.caseId]?.regression?0:1
export function prioritize(m,inv,ids,paths,caseInfo,options){
 const impact=testImpact(m,inv,ids,paths,options)
 // The graph identifies candidates. A current successful run remains visible as such.
 const order=priority(caseInfo)
 impact.items.sort((a,b)=>order(a)-order(b))
 return impact
}

export function testingModel(m,inv,features,evaluation,changes=[]){
 const {files=[],reports=[],limits=[],discovery={state:'unavailable',declarations:null}}=inv.sources||{}
 const {environmentResults,findings,runIssues}=evaluation
 const owners=ownership(m,inv,features)
 const caseInfo=Object.create(null),matrix=[]
 const cases=m.cases||[]
 const entries=new Map((inv.entries||[]).map(x=>[x.id,x]))
 const regressionIds=new Set(findings.map(f=>f.regressionCaseId).filter(Boolean))
 const rowsByCase=new Map()
 for(const row of environmentResults)if(row.required){
  if(!rowsByCase.has(row.caseId))rowsByCase.set(row.caseId,[])
  rowsByCase.get(row.caseId).push(row)
 }
 const mapped=new Map()
 for(const file of files)for(const id of file.caseIds)mapped.set(id,file)
 for(const c of cases){
  const rows=rowsByCase.get(c.id)||[]
  const mappedIds=new Set([c.targetId,...c.criterionIds,...c.relatedIds||[]])
  for(const id of mappedIds){
   const node=inv.nodes.get(id)
   if(node?.parent)mappedIds.add(node.parent)
   if(node?.type==='endpoints')for(const action of node.item.actionIds||[])mappedIds.add(action)
  }
  for(const b of m.bindings||[])if(mappedIds.has(b.actionId)||mappedIds.has(b.screenId)&&!b.actionId)mappedIds.add(b.id)
  const relatedIds=[...mappedIds]
  const featureIds=unique(relatedIds.flatMap(id=>[...owners.get(id)||[]]))
  const sources=unique(relatedIds.flatMap(id=>{
   const r=entries.get(id),item=inv.nodes.get(id)?.item
   return [item?.source||r?.code,...r?.codeFiles||[]].filter(x=>typeof x==='string')
  }))
  const file=mapped.get(c.id)
  const worst=Object.keys(states).find(key=>rows.some(r=>r.result===key))
  const status=file&&file.found!==true?'Berkas belum terkonfirmasi':states[worst]||'Belum dijalankan'
  caseInfo[c.id]={sourceSignal:inv.sources?.sourceByCase?.get(c.id),featureIds,relatedIds,sources,status,regression:regressionIds.has(c.id)}
 }
 const needs=m.schemaVersion?m.testing?.needs||[]:[]
 for(const f of features){
  const linked=cases.filter(c=>caseInfo[c.id].featureIds.includes(f.id))
  const rules=needs.filter(x=>x.featureId===f.id)
  for(const kind of unique([...common,...linked.map(active),...rules.map(x=>x.kind)])){
   const group=linked.filter(c=>active(c)===kind)
   const rule=rules.find(n=>n.kind===kind)
   const required=!!rule&&rule.state!=='not-applicable'
   const gaps=[]
   const missing=(rule?.criterionIds||[]).filter(id=>!group.some(c=>c.criterionIds.includes(id)))
   const statuses=unique(group.map(c=>caseInfo[c.id].status))
   let status=statuses.length>1?'Sebagian':statuses[0]||'Belum diketahui'
   if(!group.length){
    if(rule?.state==='not-applicable')status='Tidak berlaku'
    else if(rule?.state==='not-created')status='Belum dibuat'
    else if(required)status='Pemetaan belum lengkap'
   }else if(rule&&rule.state!=='required')gaps.push('Tinjau aturan yang berbeda dari kasus terpetakan')
   if(rule?.reason)gaps.push(rule.reason)
   if(rule?.state==='not-created'&&group.length&&status==='Lulus')status='Periksa kebijakan'
   if(missing.length){
    gaps.push('Kriteria tanpa pemetaan · '+missing.join(', '))
    if(status==='Lulus')status='Sebagian'
   }
   if(required&&!group.length)gaps.push('Belum ada kasus terpetakan')
   for(const c of group)if(caseInfo[c.id].status!=='Lulus')gaps.push(c.id+' · '+caseInfo[c.id].status)
   matrix.push({featureId:f.id,kind,caseIds:group.map(c=>c.id),required,status,gaps})
  }
  const unmapped=f.criteria.filter(id=>!linked.some(c=>c.criterionIds.includes(id)))
  if(unmapped.length)matrix.push({featureId:f.id,kind:'criteria',caseIds:[],required:true,status:'Pemetaan belum lengkap',gaps:['Kriteria tanpa kasus · '+unmapped.join(', ')]})
 }
 const roots=changes.filter(id=>!['runs','evidence','documents','releases'].includes(inv.nodes.get(id)?.type))
 const paths=(m.events||[]).filter(e=>roots.includes(e.id)).flatMap(e=>e.changedFiles||[])
 const impact=prioritize(m,inv,roots,paths,caseInfo)
 if(!roots.length)impact.limits=impact.limits.filter(x=>!x.startsWith('Belum ada ID'))
 for(const f of findings){
  if(f.state!=='Open'||!f.regressionCaseId||!caseInfo[f.regressionCaseId]||impact.items.some(x=>x.caseId===f.regressionCaseId))continue
  impact.items.push({caseId:f.regressionCaseId,reason:'Regresi '+f.id+' · '+f.name})
 }
 const requiredCases=new Set(matrix.filter(x=>x.required).flatMap(x=>x.caseIds))
 for(const c of cases){
  const info=caseInfo[c.id]
  if(requiredCases.has(c.id)&&info.status==='Belum dijalankan'&&!impact.items.some(x=>x.caseId===c.id)){
   impact.items.push({caseId:c.id,reason:'Pengujian wajib belum dijalankan'})
   continue
  }
  if(!roots.includes(c.id)&&!['Gagal','Terhambat','Perlu diuji ulang','Berkas belum terkonfirmasi'].includes(info.status))continue
  if(!impact.items.some(x=>x.caseId===c.id))impact.items.push({caseId:c.id,reason:info.status+' · periksa hasil dan bukti wajib'})
 }
 const order=priority(caseInfo)
 impact.items.sort((a,b)=>order(a)-order(b))
 impact.regression=regressionPlan(m,inv,impact,{caseInfo,matrix,features,...evaluation})
 return {files,reports,limits,discovery,caseInfo,matrix,runIssues,impact}
}

// Review explicit changes and pending documentation findings on the same
// directed graph as a content impact query. Preserve ordinary Validation's
// wider pending-test queue when there is no additional file scope.
export function reviewedImpact(m,inv,quality,{feature,contracts}={}){
 const testing=m.content?.testing
 if(!testing)return
 const paths=quality.files.map(f=>f.path)
 const ids=feature?[feature]:[...new Set(quality.changedFacts.filter(id=>inv.nodes.has(id)&&
   !['runs','evidence','findings','decisions','events','releases'].includes(inv.nodes.get(id).type)))]
 if(!paths.length&&!ids.length)return testing.impact
 const impact=prioritize(m,inv,ids,paths,testing.caseInfo)
 if(quality.truncated)impact.limits.push('The reviewed document scope is truncated. Inspect the remaining changes separately.')
 impact.regression=regressionPlan(m,inv,impact,{contracts})
 return impact
}
