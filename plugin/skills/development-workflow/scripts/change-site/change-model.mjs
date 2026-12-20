import {records,caption} from './product-data.mjs'
import {statusLabel} from './ui-status.mjs'

export const metrics={all:'Total changes',progress:'In progress',attention:'Needs attention',completed:'Completed'}
const unique=xs=>[...new Set(xs.filter(Boolean))]
const aliases={
 scale:{besar:'Major',major:'Major',kecil:'Minor',minor:'Minor',substantial:'Major',small:'Minor'},
 type:{fitur:'Feature',feature:'Feature','bug fix':'Bug fix',bugfix:'Bug fix','perbaikan bug':'Bug fix',peningkatan:'Enhancement',enhancement:'Enhancement',refactor:'Refactor',dokumentasi:'Documentation',documentation:'Documentation'},
 status:{done:'Completed',selesai:'Completed',completed:'Completed','in progress':'In progress','sedang dikerjakan':'In progress',planned:'Planned',terhambat:'Blocked',blocked:'Blocked',dibatalkan:'Cancelled',ditolak:'Rejected'},
 priority:{tinggi:'High',sedang:'Medium',rendah:'Low',kritis:'Critical'}
}
function label(kind,x){
 const key=x?.toLowerCase()
 return Object.hasOwn(aliases[kind],key)?aliases[kind][key]:statusLabel(x)||''
}
export const activeChange=x=>!(/^(done|cancelled|canceled|closed|released|archived|completed|rejected|selesai|ditolak|dibatalkan)$/i.test(x.status))&&
 (x.total>x.done||/^(in progress|in review|active|blocked|implementation|planned|pending|planning|draft|in discussion|agreed|in development|proposed|ready|sedang dikerjakan|terhambat)$/i.test(x.status))

export function validationState(ids,runs,targets,info={}){
 if(!ids.length)return 'No linked tests'
 if(runs.some(x=>x.result==='failed'))return 'Failed'
 if(runs.some(x=>x.result==='blocked'))return 'Blocked'
 if(!runs.length)return 'Unknown'
 if(runs.every(x=>x.result==='untested'))return 'Not tested'
 const required=runs.filter(x=>x.required!==false)
 const missing=ids.some(id=>!required.some(x=>x.caseId===id))||targets.some(id=>!required.some(x=>x.platformId===id))
 const unconfirmed=ids.some(id=>info[id]?.status&&statusLabel(info[id].status)!=='Passed')
 if(!missing&&!unconfirmed&&runs.every(x=>x.result==='passed'))return 'Passed'
 return runs.some(x=>x.result==='passed')?'Partial':'Unverified'
}
export function changeRows(m,items){
 const c=m.content||{},targets=records(m.targets),tasks=records(m.tasks),features=records(c.features||m.features),docs=records(m.docs)
 const findings=records(c.findings),events=records(m.events),results=new Map()
 for(const r of c.environmentResults||[]){
  if(!results.has(r.caseId))results.set(r.caseId,[])
  results.get(r.caseId).push(r)
 }
 return items.map(g=>{
  const s=g.scope
  const runs=s.cases.flatMap(id=>results.get(id)||[])
  const platformIds=unique([...s.targets,...runs.map(x=>x.platformId)])
  const platforms=platformIds.map(id=>({id,name:caption(targets.get(id))||id}))
  const validation=validationState(s.cases,runs,platformIds,c.testing?.caseInfo)
  const open=s.findings.map(id=>findings.get(id)).filter(x=>x?.state==='Open')
  const work=s.tasks.map(id=>tasks.get(id)).filter(Boolean)
  const blocked=work.filter(t=>t.status==='Blocked')
  const status=label('status',g.status),scale=label('scale',g.scale),type=label('type',g.type),priority=label('priority',g.priority)
  const flags={all:true,completed:/^(completed|released|closed)$/i.test(status),
   progress:/^in (progress|development)$/i.test(status)||!status&&work.some(t=>/^in progress$/i.test(t.status)),
   attention:!!(open.length||blocked.length||status==='Blocked'||['Failed','Blocked','Partial','Unverified'].includes(validation))}
  const sources=g.docs.map(id=>docs.get(id)).filter(Boolean)
  const affected=s.features.map(id=>({id,name:caption(features.get(id))||id}))
  const search=[['Change',[g.id,g.title]],['Feature',affected.flatMap(f=>[f.id,f.name])],['File',[...s.code,...sources.flatMap(d=>[d.file,d.path])]],['Event',g.events],['Summary',[g.summary]],['Metadata',[status,g.status,type,scale,g.version,priority,validation,...platforms.map(t=>t.name)]]]
  const review=g.parts.filter(p=>p.section==='review'||/keputusan|decision/i.test(p.title))
  const heading=/^(keputusan akhir|keputusan rilis|final decision|release decision|keputusan tahap ini)\b/i
  const decisions=review.flatMap(p=>{
   const texts=p.blocks.filter(b=>b.type==='text')
   return texts.filter((b,i)=>heading.test(b.text)||!i&&heading.test(p.title.replace(/^[\d.\s)]+/,''))).map(b=>({docId:p.docId,anchor:p.anchor,text:b.text}))
  })
  const decision=decisions.length===1?decisions[0].text:undefined
  const lastEvent=events.get(g.events.at(-1))
  const compact=g.docs.length===1&&(scale==='Minor'||!scale&&!g.events.length&&!work.length&&!s.cases.length)
  const versions=unique([g.version,...g.events.map(id=>events.get(id)?.version)])
  return {...g,status,scale,type,priority,runs,platforms,validation,showTargets:true,open,work,blocked,flags,sources,affected,search,decision,decisions,lastEvent,compact,versions}
 })
}
const fields=['q','status','type','scale','feature','platform','validation','version','from','until','sort','metric']
export const filters=p=>Object.fromEntries(fields.map(k=>[k,p.get('ch_'+k)||'']))
export function changeURL(state={},id,section,focus,y){
 const p=new URLSearchParams({view:'Changes'})
 if(id)p.set('change',id)
 for(const k of fields)if(state[k])p.set('ch_'+k,state[k])
 if(focus)p.set('ch_focus',focus)
 if(focus&&y!=null&&Number.isFinite(+y))p.set('ch_y',String(+y))
 if(section)p.set('section',section)
 return '?'+p
}
const rank=x=>({critical:1,high:2,medium:3,low:4})[x.priority?.toLowerCase()]||5
export function selectChanges(items,state){
 const q=state.q?.trim().toLowerCase()
 const rows=[]
 for(const g of items){
  if(Object.hasOwn(metrics,state.metric)&&!g.flags[state.metric])continue
  if(['status','scale','type','validation'].some(k=>state[k]&&state[k]!==g[k]))continue
  if(state.feature&&!g.scope.features.includes(state.feature)||state.platform&&!g.platforms.some(p=>p.id===state.platform)||state.version&&!g.versions.includes(state.version))continue
  const day=g.at?.slice(0,10)
  if(state.from&&(!day||day<state.from)||state.until&&(!day||day>state.until))continue
  const found=q&&g.search.find(([,values])=>values.some(v=>v&&String(v).toLowerCase().includes(q)))
  if(q&&!found)continue
  const match=found&&found[0]!=='Change'?found[0]+' · '+found[1].find(v=>v&&String(v).toLowerCase().includes(q)):null
  rows.push({...g,match})
 }
 if(state.sort==='oldest')rows.sort((a,b)=>(Date.parse(a.at)||Infinity)-(Date.parse(b.at)||Infinity))
 if(state.sort==='attention')rows.sort((a,b)=>Number(b.flags.attention)-Number(a.flags.attention))
 if(state.sort==='priority')rows.sort((a,b)=>rank(a)-rank(b))
 return rows
}
export function scopedLinks(g,registry){
 const ids=new Set(Object.entries(g.scope).filter(([k])=>!['domains','code'].includes(k)).flatMap(([,v])=>v).concat(g.events,g.docs))
 return (registry?.links||[]).filter(e=>ids.has(e.from)&&ids.has(e.to))
}

export const sections=[
 ['overview','Overview','Change summary'],
 ['proposal','Proposal','Proposed change'],
 ['plan','Plan','Solution and work plan'],
 ['impact','Impact Analysis','Affected areas'],
 ['implementation','Implementation','Tasks and progress'],
 ['validation','Validation','Testing and evidence'],
 ['review','Review','Outcomes and decisions'],
 ['history','History','Revision history']
]
export function sectionPresence(g){
 const scope=g.scope
 const populated={overview:true,impact:scope.domains.length||scope.code.length||scope.features.length,implementation:scope.tasks.length,validation:true,history:g.events.length||g.history.length||scope.releases.length}
 return Object.fromEntries(sections.map(([key])=>[key,!!populated[key]||g.parts.some(p=>p.section===key)]))
}
