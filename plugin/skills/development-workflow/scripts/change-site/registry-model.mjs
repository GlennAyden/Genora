import {diagnostic} from './ui-labels.mjs'
const names={
 projects:'Projects',features:'Features',goals:'Goals',modules:'Modules',roles:'Roles',requirements:'Requirements',criteria:'Criteria',
 screens:'Screens',views:'Variants',components:'Components',layers:'Layers',actions:'Actions',flows:'Flows',bindings:'Bindings',
 services:'Services',endpoints:'Operations',entities:'Data entities',targets:'Platforms',implementations:'Implementations',
 tasks:'Tasks',releases:'Releases',cases:'Test cases',findings:'Findings',runs:'Test runs',evidence:'Evidence',
 monitors:'Monitors',events:'Changes',documents:'Documents',assets:'Assets',code:'Code',prototypes:'Prototypes',
 decisions:'Decisions',constraints:'Constraints',lessons:'Lessons',incidents:'Incidents',environments:'Environments',controls:'Controls'
}
export const typeOf=x=>Object.hasOwn(names,x.type)?names[x.type]:x.type||'Unclassified'
export const paths=row=>[...new Set([row.source,row.code,...row.codeFiles||[]].filter(Boolean))]
export function integrityRows(m){
 const c=m.content||{}
 const items=c.health?.groups?.find(g=>g.name==='Integrity')?.items
 return items||[...new Set([...(c.registry?.issues||[]),...(c.warnings||[])])].map(message=>({message:diagnostic(message),level:'review'}))
}
import {derived,neighbors} from './snapshot-index.mjs'
export const registryModel=m=>derived(m,'registry',buildIndex)
function buildIndex(m){
 const registry=m.content?.registry
 const {links=[],delta={},revision,previous}=registry||{}
 const {index,incoming,outgoing,invalid}=neighbors(m),platforms=new Map()
 const issues=integrityRows(m).slice()
 const broken=(id,message)=>issues.push({id,message,level:'issue'})
 for(const row of invalid)row?.id?broken(row.id,'Duplicate ID · '+row.id):broken(null,'Record without an ID')
 for(const row of index.values()){
  platforms.set(row.id,new Set([row.platformId,row.type==='targets'&&row.id].filter(Boolean)))
 }
 for(const l of links){
  if(!index.has(l.from)||!index.has(l.to))broken(index.has(l.from)?l.from:l.to,'Missing reference · '+l.from+' → '+l.to)
  if(index.get(l.to)?.type==='targets')platforms.get(l.from)?.add(l.to)
 }
 // Only explicit implementation membership is projected. Shared services do not imply native support.
 for(const l of links)if(index.get(l.from)?.type==='implementations'&&index.get(l.to)?.type!=='targets')
  for(const p of platforms.get(l.from))platforms.get(l.to)?.add(p)
 const changes=new Map()
 const added=new Set(delta.added)
 const baseline=!!previous&&!delta.newProject
 if(baseline){
  for(const id of delta.impacted||[])changes.set(id,'Affected')
  for(const id of delta.changed||[])changes.set(id,!delta.added?'New or changed':added.has(id)?'Added':'Modified')
  for(const id of delta.removed||[])changes.set(id,'Removed')
 }
 const state=id=>changes.get(id)||(baseline?'Unchanged':'Not compared')
 const degree=id=>(incoming.get(id)?.length||0)+(outgoing.get(id)?.length||0)
 const rows=[...index.values()]
 const types=[...new Map(rows.map(x=>[x.type,typeOf(x)]))].sort((a,b)=>a[1].localeCompare(b[1],'en'))
 const docs=new Map((m.docs||[]).map(d=>[d.path,d.url]))
 return {m,available:Array.isArray(registry?.entries),rows,links,index,types,docs,platforms,degree,state,incoming,outgoing,issues,revision,previous,delta,baseline,changes}
}
export function sources(rows){
 const map=new Map()
 for(const row of rows)for(const path of paths(row)){
  if(!map.has(path))map.set(path,[])
  map.get(path).push(row)
 }
 return [...map].sort(([a],[b])=>a.localeCompare(b,'en'))
}
export function matches(model,row,{q,kind,status}){
 const term=q.trim().toLowerCase()
 return (!kind||row.type===kind)&&(!status||status===model.state(row.id))&&(!term||
  [row.id,row.name,row.type,typeOf(row),...paths(row),row.hash,row.fingerprint,model.state(row.id)].join(' ').toLowerCase().includes(term))
}
export function sorted(rows,sort,model){
 const desc=sort.startsWith('-'),key=desc?sort.slice(1):sort
 const value={id:x=>x.id,name:x=>x.name||x.id,type:typeOf,source:x=>x.source||'',count:x=>model.degree(x.id),status:x=>model.state(x.id)}
 if(!Object.hasOwn(value,key))return rows
 const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
 return rows.slice().sort((a,b)=>{
  const x=value[key](a),y=value[key](b)
  return (desc?-1:1)*(key==='count'?x-y:collator.compare(x,y))||collator.compare(a.id,b.id)
 })
}
// Breadth-first walk. Filters retain connecting paths to deeper matches, even in cycles.
export function trace(model,{center,dir,depth,type,platform}){
 const distance=new Map([[center,0]]),seen=new Set(),queue=[center],previous=new Map()
 const matches=new Set(),keep=new Set([center])
 for(const id of queue){
  const level=distance.get(id)
  if(level>=depth)continue
  const edges=[...(dir==='out'?[]:model.incoming.get(id)||[]),...(dir==='in'?[]:model.outgoing.get(id)||[])]
  for(const edge of edges){
   seen.add(edge)
   const other=id===edge.from?edge.to:edge.from
   if(distance.has(other))continue
   const row=model.index.get(other)
   distance.set(other,level+1)
   previous.set(other,id)
   queue.push(other)
   if(type&&type!==row?.type||platform&&!model.platforms.get(other)?.has(platform))continue
   matches.add(other)
   for(let key=other;!keep.has(key);key=previous.get(key))keep.add(key)
  }
 }
 const edges=[...seen].filter(e=>keep.has(e.from)&&keep.has(e.to))
 return {distance,matches,edges,ids:queue.filter(id=>keep.has(id))}
}
