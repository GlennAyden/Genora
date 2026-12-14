import {directory} from './directory.mjs'
import {operationsModel} from './operations-model.mjs'
import {records} from './product-data.mjs'
import {runtimeScope} from './route-scope.mjs'

export const topics=directory[5].items
export const techPoint=p=>topics.find(t=>t.point===String(p))?.point
export const levels={issue:'Issue',review:'Review',unknown:'Unknown',verified:'Confirmed'}
const priority=Object.keys(levels)
export function technicalURL(point,id){
 const p=new URLSearchParams({view:'Technical'})
 if(techPoint(point))p.set('point',point)
 if(id)p.set('tech_id',id)
 return '?'+p
}
export function technicalFocus(p){
 const point=techPoint(p.get('tech_origin'))||techPoint(p.get('point'))
 return p.get('tech_from')&&point?'record:'+technicalURL(point,p.get('tech_from')):point
}
// Preserve the original Explore match across topic switches, independent of the current row.
export function topicURL(params,point,patch={}){
 const p=new URLSearchParams(technicalURL(point))
 const origin=techPoint(params.get('tech_origin'))||techPoint(params.get('point'))
 if(origin)p.set('tech_origin',origin)
 for(const key of ['explore_group','explore_q','tech_from'])if(params.get(key))p.set(key,params.get(key))
 const target=params.get('target')||params.get('tech_runtime')
 if(target)p.set(String(point)==='32'?'target':'tech_runtime',target)
 for(const [key,value] of Object.entries(patch))if(value)p.set(key,value);else p.delete(key)
 return '?'+p
}
const join=(...parts)=>parts.filter(Boolean).join(' · ')
export function technicalGroups(m){
 const c=m.content||{},env=records(m.environments),targets=records(m.targets),cases=records(m.cases)
 const ops=records(operationsModel(m).rows)
 const sources={32:records(m.runs),33:records(m.releases),34:env,35:ops,36:records(m.controls)}
 const latest=records((c.environmentResults||[]).filter(x=>x.runId).map(x=>({...x,id:x.runId})))
 const groups=records((c.technical||[]).map(g=>({...g,id:Number(g.point)})))
 return topics.map(t=>{
  const point=Number(t.point),group=groups.get(point)
  const checks=[...(group?.items||[])]
  if(point===32){
   const seen=new Set(checks.map(x=>x.id))
   for(const x of c.environmentResults||[])if(!x.runId||!seen.has(x.runId)){
    checks.push({id:x.runId||x.caseId,current:x,level:['failed','blocked'].includes(x.result)?'issue':'unknown',
     reason:x.runId?'Run details unavailable':x.result==='untested'?'No run recorded':'Result unavailable'})
   }
  }
  const items=checks.map((r,i)=>{
   const current=point===32?(r.current||latest.get(r.id)):null
   const lang=point===31?c.architecture?.languages?.[i]:null
   const data=(r.current&&!current?.runId?null:sources[point]?.get(r.id))||current||{}
   const history=point===32&&!current&&!!data.caseId&&Array.isArray(c.environmentResults)
   const target=env.get(data.environmentId)
   const platformId=data.platformId||target?.platformId
   const environment=data.environment||target?.name||(point===34?data.name:null)
   const platform=targets.get(platformId)?.name||platformId
   const name=lang?.language||data.name||cases.get(data.caseId)?.name||r.id||r.area||t.name
   const evidence=r.evidence||data.evidenceIds||[]
   const key=lang?.language||(r.current&&!r.current.runId?JSON.stringify([r.id,platformId,data.device,environment]):r.id)||t.point+'-'+i
   const keywords=join(r.id,name,r.area,platform,platformId,environment,data.caseId,data.device,data.runtimeName,
    point===34?[...r.comparison?.keys||[],...r.comparison?.same||[],...r.comparison?.missing||[],...r.comparison?.extra||[]].join(' '):r.message,...evidence,...(data.affectedIds||[])).toLowerCase()
   return {...r,level:priority.includes(r.level)?r.level:'unknown',point,key,name,lang,current,data,history,
    evidence,environment,platformId,platform,keywords}
  })
  return {point,name:t.name,scope:group?.scope||t.detail,items}
 })
}
export const matchesTechnical=(x,q)=>q.toLowerCase().trim().split(/\s+/).every(w=>x.keywords.includes(w))
export function technicalSelection(m,groups,p){
 const point=techPoint(p.get('point'))
 const selected=groups.filter(g=>!point||g.point===Number(point))
 const filter=runtimeScope(m,point&&selected[0],p.get('target'))
 const all=selected.flatMap(g=>g.items)
 const q=p.get('tech_q')||'',status=p.get('tech_status'),platform=p.get('tech_platform'),env=p.get('tech_env')
 const scope=(filter?.items||all).filter(r=>matchesTechnical(r,q)&&(!env||r.environment===env)&&(!platform||platform===r.platformId))
 const current=scope.filter(r=>!r.history)
 const counts=Object.fromEntries(priority.map(level=>[level,current.filter(x=>x.level===level).length]))
 const visible=scope.filter(x=>!status||x.level===status)
 const rows=visible.filter(r=>!r.history).sort((a,b)=>priority.indexOf(a.level)-priority.indexOf(b.level))
 return {point,selected,all,filter,counts,rows,history:visible.filter(r=>r.history)}
}
