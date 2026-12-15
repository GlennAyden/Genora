import {sourceAllowed} from './source-policy.mjs'
import {maxExtraSteps} from './backend-paths.mjs'

const id=x=>typeof x==='string'&&/^[\w-]{1,160}$/.test(x)
const identifier=x=>typeof x==='string'&&/^[a-z_][a-z0-9_$]{0,95}$/i.test(x)
const table=x=>typeof x==='string'&&x.length<194&&x.split('.').length<=2&&x.split('.').every(identifier)
const crud=x=>['create','read','update','delete'].includes(x)
const rows=a=>Array.isArray(a)?a:[]
const key=(product,name)=>JSON.stringify([product,name.toLowerCase()])
const orm=row=>row?.basis==='Prisma model'
const index=(map,k,v)=>{
 if(!map.has(k))map.set(k,[])
 map.get(k).push(v)
}
function location(source,line){
 if(typeof source!=='string'||source.length>512)return {}
 const match=/^([^#:\r\n]+)(?::(\d{1,9}))?(?:#[^#\r\n]*)?$/.exec(source)
 if(!match||!sourceAllowed(match[1],'checkpoint'))return {}
 const n=Number(match[2])||line
 return {path:match[1],...(Number.isSafeInteger(n)&&n>0?{line:n}:{})}
}

// Compare only known families. Numeric precision, SQL domains, enum values,
// custom mappings and database-specific coercions need a separate review.
const families=new Map(Object.entries({
 text:'string text varchar nvarchar char nchar character clob citext',
 integer:'int integer int2 int4 int8 smallint bigint serial bigserial smallserial',
 decimal:'decimal numeric float float4 float8 double real number',
 boolean:'boolean bool',timestamp:'timestamp datetime timestamptz datetime2',
 date:'date',time:'time',json:'json jsonb',bytes:'bytes bytea blob binary varbinary',uuid:'uuid'
}).flatMap(([family,list])=>list.split(' ').map(token=>[token,family])))
function family(type){
 if(typeof type==='string'&&type.length<96)
  return families.get(/^([a-z0-9]+)(?:\(\d+(?:,\s*\d+)?\))?$/i.exec(type.trim())?.[1]?.toLowerCase())
}
function mismatch(a,b){
 // Storage adapters routinely expose these physical types differently.
 return a&&b&&a!==b&&![['integer','decimal'],['text','uuid'],['date','timestamp']]
  .some(pair=>pair.includes(a)&&pair.includes(b))
}

export function storageContracts({model={},scan={},owner=()=>'.',emit,limit,extraSteps}){
 const db=scan.database||{},links=[],tables=new Map(),byName=new Map(),docs=new Map(),entities=new Map()
 const recorded=[],byOperation=new Map(),sqlSteps=new Map(),covered=new Set(),fieldMaps=new Map(),origins=new Map()
 let remaining=80000
 function bounded(list,count){
  const a=rows(list)
  const n=Math.max(0,Math.min(count,remaining,a.length))
  remaining-=n
  if(n<a.length)limit('Storage contract detail limit reached.')
  return a.slice(0,n)
 }
 function link(row){
  if(links.length<8192)links.push(row)
  else limit('Storage query link limit reached.')
 }
 for(const row of [...bounded(db.entities,1024),...bounded(db.declarations,1024)]){
  if(row.dropHistory)continue
  const {path}=location(row.source)
  if(!path||!table(row.name))continue
  const name=key(row.product??owner(path),row.name)
  index(tables,name,row)
  index(byName,row.name.toLowerCase(),row)
  const fields=new Map()
  for(const c of bounded(row.columns,8192))if(identifier(c.name))fields.set(c.name,c)
  fieldMaps.set(row,fields)
  const additions=new Map()
  for(const migration of bounded(row.additions,8192))
   for(const col of bounded(migration.columns,8192))if(fields.has(col))additions.set(col,migration)
  origins.set(row,additions)
 }
 function compare(expected,actual,ids,level,cross=false){
  const fields=fieldMaps.get(actual)
  for(const col of bounded(expected.columns,8192)){
   if(!identifier(col.name))continue
   const c=fields.get(col.name)
   const added=origins.get(actual).get(col.name)
   const finding={ids,field:col.name,...location(added?.source||actual.source,added?.line||actual.line)}
   if(!c){
    emit({...finding,code:'storage-column-missing',level:'review',message:'A declared field was not found in the paired storage source. Check mappings and migrations.'})
    continue
   }
   const a=family(col.type),b=family(c.type)
   if(!a||!b)limit('Custom or unsupported column types were not compared.')
   if(mismatch(a,b))emit({...finding,code:cross?'storage-orm-type':'storage-column-type',level,
    expected:a,observed:b,message:'Column type families differ between declarations.'})
   if(typeof c.nullable==='boolean'&&typeof col.nullable==='boolean'&&c.nullable!==col.nullable)
    emit({...finding,code:'storage-nullability',level,expected:col.nullable?'nullable':'required',
     observed:c.nullable?'nullable':'required',message:'Column nullability differs between declarations.'})
  }
 }

 // A documented source path (or migration path) resolves product ownership.
 // A name alone never disambiguates multiple products.
 const pairs=new Map()
 for(const e of bounded(model.entities,4096)){
  if(!id(e.id))continue
  entities.set(e.id,e)
  if(!table(e.name)){limit('Some logical entity names cannot be paired with storage identifiers.');continue}
  const paths=[location(e.source).path,location(e.migration).path].filter(p=>p&&/\.(sql|prisma)$/i.test(p))
  const scopes=new Set(paths.map(owner))
  let found=byName.get(e.name.toLowerCase())||[]
  if(scopes.size===1)found=tables.get(key([...scopes][0],e.name))||[]
  const products=new Set(found.map(r=>r.product??owner(r.source)))
  if(scopes.size>1||products.size>1){
   limit('Multiple products declare a matching table. Provide a scoped schema path.')
   continue
  }
  const product=[...scopes][0]??[...products][0]
  if(!found.length){
   if(paths.length)emit({code:'storage-table',level:'review',ids:[e.id],path:paths[0],
    message:'The recorded table or model was not found in the scanned declarations. Check schema scope and aliases.'})
   continue
  }
  const direct=found.filter(row=>paths.includes(row.source)||paths.some(p=>row.additions?.some(a=>a.source===p)))
  if(paths.length&&!direct.length){
   emit({code:'storage-mapping',level:'review',ids:[e.id],path:paths[0],message:'The declaration source differs from the recorded schema location.'})
   continue
  }
  if(product!==undefined)index(docs,key(product,e.name),e)
  const primary=direct.find(row=>row.source===location(e.source).path)||direct[0]||(found.length===1?found[0]:null)
  if(primary)compare(e,primary,[e.id],direct.length&&primary.name===e.name?'conflict':'review')
  if(direct.length===2)pairs.set(key(product,e.name),e.id)
 }
 for(const [name,items] of tables){
  const logical=items.find(orm),physical=items.find(row=>!orm(row))
  if(!logical||!physical)continue
  if(logical.mapped||items.length!==2){
   limit('Mapped or ambiguous ORM identifiers require explicit physical names.')
   continue
  }
  const pair=pairs.get(name)
  compare(logical,physical,pair?[pair]:[],pair&&logical.name===physical.name?'conflict':'review',true)
 }

 function remember(operationId,entityId,action,source){
  if(!id(operationId)||!entities.has(entityId))return
  const row={operationId,entityId,...(crud(action)?{action}:{}),...location(source)}
  recorded.push(row)
  index(byOperation,operationId,row)
  if(row.path&&/\.sql$/i.test(row.path))index(sqlSteps,row.path,row)
 }
 for(const op of bounded(model.endpoints,2000)){
  const seen=new Set()
  for(const step of bounded(op.executionPath,256))if(step.kind==='query'){
   seen.add(step.entityId)
   remember(op.id,step.entityId,step.action,step.source||op.source)
  }
  for(const value of bounded(op.entityIds,256))if(!seen.has(value))remember(op.id,value,undefined,op.source)
 }
 function query(q,backendId){
  if(!table(q.entity))return
  const loc=location(q.source,q.line)
  if(!loc.path)return
  const product=q.product??owner(loc.path),name=key(product,q.entity)
  const list=tables.get(name)||[],matchesKind=list.filter(x=>orm(x)===!!backendId)
  const declaration=matchesKind.length===1?matchesKind[0]:backendId&&list.length===1?list[0]:undefined
  const columns=bounded(q.columns,96).filter(identifier)
  const operationId=id(backendId)?backendId:undefined
  const candidates=bounded(operationId?byOperation.get(operationId):sqlSteps.get(loc.path),256)
   .filter(step=>operationId||!step.line||step.line===loc.line)
  const mapped=bounded(docs.get(name),256)
  const ids=new Set(mapped.map(e=>e.id))
  const relevant=candidates.filter(step=>ids.has(step.entityId))
  const named=new Set(relevant.map(s=>s.entityId))
  const entityId=named.size===1?[...named][0]:ids.size===1?[...ids][0]:undefined
  const operations=new Set(relevant.map(s=>s.operationId))
  const op=operationId||(operations.size===1?[...operations][0]:undefined)
  const finding={ids:[op,entityId].filter(Boolean),...loc}
  if(!declaration)limit('A query target has no unique declaration in the selected product.')
  if(!entityId||!op)limit('Some storage access paths lack an unambiguous operation or entity mapping.')
  if(!crud(q.action))limit('The query action could not be established.')
  const exact=declaration&&(declaration.name===q.entity||orm(declaration)&&
   declaration.name.charAt(0).toLowerCase()+declaration.name.slice(1)===q.entity)
  if(declaration&&exact)for(const field of columns)if(!fieldMaps.get(declaration).has(field)){
   emit({...finding,code:'storage-query-column',level:'review',field,
    message:'A queried field was not found in the selected schema. Check relation fields, aliases and migrations.'})
  }
  const mappedSteps=relevant.filter(s=>s.operationId===op&&s.entityId===entityId)
  const matches=mappedSteps.filter(s=>!s.action||s.action===q.action)
  if(matches.length){
   for(const step of matches)if(!step.line||step.path===loc.path&&step.line===loc.line)covered.add(step)
  }else if(mappedSteps.length&&crud(q.action)){
   const at=mappedSteps.find(s=>s.path===loc.path&&s.line&&s.line===loc.line)
   const expected=new Set(mappedSteps.map(s=>s.action))
   emit({...finding,code:'storage-action',level:at&&exact&&!q.conditional?'conflict':'review',
    ...(at||expected.size===1?{expected:(at||mappedSteps[0]).action}:{}),observed:q.action,
    message:'The observed storage action differs from the documented query steps.'})
  }else if(operationId&&candidates.length&&entityId&&!relevant.length){
   emit({...finding,code:'storage-mapping',level:'review',message:'This operation references a table outside its documented storage path.'})
  }
  link({...loc,...(op?{operationId:op}:{}),...(entityId?{entityId}:{}),...(crud(q.action)?{action:q.action}:{}),columns,
   ...(q.conditional?{conditional:true}:{}),
   confidence:!q.conditional&&exact&&crud(q.action)&&(!backendId||orm(declaration))?'observed':'candidate'})
 }
 for(const statement of bounded(db.statements,4096))query(statement)
 const operations=bounded(scan.backend?.operations,2000)
 for(const op of operations){
  if(!id(op.id))continue
  for(const step of bounded(op.steps,80))if(step.kind==='query')query(step,op.id)
 }
 // Keep the existing summary checks first. The additional evidence is
 // already scoped to this operation, deduplicated and bounded by the walker.
 if(extraSteps?.size)for(const op of operations){
  if(!id(op.id))continue
  for(const step of bounded(extraSteps.get(op.id),maxExtraSteps))if(step.kind==='query')query(step,op.id)
 }
 for(const step of recorded)if(!covered.has(step)){
  link({...step,columns:[],confidence:'recorded'})
  limit('Some recorded storage steps were not confirmed by static query observations.')
 }
 return links
}
