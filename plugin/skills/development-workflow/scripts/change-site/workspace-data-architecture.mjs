import {readCode} from './code-view.mjs'
import {architectureStatus} from './engineering-model.mjs'
import {availability,ids,list,name,page,pending,pick,rows,safeText,text} from './workspace-data-shared.mjs'

const groups={
 targets:'target',implementations:'implementation',services:'service',endpoints:'api',entities:'table',
 bindings:'binding',features:'feature',requirements:'requirement',criteria:'criterion',screens:'screen',
 cases:'test',tasks:'task',modules:'module',components:'component',docs:'document',actions:'action'
}
// Only public scalar fields and explicitly shaped nested rows leave the snapshot.
const scalar=v=>typeof v==='boolean'||Number.isFinite(v)?v:safeText(v)
const file=v=>safeText(v)&&!/^\s*[\\/]/.test(v)?v:null
function fields(item,keys){
 const out=pick(item,keys)
 for(const [key,v] of Object.entries(out)){
  const clean=key==='source'||key==='codeFiles'?file:scalar
  out[key]=Array.isArray(v)?v.map(clean).filter(x=>x!=null):clean(v)
 }
 return out
}
const steps=value=>rows(value).map(s=>fields(s,['kind','label','action','entityId','serviceId','operationId','source','from','to']))
const contractFields=['contract','access','authentication','request','response','validation','errors','version','dependencies']
const site=s=>typeof s==='object'&&s?fields(s,['ownerId','line','column','awaited','state']):scalar(s)
function history(registry){
 const delta=registry?.delta
 const previousRevision=delta?.newProject?null:safeText(registry?.previous)||safeText(delta?.previous)
 if(!previousRevision||!delta||delta.previous&&delta.previous!==previousRevision)return {previousRevision,delta:null}
 const diff=fields(delta,['newProject','previous','added','changed','removed','impacted'])
 // Raw before/after contract strings can include environment values.
 if(Array.isArray(delta.semantic))diff.semantic=rows(delta.semantic).map(s=>fields(s,['id','field']))
 return {previousRevision,delta:diff}
}

// Reconstruct the compact code payload, keeping flow-only records outside its
// scope and dangling links which the code explorer intentionally filters out.
function combinedFlow(flow,duplicates){
 const nodes=rows(flow?.nodes),edges=rows(flow?.edges),code=flow?.code
 if(!code)return {nodes,edges,unresolved:flow?.unresolved,revision:flow?.revision}
 const seen=new Set()
 for(const n of nodes){
  if(seen.has(n.id)&&safeText(n.id))duplicates.add(n.id)
  seen.add(n.id)
 }
 const extra=rows(code.rows),links=rows(code.links)
 const result=readCode({nodes,edges:edges.filter(e=>e.directed!==false),code:{...code,rows:extra,links}})
 const included=new Set(extra.map(n=>n.id))
 for(const n of nodes)if(!included.has(n.id))result.nodes.push(n)
 for(const e of edges)if(e.directed===false||!included.has(e.from)||!included.has(e.to))result.edges.push(e)
 return result
}

// Some legacy indexes omit action and binding endpoint IDs. Follow only
// explicit references, never adjacency or a shared implementation.
function documentLinks(m,connect){
 const refs=(item,keys,from=item.id)=>{
  for(const field of keys){
   const value=item[field]
   for(const to of Array.isArray(value)?value:[value])if(text(from)&&text(to))connect(from,to,field)
  }
 }
 for(const item of rows(m.features))refs(item,['dependsOn','moduleIds'])
 for(const item of rows(m.requirements))refs(item,['featureId'])
 for(const item of rows(m.criteria))refs(item,['requirementId'])
 for(const item of rows(m.screens)){
  refs(item,['parent','featureIds','platformId','componentIds'])
  for(const action of [...rows(item.actions),...rows(item.operations)]){
   if(text(action.id)&&text(item.id))connect(item.id,action.id,'actions')
   refs(action,['to','endpointId','endpointIds'],text(action.id)||item.id)
  }
 }
 for(const item of rows(m.bindings))refs(item,['screenId','actionId','endpointId','endpointIds'])
 for(const item of rows(m.endpoints)){
  refs(item,['featureIds','serviceId','entityIds','actionIds','criterionIds'])
  const seen=new Set([item.serviceId,...list(item.entityIds)])
  for(const step of rows(item.executionPath))for(const field of ['serviceId','entityId','operationId']){
   const id=text(step[field])
   if(id&&!seen.has(id)){connect(item.id,id,'executionPath.'+field);seen.add(id)}
  }
 }
 for(const item of rows(m.entities))for(const column of rows(item.columns)){
  if(text(column.references))connect(item.id,column.references.split('.')[0],'foreignKey')
 }
 for(const item of rows(m.implementations))refs(item,['featureId','platformId','screenIds','serviceIds','endpointIds','moduleIds'])
 for(const item of rows(m.tasks))refs(item,['featureIds','criterionIds','platformId','depends','relatedIds'])
 for(const item of rows(m.cases)){
  refs(item,['targetId','featureIds','criterionIds','relatedIds'])
  for(const target of rows(item.targets))if(text(target.targetId))connect(item.id,target.targetId,'platformId')
 }
}
// Keep the code graph and the registry in one ID space. Never infer an execution path
// from adjacency, a matching name, or a shared target.
function graph(m,context){
 const c=m.content,flow=c.flow
 const stale=text(c.revision)&&text(c.registry?.revision)&&c.revision!==c.registry.revision
 const registry=stale?null:c.registry
 const nodes=new Map(),edges=[],unresolved=[],seen=new Set(),incomplete=new Set()
 const duplicates=new Set()
 const source=combinedFlow(flow,duplicates)
 if(duplicates.size)incomplete.add('flow')
 if(stale)incomplete.add('registry')
 for(const id of context.ambiguousFeatures)if(safeText(id))duplicates.add(id)
 const bySource={flow:new Set(),registry:new Set(),document:new Set()}
 function addNode(item,kind,origin){
  const id=safeText(item.id)
  if(!id){incomplete.add(origin);return}
  if(bySource[origin].has(id)){duplicates.add(id);incomplete.add(origin)}
  bySource[origin].add(id)
  const current=nodes.get(id)
  if(!current){
   const label=item.type==='code'?file(name(item)):safeText(item.label)||safeText(name(item))
   nodes.set(id,{id,kind:safeText(kind)||safeText(item.type),label:label||id,
    origin:safeText(item.origin)||origin,
    ...fields(item,['source','detail','confidence','platformId','line','column','operation','method','type','codeFiles']),
    ...item.path&&{path:kind==='api'?safeText(item.path):file(item.path)}})
  }else{
   if(current.label===id)current.label=safeText(item.label)||safeText(name(item))||id
   if(!current.source&&file(item.source))current.source=item.source
   for(const key of ['platformId','confidence'])if(!current[key]&&safeText(item[key]))current[key]=item[key]
  }
  // Registry source is the owning document. Keep its code mapping even when
  // the node was first discovered in a separate static flow.
  const node=nodes.get(id)
  const code=origin==='registry'?file(item.code):origin==='document'?file(item.source):null
  if(code&&!node.code)node.code=code
  if(origin==='registry'&&current&&Array.isArray(item.codeFiles))node.codeFiles=item.codeFiles.filter(file)
 }
 for(const item of source.nodes)addNode(item,item.kind,'flow')
 for(const item of rows(registry?.entries))addNode(item,Object.hasOwn(groups,item.type)?groups[item.type]:item.kind||item.type,'registry')
 for(const [key,kind] of Object.entries(groups)){
  if(key==='actions')continue
  for(const row of rows(m[key]))addNode(row,kind,'document')
 }
 for(const s of rows(m.screens))for(const a of [...rows(s.actions),...rows(s.operations)]){
  if(text(a.id))addNode(a,'action','document')
 }
 // Multiple projections of one ID are normal. Multiple owners within a single
 // source are ambiguous and must not drive the inspector or an impact trace.
 for(const id of duplicates)nodes.delete(id)
 function link(item,origin){
  const from=safeText(item.from),to=safeText(item.to)
  const kind=safeText(item.kind)||safeText(item.field)||safeText(item.relation)
  const edge={from,to,kind,origin:safeText(item.origin)||origin,
   ...fields(item,['id','label','confidence','source','directed','line','column'])}
  if(item.site)edge.site=site(item.site)
  const key=JSON.stringify(edge)
  if(seen.has(key))return
  seen.add(key)
  if(!nodes.has(from)||!nodes.has(to)){
   incomplete.add(origin)
   unresolved.push({...edge,reason:duplicates.has(from)||duplicates.has(to)?'ambiguous':'missing'})
  }else edges.push(edge)
 }
 for(const row of source.edges)link(row,'flow')
 const indexed=new Set()
 for(const row of rows(registry?.links)){
  link(row,'registry')
  indexed.add(JSON.stringify([row.from,row.to,text(row.kind)||text(row.field)||text(row.relation)]))
 }
 if(!pending(m,'registry'))documentLinks(m,(from,to,kind)=>{
  if(!indexed.has(JSON.stringify([from,to,kind])))link({from,to,kind},'document')
 })
 const limits=ids(flow?.limits,source.limits).filter(safeText)
 if(stale)limits.push('Registry revision differs from the project snapshot. Registry links and history are unavailable.')
 const truncation={}
 for(const key of ['nodes','edges'])if(flow?.truncation?.[key])
  truncation[key]=fields(flow.truncation[key],['kept','omittedAtLeast','reason'])
 const pathRows=rows(flow?.paths)
 const paths=pathRows.filter(p=>[...list(p.nodes),p.from,p.to].every(id=>id===undefined||nodes.has(id))).map(p=>({
  ...fields(p,['from','to','nodes','confidence']),executionPath:steps(p.executionPath),
  sites:list(p.sites).map(site),conditions:rows(p.conditions).map(r=>fields(r,['at','arm']))
 }))
 if(paths.length!==pathRows.length){
  incomplete.add('flow')
  limits.push('Paths with missing or ambiguous objects omitted: '+(pathRows.length-paths.length))
 }
 const unresolvedCode=rows(source.unresolved).map(s=>fields(s,['from','line','column','reason','candidateIds','candidatesTruncated']))
 if(flow&&(list(flow.limits).length||list(source.limits).length||flow.truncation||unresolvedCode.length||
  flow.code&&(!Array.isArray(flow.code.rows)||!Array.isArray(flow.code.links))))incomplete.add('flow')
 const map={nodes:[...nodes.values()],edges,unresolved,duplicateIds:[...duplicates],limits,unresolvedCode,
  truncation:Object.keys(truncation).length?truncation:null,paths,codeRevision:safeText(source.revision),
  revision:safeText(c.revision)||safeText(registry?.revision),...history(registry)}
 return {map,incomplete,bySource,duplicates}
}

function inspection(c){
 const a=c.architecture,syntax=c.syntaxCoverage
 const checks=a?architectureStatus({importsChecked:Number.isInteger(a.importsChecked)?a.importsChecked:0,
  entries:rows(a.entries),issues:rows(a.issues),skipped:list(a.skipped),languages:rows(a.languages)}):null
 const issues=rows(a?.issues).map(i=>({...fields(i,['kind','targetId','message','line']),path:file(i.path)}))
 const coverage=syntax?{...fields(syntax,['eligible','inspected','skipped','unsupported']),
  languages:rows(syntax.languages).map(l=>fields(l,['name','ext','parser','framework','selected','parsed','declarations','calls','unresolved']))}:null
 return {checks,issues,coverage}
}

export function architectureData(m,project,context={input:m,ambiguousFeatures:[]}){
 const c=m.content
 const {map,incomplete,bySource,duplicates}=graph(m,context)
 const {checks,issues,coverage}=inspection(c)
 const inventory=['targets','implementations','services','endpoints','entities','bindings']
 const values={targets:project.targets,...pick(m,inventory.slice(1))}
 const parts={}
 const lookup=(key,keys)=>rows(values[key]).map(row=>{
  const id=safeText(row.id)
  const item={id,name:safeText(name(row)),...fields(row,keys)}
  if(!id||duplicates.has(id))item.ambiguous=true
  if(key==='endpoints'){
   if(Array.isArray(row.executionPath))item.executionPath=steps(row.executionPath)
   // The inspector reads contract descriptions. Do not project raw payloads,
   // headers, or structured values accepted by older project readers.
   for(const field of contractFields)if(Object.hasOwn(row,field)){
    const value=safeText(row[field])
    item[field]=value&&!/^\s*[\[{]|(?:^|\s)(?:authorization|cookie|set-cookie)\s*:/i.test(value)?value:null
   }
  }
  if(key==='entities'&&Array.isArray(row.columns))item.columns=rows(row.columns).map(col=>fields(col,['name','type','nullable','references']))
  return item
 })
 for(const key of inventory)parts[key]=availability(m[key],rows(m[key]).some(x=>!safeText(x.id)||duplicates.has(x.id)))
 const detail=(key,records,relations)=>{
  if(pending(m,key))return 'pending'
  if(!c[key])return 'unavailable'
  if(incomplete.has(key)||!Array.isArray(records)||!Array.isArray(relations))return 'partial'
  return bySource[key].size?'ready':'empty'
 }
 const flow=detail('flow',c.flow?.nodes??c.flow?.code?.rows,c.flow?.edges??c.flow?.code?.links)
 const registry=detail('registry',c.registry?.entries,c.registry?.links)
 const deferred=flow==='pending'||registry==='pending'
 const limited=coverage?.skipped||coverage?.unsupported||coverage?.eligible>coverage?.inspected
 const partial=incomplete.size||duplicates.size||flow==='partial'||registry==='partial'||limited
 const known=map.nodes.length||c.flow||c.registry||Object.keys(groups).some(key=>Array.isArray(context.input[key]))
 const graphState=deferred&&!map.nodes.length?'pending':availability(known?map.nodes:null,partial||deferred)
 const summary=fields(m.architecture||{},['backend','database','dependencies','decisions'])
 const endpoints=lookup('endpoints',['kind','method','path','operation','trigger','provider','serviceId','featureIds','entityIds','actionIds','criterionIds','source','handler','state','evidenceIds'])
 // Studio may build a documented graph with path discovery disabled. Reuse
 // the author's ordered steps, without inventing a call chain or runtime proof.
 for(const op of endpoints)if(!op.ambiguous&&op.executionPath?.length){
  map.paths.push({id:op.id,name:'Documented · '+(op.name||op.id),origin:'document',confidence:'recorded',executionPath:op.executionPath})
 }
 return page({...parts,flow,registry,graph:graphState,summary:availability(m.architecture&&summary),
  checks:availability(c.architecture,checks?.missing||checks?.skipped||checks?.checked===0),
  coverage:availability(c.syntaxCoverage,limited)
 },{
  ...map,checks,issues,coverage,summary,targets:lookup('targets',['platform','technology']),
  implementations:lookup('implementations',['platformId','featureId','moduleIds','serviceIds','screenIds','endpointIds','source','trigger']),
  services:lookup('services',['source','platformId']),
  endpoints,
  entities:lookup('entities',['source','primaryKey','indexes','constraints']),
  bindings:lookup('bindings',['screenId','source','handler','actionId','endpointId','endpointIds'])
 })
}
