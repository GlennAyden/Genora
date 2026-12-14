import {memory} from './memory.mjs'
import {matchesMemory} from './registry-tools.mjs'

export const memoryTypes={decisions:'20',constraints:'22',lessons:'23'}
export const statuses=['Proposed','Accepted','Rejected','Superseded','Deprecated']
const keys={search:'mm_q',status:'mm_status',until:'mm_until',events:'mm_events',id:'mm_id'}
export const defaults={search:'',status:'',until:'',events:'',id:''}
export const memoryPoint=p=>/^(19|2[0-4])$/.test(p)?p:''
export function readMemory(params,legacy={}){
 const point=memoryPoint(params.get('point'))
 const hasURL=Object.values(keys).some(key=>params.has(key))
 const state={...defaults}
 for(const [field,key] of Object.entries(keys))state[field]=params.get(key)||(!hasURL&&['search','status','until'].includes(field)&&typeof legacy[field]==='string'?legacy[field]:'')
 if(!statuses.includes(state.status)||!['','20','21'].includes(point))state.status=''
 if(!['','19'].includes(point)||!/^\d{4}-\d\d-\d\d$/.test(state.until)||!Number.isFinite(Date.parse(state.until)))state.until=''
 if(point!=='19'||state.events!=='all')state.events=''
 return state
}
export function memoryURL(point,state={},origin){
 const p=new URLSearchParams({view:'Memory'})
 if(memoryPoint(point))p.set('point',point)
 if(origin){
  for(const key of ['explore_q','explore_group'])if(origin.get(key))p.set(key,origin.get(key))
  const focus=memoryPoint(origin.get('mm_origin'))||memoryPoint(origin.get('point'))
  if(focus&&focus!==point)p.set('mm_origin',focus)
 }
 for(const [field,key] of Object.entries(keys))if(state[field])p.set(key,state[field])
 return '?'+p
}
export const memoryFocus=params=>memoryPoint(params.get('mm_origin'))||memoryPoint(params.get('point'))
const byID=rows=>new Map((rows||[]).filter(x=>x?.id).map(x=>[x.id,x]))
export function memoryIndex(m){
 const raw=m.content?.memory||memory(m)
 const {timeline=[],conflicts=[],replacements={}}=raw
 const registry=byID(m.content?.registry?.entries)
 const decisions=byID(m.decisions),constraints=byID(m.constraints),lessons=byID(m.lessons)
 const findings=byID(m.content?.findings??m.findings),cases=byID(m.cases),runs=byID(m.runs)
 const details=new Map()
 for(const [type,rows] of Object.entries({decisions,constraints,lessons})){
  for(const [id,item] of rows)details.set(id,{type,item})
 }
 const names=ids=>(ids||[]).map(id=>registry.get(id)?.name)
 const related=new Set(conflicts.flatMap(c=>[c.from,c.to]))
 const replacement=id=>Object.hasOwn(replacements,id)?replacements[id]:undefined
 const active=d=>d.status==='Accepted'&&!replacement(d.id)
 const sorted=[...decisions.values()].sort((a,b)=>Number(active(b))-Number(active(a)))
 const alternatives=sorted.flatMap(parent=>(parent.alternatives||[]).map(option=>({parent,option})))
 const evidence=new Map()
 for(const x of m.content?.environmentResults||[]){
  if(!evidence.has(x.caseId))evidence.set(x.caseId,[])
  evidence.get(x.caseId).push({...x,run:runs.get(x.runId)})
 }
 const learning=[...lessons.values()].map(item=>{
  const finding=findings.get(item.findingId)
  const testId=finding?.regressionCaseId||finding?.regression?.caseId
  const row={item,finding,testId,test:cases.get(testId),results:evidence.get(testId)||[]}
  details.get(item.id).lesson=row
  return row
 })
 return {m,registry,details,decisions,related,replacement,active,names,timeline,conflicts,sorted,alternatives,learning}
}
export function memoryRows(index,point,state){
 const {m,details,names,sorted,alternatives,learning,conflicts,timeline,decisions}=index
 const q=state.search.trim().toLowerCase()
 const match=(...rows)=>matchesMemory(rows,q)
 const scope=d=>names(d?.affectedIds)
 const accepts=d=>!state.status||state.status===d.status
 const before=state.until&&Date.parse(state.until+'T23:59:59.999Z')
 const rows={}
 if(!point||point==='19')rows['19']=timeline.filter(e=>{
  const d=decisions.get(e.id)
  return (!point||state.events==='all'||d)&&(!state.until||Date.parse(e.at)<=before)&&match(e,scope(d))
 })
 if(!point||point==='20')rows['20']=sorted.filter(d=>accepts(d)&&match(d,scope(d),index.replacement(d.id)))
 if(point==='21')rows['21']=alternatives.filter(({option,parent})=>accepts(parent)&&match(option,parent.id,parent.name,parent.rationale,scope(parent)))
 if(!point||point==='22')rows['22']=(m.constraints||[]).filter(x=>match(x,scope(x)))
 if(!point||point==='23')rows['23']=learning.filter(x=>match(x))
 if(!point||point==='24')rows['24']=conflicts.filter(c=>match(c,...[c.from,c.to].flatMap(id=>{
  const d=details.get(id)?.item
  return [d,scope(d)]
 })))
 if(!point){
  rows.screens=(m.screens||[]).filter(s=>s.decision&&match(s))
  rows.notes=[...(m.history||[])].reverse().filter(x=>match(x))
 }
 return rows
}
