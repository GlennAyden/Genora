// Target-only relationships. Existing non-targeted data stays on the original validation path.
export function validateImplementations(m,nodes,links,warnings){
 const edge=(from,field,to,type)=>{
  if(nodes.get(to)?.type!==type)throw Error(from+' · referensi '+field+' tidak sesuai '+to)
  links.push({from,to,field})
 }
 const unique=new Set()
 for(const [id,{type,item:x}] of nodes){
  if(['implementations','screens','tasks','releases','runs','evidence','findings'].includes(type)&&x.platformId)
   edge(id,'platformId',x.platformId,'targets')
  if(type==='cases')for(const row of x.targets||[]){
   if(!links.some(k=>k.from===id&&k.field==='platformId'&&k.to===row.targetId))edge(id,'platformId',row.targetId,'targets')
  }
  if(type==='releases'&&x.platformId){
   const missing=['build','artifact','signing','installation','update','rollback'].filter(k=>!x[k])
   if(missing.length)warnings.push(id+' · periksa distribusi '+missing.join(', '))
   for(const t of x.taskIds||[]){
    const target=nodes.get(t).item.platformId
    if(target&&target!==x.platformId)throw Error(id+' · platform tugas rilis berbeda '+t)
   }
  }
  if(type!=='implementations')continue
  const key=JSON.stringify([x.featureId,x.platformId])
  if(unique.has(key))throw Error(id+' · implementasi fitur dan target ganda')
  unique.add(key)
  for(const [field,kind] of [['screenIds','screens'],['endpointIds','endpoints'],['serviceIds','services']]){
   for(const to of x[field]||[]){
    edge(id,field,to,kind)
    const other=nodes.get(to).item
    if(kind==='screens'&&other.platformId!==x.platformId)throw Error(id+' · layar berbeda target '+to)
    if(other.featureIds?.length&&!other.featureIds.includes(x.featureId))throw Error(id+' · fitur berbeda '+to)
   }
  }
  if(x.storage?.sync&&!x.storage.conflict)warnings.push(id+' · tentukan penanganan konflik sinkronisasi')
  if(x.nativeApis?.length&&!x.lifecycle)warnings.push(id+' · jelaskan lifecycle integrasi OS')
 }
}
