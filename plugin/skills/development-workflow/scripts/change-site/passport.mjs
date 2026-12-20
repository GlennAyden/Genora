import {changeScope} from './change-scope.mjs'

export function passports(m,inv,features){
 const result=Object.create(null)
 for(const f of features){
  const scope=changeScope(m,inv,[f.id])
  const subjects=new Set(Object.entries(scope).flatMap(([k,ids])=>['code','domains','documents','targets'].includes(k)?[]:ids))
  const events=(m.events||[]).filter(e=>e.affectedIds.some(id=>subjects.has(id))).map(e=>e.id)
  const related=items=>(items||[]).filter(x=>x.affectedIds?.some(id=>subjects.has(id))||subjects.has(x.findingId)).map(x=>x.id)
  const assetIds=(m.content.assets||[]).filter(asset=>asset.featureIds.includes(f.id)).map(asset=>asset.id)
  result[f.id]={scope,dependsOn:f.dependsOn||[],consumers:features.filter(x=>x.dependsOn?.includes(f.id)).map(x=>x.id),assetIds,events,
   decisions:related(m.decisions),constraints:related(m.constraints),lessons:related(m.lessons)}
 }
 return result
}

// Store bounded references for the lazy Passport. No second copy of the graph.
export function attachGroupLinks(model,flow){
 if(!flow?.code)return
 const modules=new Map(),paths=new Map(),links=new Map()
 for(const node of flow.code.rows){
  if(node.path)paths.set(node.id,node.path)
  if(node.kind==='module'&&node.path&&node.groupId)modules.set(node.path,node)
 }
 const link=(file,peer,edge,side)=>{
  const local=modules.get(file),path=paths.get(peer)
  if(!local||!path||file===path)return
  if(!links.has(file))links.set(file,[])
  const rows=links.get(file)
  if(rows.length<13)rows.push({peer,side,kind:edge.kind,line:edge.evidence?.[0]?.line,confidence:edge.confidence})
 }
 for(const edge of flow.code.links){
  if(!edge.directed||!['import','call','new','jsx','tag'].includes(edge.kind))continue
  link(paths.get(edge.from),edge.to,edge,'Uses')
  link(paths.get(edge.to),edge.from,edge,'Used by')
 }
 const fileOf=ref=>ref.split('#')[0].replace(/:\d+(?::\d+)?$/,'').replaceAll('\\','/').replace(/^\.\//,'')
 const targets=new Map()
 for(const impl of model.implementations||[]){
  if(!impl.source||!impl.platformId)continue
  const key=impl.featureId+'\0'+fileOf(impl.source)
  if(!targets.has(key))targets.set(key,new Set())
  targets.get(key).add(impl.platformId)
 }
 for(const [feature,pass] of Object.entries(model.content.passports||{})){
  const rows=[]
  for(const path of pass.scope?.code||[]){
   const file=fileOf(path),node=modules.get(file)
   if(!node)continue
   const refs=links.get(file)||[]
   rows.push({id:node.id,path,group:node.groupId,bridge:node.bridge,targets:[...targets.get(feature+'\0'+file)||[]].sort(),
    refs:refs.slice(0,12),more:refs.length>12})
  }
  if(rows.length)pass.modules=rows
 }
}
