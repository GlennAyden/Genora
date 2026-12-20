import {createHash} from 'node:crypto'
import {indexColumns} from './schema-impact.mjs'
import {symbolGraph} from './symbol-graph.mjs'
import {sourceAllowed} from './source-policy.mjs'
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
export function codeIndex(scan,graph=symbolGraph(scan.syntax),model={},root,sourceRevision){
 const byId=new Map(),edges=[],limits=new Set([...scan.limits||[],...scan.syntax?.limits||[],...scan.flow?.limits||[],...graph.summary.limits])
 const paths=new Map()
 for(const x of [...scan.database?.entities||[],...scan.database?.statements||[]])paths.set(x.source,x.product)
 const boundaries=(scan.products?.boundaries||[]).filter(p=>p.included).map(p=>p.root).sort((a,b)=>b.length-a.length)
 const roots=[...scan.products?.boundaries||[]].sort((a,b)=>b.root.length-a.root.length)
 const excluded=path=>path&&roots.find(p=>p.root==='.'||path.startsWith(p.root+'/'))?.included===false
 const product=path=>paths.get(path)??(path?boundaries.find(p=>p==='.'||path.startsWith(p+'/')):undefined)
 const membership=new Map()
 for(const group of scan.structure?.groups||graph.summary.groups||[]){
  const bridges=new Set(group.bridges)
  for(const id of group.members)membership.set(id,{groupId:group.id,component:group.component,bridge:bridges.has(id)})
 }
 for(const s of graph.nodes.values()){
  paths.set(s.path,s.product||'.')
  byId.set(s.id,{id:s.id,...membership.get(s.id),label:s.kind==='module'?s.path:s.name,kind:s.kind,path:s.path,
   line:s.line,column:s.column,...s.endLine&&{endLine:s.endLine,endColumn:s.endColumn},product:s.product||'.',...s.language&&{language:s.language},origin:s.language||(/\.[cm]?jsx?$/i.test(s.path)?'JavaScript':'TypeScript'),confidence:'observed'})
 }
 for(const n of scan.flow?.nodes||[]){
  const s=byId.get(n.id)
  const location=n.source?.split('#')[0].match(/^(.+?)(?::(\d+)(?::\d+)?)?$/)
  const path=location&&sourceAllowed(location[1],'checkpoint')?location[1]:undefined
  if(s){s.role=n.kind;continue}
  if(excluded(path))continue
  byId.set(n.id,{id:n.id,kind:n.kind,label:n.label,path,line:Number(location?.[2])||undefined,
   product:product(path),...n.lineage&&{lineage:n.lineage},origin:'flow',confidence:n.confidence,action:n.action,outcome:n.outcome,guard:n.guard,
   ...n.column?{column:n.column}:{},...n.method?{method:n.method}:{},...n.status?{status:n.status}:{}})
 }
 const direct=new Map(),key=e=>JSON.stringify([e.from,e.to,e.kind])
 for(const e of graph.edges){
  const item={...e,origin:'structure',confidence:e.directed&&!e.candidate?'observed':'candidate'}
  if(e.directed&&!e.condition)direct.set(key(e),item)
  edges.push(item)
 }
 for(const e of scan.flow?.edges||[]){
  if(!byId.has(e.from)||!byId.has(e.to))continue
  const same=direct.get(key(e))
  if(same&&!e.label){
   same.flow=true
   if(e.provenance)same.provenance=e.provenance
   if(e.site)(same.flowSites??=[]).push(e.site)
   if(same.confidence!=='candidate')same.confidence=e.confidence
  }
  else edges.push({...e,origin:'flow',directed:true})
 }
 const parents=new Map()
 for(const item of [...model.screens||[],...model.endpoints||[]])for(const id of item.featureIds||[]){
  if(!parents.has(id))parents.set(id,[])
  parents.get(id).push(item.id)
 }
 for(const f of scan.features||[]){
  if(byId.has(f.id)){limits.add('Feature identity conflict');continue}
  if(f.sources?.length&&f.sources.every(excluded))continue
  const children=new Set([...f.screenIds||[],...f.endpointIds||[],...parents.get(f.id)||[]])
  const targets=[...new Set([...(f.sources||[]).filter(x=>!excluded(x)).map(product),
   ...[...children].map(id=>byId.get(id)?.product)].filter(Boolean))]
  byId.set(f.id,{id:f.id,product:targets.length===1?targets[0]:undefined,products:targets,kind:'feature',label:f.name,origin:'inventory',confidence:f.signal})
  for(const to of children)if(byId.has(to))
   edges.push({from:f.id,to,kind:'owns',directed:true,origin:'inventory',confidence:f.signal})
 }
 const bindings=new Map()
 for(const n of byId.values())if(n.path&&n.id.startsWith('SYM-')){
  const key=n.path+'#'+n.label
  bindings.set(key,bindings.has(key)?null:n.id)
 }
 for(const r of model.services||[]){
  if(!r.id||byId.has(r.id))continue
  const [file,symbol]=String(r.source||'').replaceAll('\\','/').replace(/^\.\//,'').split('#')
  const path=sourceAllowed(file,'checkpoint')?file:undefined
  if(excluded(path))continue
  const to=path&&symbol&&bindings.get(path+'#'+symbol)
  byId.set(r.id,{id:r.id,label:r.name||r.id,kind:'service',path,product:product(path),origin:'inventory',confidence:'recorded'})
  if(to)edges.push({from:r.id,to,kind:'binding',directed:true,origin:'inventory',confidence:'recorded'})
 }
 indexColumns(scan,byId,edges,limits)
 const nodes=[...byId.values()]
 const unresolved=[]
 for(const site of scan.syntax?.unresolved||[]){
  if(!byId.has(site.from))continue
  const {from,line,column,reason,candidatesTruncated}=site
  const candidates=(site.candidateIds||[]).filter(id=>byId.has(id))
  unresolved.push({from,line,column,reason,...candidates.length&&{candidateIds:candidates},...candidatesTruncated&&{candidatesTruncated}})
 }
 const evidence=digest([scan.projectId,unresolved,scan.syntax?.signature,scan.syntax?.symbols?.map(s=>s.fileHash||s.behaviorHash),
  scan.database?.entities,nodes,edges,[...limits]])
 // Bind all consumers to the same source scope. Never include a local
 // checkout path in the serialized result or in exported records.
 const revision=root?digest([root,sourceRevision,evidence]):evidence
 const analysis=scan.flow?.analysis
 return {revision,nodes,edges,unresolved,limits:[...limits],...analysis&&{analysis}}
}
