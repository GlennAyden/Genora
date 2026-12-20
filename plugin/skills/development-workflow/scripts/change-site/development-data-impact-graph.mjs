import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'
import {safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {refs} from './development-data-path-stages.mjs'
import {shareable} from './development-data-discovery-sources.mjs'
import {caseIntent} from './development-data-task-links.mjs'

const confirmed=value=>value==='recorded'||value==='observed'
const aliases=new Map([['endpoint','api'],['endpoints','api'],['entity','table'],['entities','table'],
 ['case','test'],['cases','test'],['features','feature'],['screens','screen'],['tasks','task'],['services','service']])
const kindOf=kind=>aliases.get(kind)||safeText(kind)||'object'
const confidence=(row,stale)=>{
 if(stale)return 'unknown'
 const key=safeText(row.confidence)?.toLowerCase()
 if(!key)return ['document','registry','demo'].includes(row.origin)?'recorded':'unknown'
 if(['candidate','inferred','estimated'].includes(key))return 'inferred'
 return ['recorded','observed','proposed'].includes(key)?key:'unknown'
}
function origins(row,key){
 const kind=safeText(row.origin)
 if(!kind||row.confidence==='unknown'||!['document','registry','flow','demo'].includes(kind))return []
 return [ref(kind,safeText(row.id)||key)]
}

function destination(node,roadTasks){
 if(!node.confirmed)return null
 const {kind,id,targets}=node
 const item=node.sourceId||id
 const go=(page,tab)=>intent(page,{tab,item},'workspace')
 if(kind==='task')return roadTasks.get(item)?.destination??null
 if(kind==='feature')return go('Features')
 if(kind==='screen')return go('Design','Screens')
 if(kind==='document')return go('Knowledge','Library')
 if(kind==='requirement'||kind==='criterion')return go('Product','Requirements')
 if(kind==='test')return caseIntent(item,targets.length===1?targets[0].platformId:null)
 if(kind==='evidence')return go('Quality','Cases & evidence')
 return go('Architecture','Full-stack')
}

function assessments(requirements){
 const entries=new Map()
 for(const c of requirements.criteria)for(const check of c.checks){
  if(!entries.has(check.caseId))entries.set(check.caseId,{checks:[],criteria:new Set(),tasks:new Set()})
  const entry=entries.get(check.caseId)
  entry.checks.push(check)
  entry.criteria.add(c.id)
  for(const id of c.taskIds)entry.tasks.add(id)
 }
 return entries
}

function nodeInfo(row,ctx,source,checks,rootIds,roadTasks){
 const kind=kindOf(row.kind),id=safeText(row.id)
 const stale=source.staleFlow&&row.origin==='flow'||source.staleRegistry&&row.origin==='registry'
 const level=confidence(row,stale)
 const origin=origins(row,id)
 const certain=confirmed(level)&&origin.length>0
 const data=kind==='test'?checks.get(id):null
 const declared=cleanIds(row.targetIds,source.platforms.get(id),[row.platformId],
  data?.checks.map(c=>c.target?.platformId))
 const targets=declared.map(k=>targetFor(ctx.targets,k)).filter(Boolean)
 const results=data?.checks.map(c=>c.status)??[]
 const passed=results.length>0&&results.every(s=>s==='Passed')
 const needsReview=!certain||targets.length!==declared.length||kind==='test'&&!passed
 const status=level==='proposed'?'AI proposal':!certain?'No source':kind!=='test'?'Mapped':
  passed?source.demo?'Passed in demo':'Passed':results.includes('Failed')?'Failed':'Needs review'
 const api=kind==='api'&&safeText(row.method)&&/^\/[\w./:{}-]+$/.test(row.path)?row.method+' '+row.path:null
 const value={id,ref:ref(kind,id),sourceId:source.demo?row.sourceId:id,kind,label:shareable(row.label)||id,
  summary:source.demo?row.summary:api||safeText(row.operation)||null,origin,confidence:level,
  confirmed:certain,direct:rootIds.has(id),targets,status,needsReview,
  taskIds:[...data?.tasks??[]],criterionIds:[...data?.criteria??[]],
  proofs:[...new Map((data?.checks??[]).flatMap(c=>c.proofs).map(p=>[p.runId+'|'+p.ref.id,p])).values()]}
 value.destination=destination(value,roadTasks)
 return value
}

// Field, confidence, direction and platform belong to an edge's identity.
// Merge provenance only for equal relationships, never for reverse arrows.
function relationships(source,nodes){
 const found=new Map(),unresolved=[]
 for(const row of source.edges){
  const from=nodes.get(row.from),to=nodes.get(row.to)
  if(!from||!to){
   if(from||to)unresolved.push(row)
   continue
  }
  const kind=safeText(row.kind)||'related'
  const targetId=safeText(row.platformId)
  const target=targetFor(source.targets,targetId)
  const level=confidence(row,source.staleFlow&&row.origin==='flow'||source.staleRegistry&&row.origin==='registry')
  const directed=row.directed!==false
  const id=encodeURIComponent(JSON.stringify([from.id,to.id,kind,level,targetId,directed]))
  const origin=origins(row,row.from+' → '+row.to)
  const existing=found.get(id)
  if(existing){existing.origin=refs([...existing.origin,...origin]);continue}
  found.set(id,{id,from:from.ref,to:to.ref,kind,confidence:level,directed,target,origin,
   label:shareable(row.label)||kind,confirmed:!!(confirmed(level)&&origin.length&&from.confirmed&&to.confirmed&&(!targetId||target))})
 }
 return {edges:[...found.values()],unresolved}
}

export function impactGraph(ctx,requirements,road,source){
 const rootIds=new Set(source.roots)
 const tasks=uniqueIndex(road.tasks),checks=assessments(requirements)
 const nodes=new Map()
 for(const row of source.nodes){
  if(!safeText(row.id)||source.hidden.has(row.id))continue
  nodes.set(row.id,nodeInfo(row,ctx,source,checks,rootIds,tasks))
 }
 return {nodes,...relationships(source,nodes)}
}
