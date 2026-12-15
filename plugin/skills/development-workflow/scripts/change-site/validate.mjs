import {readFileSync} from 'node:fs'
import {validateTargetEvidence} from './target-evidence.mjs'
import {validatePlatformViews,variantKey} from './platform-views.mjs'
import {validateImplementations} from './platform-contract.mjs'
import {checkEngineering} from './standard-engineering.mjs'
import {checkVisual} from './standard-visual.mjs'
import {checkProcess,policy} from './standard-process.mjs'
export const schema=JSON.parse(readFileSync(new URL('./schema.json',import.meta.url)))
export const collections=Object.keys(schema.properties).filter(k=>schema.properties[k].items?.$ref)
export const capabilities=schema.properties.capabilities.items.enum
const pattern=/^[\w-]+$/
const nonempty=v=>typeof v==='string'&&v.trim().length>0
function fail(path,message){throw Error(path+' · '+message)}
// Implements only the keywords used by the bundled offline schema.
function shape(spec,value,path){
 if(spec.$ref)return shape(schema.$defs[spec.$ref.slice(8)],value,path)
 if(spec.const!==undefined&&value!==spec.const)fail(path,'versi skema belum didukung')
 if(spec.enum&&!spec.enum.includes(value))fail(path,'pilih '+spec.enum.join(', '))
 if(spec.type==='object'){
  if(!value||typeof value!=='object'||Array.isArray(value))fail(path,'objek diperlukan')
  for(const key of spec.required)if(!Object.hasOwn(value,key))fail(path,'kolom wajib '+key)
  for(const [key,v] of Object.entries(value)){
   if(Object.hasOwn(spec.properties,key))shape(spec.properties[key],v,path+'.'+key)
   else if(spec.additionalProperties===false)fail(path,'kolom tidak dikenal '+key)
  }
 }else if(spec.type==='array'){
  if(!Array.isArray(value))fail(path,'daftar diperlukan')
  if(spec.uniqueItems&&new Set(value).size!==value.length)fail(path,'nilai ganda')
  value.forEach((v,i)=>shape(spec.items,v,path+'['+i+']'))
 }else if(spec.type&&typeof value!==spec.type)fail(path,'perlu '+spec.type)
 if(spec.pattern&&!new RegExp(spec.pattern).test(value))fail(path,'teks kosong atau ID tidak sah')
 if(spec.format==='date-time'&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value))))fail(path,'tanggal ISO dengan zona waktu diperlukan')
 if(value<spec.minimum||value>spec.maximum)fail(path,'nilai di luar batas')
}
const kinds={
 compareTo:'environments',environmentId:'environments',monitorId:'monitors',findingId:'findings',supersedes:'decisions',moduleIds:'modules',layerIds:'layers',featureId:'features',featureIds:'features',roleIds:'roles',roleId:'roles',goalIds:'goals',componentIds:'components',
 requirementId:'requirements',criterionIds:'criteria',screenId:'screens',parent:'screens',to:'screens',startId:'screens',
 actionId:'actions',actionIds:'actions',serviceId:'services',entityIds:'entities',depends:'tasks',taskIds:'tasks',
 caseId:'cases',evidenceIds:'evidence',targetId:'*',affectedIds:'*',docId:'documents'
}
function acyclic(items,edges,label){
 const active=new Set(),seen=new Set(),map=new Map(items.map(x=>[x.id,x]))
 function visit(id){
  if(active.has(id))fail(id,'siklus '+label)
  if(seen.has(id))return
  active.add(id)
  for(const key of edges(map.get(id)))visit(key)
  active.delete(id);seen.add(id)
 }
 for(const {id} of items)visit(id)
}
import {indexSteps} from './full-stack.mjs'
export function validate(m,documents=[]){
 const strict=m.schemaVersion!==undefined,warnings=[]
 if(m.standardsVersion!==undefined&&!strict)fail('INDEX','standardsVersion memerlukan schemaVersion')
 if(m.architectureVersion!==undefined&&!m.standardsVersion)fail('INDEX','architectureVersion memerlukan standardsVersion')
 if(m.codeLayout!==undefined&&!m.architectureVersion)fail('Engineering','codeLayout memerlukan architectureVersion')
 if(strict){
  shape(schema,m,'project')
  if(m.architectureVersion)shape(schema.then,m,'project')
  if(m.targets!==undefined)shape(schema.$defs.platformProject,m,'project')
  if(m.implementations!==undefined&&!m.targets?.length)fail('INDEX','implementations memerlukan targets')
 }
 else if(collections.some(k=>!['screens','components','tasks'].includes(k)&&m[k]?.length))fail('INDEX','gunakan schemaVersion 1, id dan capabilities untuk data baru')
 const nodes=new Map(),links=[]
 function put(type,item,parent){
  const id=item.id
  if(!nonempty(id)||strict&&!pattern.test(id)||nodes.has(id))fail(type,'ID kosong atau ganda '+id)
  nodes.set(id,{type,item,parent})
  if(parent)links.push({from:parent,to:id,field:type})
 }
 for(const d of documents){
  if(nodes.has(d.id))fail('documents','ID kosong atau ganda '+d.id+' · '+nodes.get(d.id).item.path+' / '+d.path)
  put('documents',d)
 }
 for(const type of collections){
  for(const item of m[type]??[]){
   if(!strict&&type==='components')continue
   if(!strict&&type==='tasks'&&(!nonempty(item?.name)||!nonempty(item?.status)))fail('tasks','periksa nama dan status')
   put(type,item)
   if(type==='screens'&&strict){
    for(const action of item.actions??[])put('actions',action,item.id)
    for(const view of item.views??[])put('views',view,item.id)
   }
  }
 }
 for(const [id,{item,type}] of nodes){
  if(strict&&id===m.id)fail(id,'ID sama dengan proyek')
  if(strict&&type==='environments'){
   if(item.platformId){
    if(nodes.get(item.platformId)?.type!=='targets')fail(id,'target lingkungan tidak dikenal')
    links.push({from:id,to:item.platformId,field:'platformId'})
   }
   if(item.compareTo===id)fail(id,'pembanding sama dengan lingkungan')
  }
  if(strict&&type==='incidents'&&item.monitorId&&nodes.get(item.monitorId)?.item.serviceId!==item.serviceId)fail(id,'monitor berbeda layanan')
  if(strict&&type==='features')for(const target of item.dependsOn||[]){
   if(nodes.get(target)?.type!=='features'||target===id)fail(id,'dependensi fitur tidak sah · '+target)
   links.push({from:id,to:target,field:'dependsOn'})
  }
  if(strict&&type==='cases')for(const target of item.relatedIds||[]){
   const related=nodes.get(target)
   if(!related||['runs','events','findings','evidence','cases'].includes(related.type))fail(id,'relatedIds tidak cocok '+target)
   links.push({from:id,to:target,field:'relatedIds'})
  }
  for(const [field,value] of Object.entries(item)){
   if(!Object.hasOwn(kinds,field)||!strict&&!['parent','depends'].includes(field))continue
   const wanted=kinds[field]
   for(const target of Array.isArray(value)?value:[value]){
    const other=nodes.get(target)
    if(!other||wanted!=='*'&&other.type!==wanted){
     if(!strict&&field==='depends'){warnings.push(id+' · prasyarat lama tidak ditemukan '+target);continue}
     fail(id,field+' tidak cocok atau hilang '+target)
    }
    links.push({from:id,to:target,field})
   }
  }
  if(strict&&!m.standardsVersion&&['tasks','screens'].includes(type)&&item.status==='Done'&&!item.evidenceIds?.length)fail(id,'Done memerlukan evidenceIds')
  if(type==='endpoints'&&strict)indexSteps(item,nodes,links,warnings)
  if(type==='entities'&&strict)for(const column of item.columns||[]){
   if(column.references)links.push({from:id,to:column.references.split('.')[0],field:'foreignKey'})
  }
  if(m.architectureVersion&&type==='findings'&&item.regressionCaseId){
   const other=nodes.get(item.regressionCaseId)
   if(other?.type!=='cases'||other.item.targetId!==item.targetId)fail(id,'regressionCaseId harus menunjuk kasus pada target yang sama')
   links.push({from:id,to:item.regressionCaseId,field:'regressionCaseId'})
  }
  if(type==='findings'&&item.state&&item.state!=='Open'&&!item.reason)fail(id,'alasan penyelesaian atau penerimaan diperlukan')
  if(type==='evidence'&&item.expiresAt&&Date.parse(item.expiresAt)<=Date.parse(item.at))fail(id,'masa berlaku harus setelah waktu bukti')
  if(type==='bindings'&&item.actionId&&nodes.get(item.actionId).parent!==item.screenId)fail(id,'aksi berasal dari layar lain')
  if(type==='runs')for(const key of item.evidenceIds){
   const e=nodes.get(key).item,test=nodes.get(item.caseId).item
   if(test.targetId!==e.targetId||e.environment!==item.environment||e.revision!==item.revision)fail(id,'bukti berbeda target, revisi atau lingkungan')
  }
  if(type==='runs'&&item.result==='passed'&&!item.evidenceIds.length)fail(id,'hasil lulus perlu bukti')
  if(!m.standardsVersion&&type==='endpoints'&&item.kind==='api'&&(!item.path?.trim()||!item.method?.trim()))warnings.push(id+' · metode atau path API belum ditentukan')
 }
 if(strict&&m.testing){
  const needs=new Set()
  for(const n of m.testing.needs||[]){
   const key=n.featureId+'/'+n.kind
   if(nodes.get(n.featureId)?.type!=='features'||needs.has(key))fail('testing.needs','fitur belum terdaftar atau aturan ganda '+key)
   if(n.state!=='required'&&!n.reason?.trim())fail(key,'alasan diperlukan')
   needs.add(key)
   for(const id of n.criterionIds||[]){
    const c=nodes.get(id)
    if(c?.type!=='criteria'||nodes.get(c.item.requirementId)?.item.featureId!==n.featureId)fail(key,'kriteria di luar fitur '+id)
   }
  }
  for(const r of m.testing.reports||[])if(r.platformId&&nodes.get(r.platformId)?.type!=='targets')fail('testing.reports','platform tidak diketahui')
 }
 for(const screen of m.screens){
  if(!pattern.test(screen.id)||!nonempty(screen.name))fail(screen.id,'periksa layar')
  if(!strict&&screen.status==='Done'&&!nonempty(screen.evidence))fail(screen.id,'Done memerlukan bukti')
  const seen=new Set()
  for(const view of screen.views??[]){
   if(!nonempty(view?.device)||!nonempty(view?.state))fail(screen.id,'periksa perangkat dan kondisi')
   const key=m.targets?.length?variantKey(view):JSON.stringify([view.device,view.state])
   if(seen.has(key))fail(screen.id,'variasi ganda '+key)
   seen.add(key)
  }
  for(const a of screen.actions??[]){
   if(nodes.get(a.to)?.type!=='screens'||!nonempty(a.label))fail(screen.id,'aksi atau tujuan tidak sah '+a.to)
   if(!strict)links.push({from:screen.id,to:a.to,field:'to'})
   const h=a.hotspot
   if(h&&(!(h.width>0&&h.height>0)||h.x+h.width>100||h.y+h.height>100))fail(a.id,'hotspot di luar gambar')
   if(strict){
    if((a.state||a.device)&&!screen.views?.some(v=>(!a.state||v.state===a.state)&&(!a.device||v.device===a.device)))fail(a.id,'kondisi asal tidak tersedia')
    if(a.targetState&&!nodes.get(a.to).item.views?.some(v=>v.state===a.targetState))fail(a.id,'kondisi tujuan tidak tersedia')
   }
  }
 }
 for(const f of m.flows??[]){
  let current=f.startId
  for(const id of f.actionIds){
   const action=nodes.get(id)
   if(action.parent!==current)fail(f.id,'alur terputus pada '+id)
   current=action.item.to
  }
 }
 acyclic(m.decisions||[],x=>x.supersedes?[x.supersedes]:[],'pengganti keputusan')
 acyclic(m.screens,x=>x.parent?[x.parent]:[],'sitemap')
 acyclic(m.tasks??[],x=>(x.depends??[]).filter(k=>nodes.get(k)?.type==='tasks'),'tugas')
 if(m.targets?.length){
  validateImplementations(m,nodes,links,warnings)
  validatePlatformViews(m,nodes)
  validateTargetEvidence(m,nodes)
 }
 const rules=policy(schema)
 if(m.standardsVersion){checkVisual(m,warnings,rules);checkEngineering(m,nodes,warnings,rules)}
 const stages=strict?checkProcess(m,nodes,warnings,rules):new Map()
 return {nodes,links,warnings,rules,stages}
}
