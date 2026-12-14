// Existing v1 documents may predate standardsVersion. Keep their source labels intact.
export function policy(schema){
 const config=schema['x-genora']
 const aliases=config.statusAliases.development
 const development=schema.$defs.tasks.properties.status.enum.filter(x=>!Object.hasOwn(aliases,x))
 const labels=spec=>Object.fromEntries(spec.enum.map((k,i)=>[k,spec['x-labels'][i]]))
 const fields=schema.$defs.findings.properties
 const kinds=schema.$defs.endpoints.properties.kind
 const interfaceFields=Object.fromEntries(kinds.enum.map((k,i)=>[k,kinds['x-required'][i]]))
 return {...config,interfaceFields,impact:labels(fields.severity),urgency:labels(fields.priority),proofScopes:labels(schema.$defs.evidenceKind),status:{...config.status,development,testing:schema.$defs.runs.properties.result.enum}}
}
export function statusCode(rules,group,label){
 const options=rules.status[group]
 const key=Object.keys(rules.statusAliases[group]||{}).find(k=>k.toLowerCase()===label?.toLowerCase())
 return options.find(k=>k.toLowerCase()===label?.toLowerCase())||rules.statusAliases[group]?.[key]
}
export function checkProcess(m,nodes,warnings,rules){
 const strict=m.standardsVersion===1
 const issue=(id,problem)=>{
  if(strict)throw Error(id+' · '+problem)
  warnings.push(id+' · '+problem)
 }
 const validStage=s=>Object.hasOwn(rules.lifecycle,s)
 const resolved=new Map()
 for(const [id,{type,item}] of nodes){
  const prefix=rules.prefixes[type==='endpoints'&&item.kind==='job'?'jobs':type]
  if(strict&&prefix&&!id.startsWith(prefix+'-'))warnings.push(id+' · awalan yang disarankan '+prefix+'-')
  if(!strict)continue
  const fields={screens:{status:'development',designStatus:'design'},tasks:{status:'development'},features:{reviewStatus:'review'},endpoints:{state:'integration'},releases:{status:'deployment'}}
  for(const [key,group] of Object.entries(fields[type]||{})){
   const value=item[key]
   if(value===undefined)continue
   const mapped=statusCode(rules,group,value)
   if(!mapped)issue(id,'status '+group+' tidak dikenal · '+value)
   else if(strict&&['screens','tasks'].includes(type)&&key==='status'&&mapped==='Done'&&!item.evidenceIds?.length)issue(id,'Done memerlukan evidenceIds')
  }
  if(type==='features'&&item.lifecycle&&!validStage(item.lifecycle))issue(id,'tahap tidak dikenal '+item.lifecycle)
 }
 if(!strict)return resolved
 for(const event of [...(m.events||[])].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))){
  if(!event.fromStage&&!event.toStage)continue
  if(!validStage(event.fromStage)||!rules.lifecycle[event.fromStage].includes(event.toStage))issue(event.id,'transisi tidak sah')
  if(!event.reason?.trim())issue(event.id,'catat alasan transisi')
  const ids=event.affectedIds.filter(id=>nodes.get(id).type==='features')
  if(!ids.length)issue(event.id,'transisi perlu fitur terdampak')
  for(const id of ids){
   const previous=resolved.get(id)||nodes.get(id).item.lifecycle
   if(previous&&previous!==event.fromStage)issue(event.id,'riwayat '+id+' terputus')
   resolved.set(id,event.toStage)
  }
 }
 return resolved
}
