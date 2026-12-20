import {checksum} from './checkpoints.mjs'
import {queryImpact} from './code-impact.mjs'
const fieldKey=(row,name)=>JSON.stringify([row.product,row.basis==='Prisma model',row.name,name])
const fieldId=key=>'COL-'+checksum(key).slice(0,20)
const endpoint=(source,name)=>JSON.stringify([source,name])
const rowsOf=scan=>[...scan.database?.entities||[],...scan.database?.declarations||[]]
export function indexColumns(scan,nodes,edges,limits){
 const fields=new Map(),links=new Set()
 const index=new Map((scan.flow?.nodes||[]).map(n=>[n.id,n]))
 function connect(from,to,kind,confidence='observed'){
  const pair=JSON.stringify([from,to,kind])
  if(links.has(pair)||!nodes.has(from)||!nodes.has(to))return
  if(links.size>=32000){limits.add('Column evidence limit reached.');return}
  links.add(pair)
  edges.push({from,to,kind,directed:true,confidence,origin:'schema'})
 }
 const rows=rowsOf(scan).filter(row=>!row.dropHistory)
 for(const row of rows){
  const fieldsByName=new Map()
  fields.set(endpoint(row.source,row.name),fieldsByName)
  for(const col of row.columns){
   const id=fieldId(fieldKey(row,col.name))
   if(nodes.has(id)){limits.add('Column identity conflict.');continue}
   fieldsByName.set(col.name,id)
   nodes.set(id,{id,kind:'column',label:row.name+'.'+col.name,path:row.source,line:row.line,product:row.product,
    type:col.type,schemaRevision:row.schemaRevision,confidence:'observed',origin:'schema'})
  }
 }
 for(const row of rows)if(row.physical){
  const columns=fields.get(endpoint(row.source,row.name))
  const physical=fields.get(endpoint(row.physical.source,row.physical.name))
  for(const c of row.columns)if(c.physical)connect(columns.get(c.name),physical?.get(c.physical),'maps-column')
 }
 for(const edge of scan.flow?.edges||[]){
  if(edge.kind!=='storage'||edge.confidence==='unmapped')continue
  const q=index.get(edge.from),table=nodes.get(edge.to)
  if(q?.kind!=='query'||table?.kind!=='table')continue
  const columns=fields.get(endpoint(table.path,table.label))
  if(!columns)continue
  for(const r of q.reads||[])connect(q.id,columns.get(r.field),r.role==='filter'?'filters-column':'reads-column',edge.confidence)
  for(const name of q.writes||[])connect(q.id,columns.get(name),'writes-column',edge.confidence)
  for(const r of q.lineage?.outputs||[])if(r.field)connect(q.id,columns.get(r.field),'returns-column',edge.confidence)
 }
}

// Retain only references to a known consumer and its test file in a diff.
// Name changes are hypotheses. Never apply or infer a database migration.
export function schemaDelta(before,after,build){
 const unavailable={status:'unavailable',changes:[]}
 if(!before?.database||!after.database)return unavailable
 try{
  const columns=scan=>{
   const map=new Map()
   for(const row of rowsOf(scan)){
    if(row.dropHistory)continue
    for(const c of row.columns){
     const key=fieldKey(row,c.name)
     if(map.has(key)||map.size>=8192||!/^(\w+\.)?\w+$/.test(row.name)||!/^[$\w]+$/.test(c.name))throw Error()
     map.set(key,{type:c.type,field:c.name,table:row.name,product:row.product,basis:row.basis,nullable:c.nullable,physical:c.physical,tableMapping:row.physical?.name})
    }
   }
   return map
  }
  const a=columns(before),b=columns(after),changes=[]
  const limits={before:before.database.limits||[],after:after.database.limits||[]}
  const incomplete=rows=>rows.some(m=>!/Prisma model names may differ/.test(m))
  for(const key of [...new Set([...a.keys(),...b.keys()])].sort()){
   const x=a.get(key),y=b.get(key)
   const action=!x?(incomplete(limits.before)?'newly visible':'added'):!y?(incomplete(limits.after)?'missing from partial scan':'removed'):x.type!==y.type?'type':x.nullable!==y.nullable?'nullability':x.physical!==y.physical||x.tableMapping!==y.tableMapping?'mapping':undefined
   if(action)changes.push({id:fieldId(key),action,...(x||y),priorType:x?.type,nextType:y?.type,priorNullable:x?.nullable,nextNullable:y?.nullable,
    priorMapping:x?.tableMapping&&[x.tableMapping,x.physical],nextMapping:y?.tableMapping&&[y.tableMapping,y.physical]})
  }
  if(!changes.length)return {status:'no visible change',changes,limits}
  const prior=build(before),current=build(after)
  const max=32
  for(const c of changes.slice(0,max)){
   if(c.action==='removed'){
    const same=r=>r.type===c.type&&r.table===c.table&&r.product===c.product&&r.basis===c.basis
    const matches=changes.filter(r=>r.action==='added'&&same(r))
    if(matches.length===1&&changes.filter(r=>r.action==='removed'&&same(r)).length===1)c.possibleRename=matches[0].id
   }
   for(const [label,graph,scan] of [['before',prior,before],['after',current,after]]){
    const node=graph.nodes.find(n=>n.id===c.id)
    if(!node)continue
    const impact=queryImpact(graph,scan,node)
    c[label]={consumers:impact.reached.filter(x=>x.distance>0).map(({id,distance,via,relation,confidence,node})=>({id,distance,via,relation,confidence,kind:node.kind})),
     tests:impact.suites,features:impact.features,limits:impact.limits}
   }
  }
  return {status:'static review',limits,changes:changes.slice(0,max),omitted:Math.max(0,changes.length-max)}
 }catch{return unavailable}
}
