import {missingTargetTests} from './target-evidence.mjs'
// Calculate missing prerequisites in memory. A gate is not an approval or a release.
const known=v=>typeof v==='string'&&v.trim()&&!/^(?:tbd|unknown|belum|\?|—)/i.test(v.trim())
export function assess(m,f,inv,stale,findings,testing){
 const missing=fields=>Object.entries(fields).filter(([key])=>!known(f[key])).map(([,label])=>label)
 const before=missing(inv.rules.readyFields),after=missing(inv.rules.doneFields)
 const requirements=m.requirements?.filter(x=>x.featureId===f.id)||[]
 if(!f.roleIds?.length&&!known(f.users))before.push('Pengguna atau pemicu sistem')
 if(!requirements.length||requirements.some(r=>!m.criteria?.some(c=>c.requirementId===r.id)))before.push('Kriteria tiap kebutuhan')
 const tasks=(m.tasks||[]).filter(x=>f.taskIds.includes(x.id)&&x.status!=='Cancelled')
 const proof=f.evidenceIds?.some(id=>!stale.has(id)&&inv.nodes.get(id).item.targetId===f.id)
 if(tasks.length?tasks.some(t=>t.status!=='Done'):!proof)after.push('Implementasi dengan bukti')
 if(!f.criteria.length||f.verified!==f.criteria.length)after.push('Pengujian kriteria')
 for(const id of f.endpointIds){
  const op=inv.nodes.get(id).item
  if(!op.contract?.trim()||inv.rules.interfaceFields[op.kind].some(k=>!known(op[k])))before.push('Kontrak '+id)
  if(op.state!=='Verified'||!op.evidenceIds?.some(e=>!stale.has(e)&&inv.nodes.get(e).item.targetId===id))after.push('Integrasi '+id)
 }
 for(const row of testing?.matrix||[]){
  if(row.featureId===f.id&&row.required&&row.kind!=='criteria'&&row.status!=='Lulus')
   after.push('Pengujian wajib '+row.kind+' · '+row.status)
 }
 if(m.targets?.length)after.push(...missingTargetTests(m,inv,f))
 const targets=new Set([f.id,...(m.implementations||[]).filter(i=>i.featureId===f.id).map(i=>i.id),...requirements.map(r=>r.id),...f.screens,...f.taskIds,...f.endpointIds,...f.criteria])
 for(const id of [...f.screens,...f.endpointIds]){
  const x=inv.nodes.get(id).item
  for(const target of [...(x.views||[]),...(x.actions||[])])targets.add(target.id)
  for(const target of [...(x.componentIds||[]),...(x.entityIds||[]),x.serviceId])if(target)targets.add(target)
 }
 for(const b of m.bindings||[])if(targets.has(b.screenId))targets.add(b.id)
 for(const c of m.cases||[])if(c.criterionIds.some(id=>targets.has(id)))targets.add(c.id)
 for(const issue of findings)if(targets.has(issue.targetId)&&issue.blocking&&issue.state==='Open')after.push('Temuan '+issue.id)
 if(f.reviewStatus==='Changes Requested')after.push('Perbaikan review')
 const ready=!before.length,done=ready&&!after.length
 if((f.lifecycle==='Ready'&&!ready)||(['Validated','Released','Maintained'].includes(f.lifecycle)&&!done))
  inv.warnings.push(f.id+' · tahap '+f.lifecycle+' memerlukan peninjauan kesiapan')
 return {ready,done,before,after}
}
