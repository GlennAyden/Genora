import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {discoverDatabase} from './db-discovery.mjs'
import {scriptFacts} from './scan-script.mjs'
import {backendPaths} from './backend-paths.mjs'
import {storageContracts} from './contract-storage.mjs'

function inspect(t,files,model,operations=[],owner=()=>'.'){
 const root=mkdtempSync(join(tmpdir(),'genora-storage-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,text] of Object.entries(files)){
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),text)
 }
 const database=discoverDatabase(root,Object.keys(files),owner)
 const findings=[],limits=new Set()
 const links=storageContracts({model,scan:{database,backend:{operations}},owner,
  emit:issue=>findings.push(issue),limit:message=>limits.add(message)})
 const report={database,findings,links,limits:[...limits]}
 assert.doesNotMatch(JSON.stringify(report),/DO_NOT_ECHO/)
 return report
}
const query=(entityId,action,source)=>({kind:'query',label:'Recorded action',entityId,action,source})
test('qualified tables and later ADD migrations retain exact lineage while statements never return row values',t=>{
 const files={
  'migrations/001.sql':'CREATE TABLE shop.orders (id INT PRIMARY KEY);',
  'migrations/002.sql':"-- later migration\nALTER TABLE shop.orders ADD COLUMN note TEXT NOT NULL DEFAULT 'DO_NOT_ECHO';",
  'queries/list.sql':"SELECT id, note AS label, outdated, 'DO_NOT_ECHO' FROM shop.orders WHERE id=3;"
 }
 const entity={id:'DB-1',name:'shop.orders',source:'migrations/001.sql',columns:[
  {name:'id',type:'Integer'},{name:'note',type:'Boolean',nullable:true},{name:'removed',type:'Text'}
 ]}
 const result=inspect(t,files,{entities:[entity],endpoints:[{id:'LIST',executionPath:[query('DB-1','read','queries/list.sql:1')]}]})
 assert.deepEqual(result.links,[{operationId:'LIST',entityId:'DB-1',path:'queries/list.sql',line:1,
  columns:['id','note','outdated'],action:'read',confidence:'observed'}])
 const type=result.findings.find(x=>x.code==='storage-column-type')
 assert.equal(type.level,'conflict')
 assert.equal(type.path,'migrations/002.sql')
 assert.equal(type.line,2)
 assert.equal(type.observed,'text')
 assert.ok(result.findings.some(x=>x.code==='storage-nullability'&&x.level==='conflict'))
 assert.ok(result.findings.some(x=>x.code==='storage-column-missing'&&x.level==='review'&&x.field==='removed'))
 assert.ok(result.findings.some(x=>x.code==='storage-query-column'&&x.field==='outdated'))
})
test('write columns, simple filters and source-specific action mismatches remain separate from unqualified joins',t=>{
 const {database,findings,links}=inspect(t,{
  'storage.sql':[
   'CREATE TABLE people (id INT, name TEXT);',
   "INSERT INTO people (id,name) VALUES (1,'DO_NOT_ECHO');",
   "UPDATE people SET name='DO_NOT_ECHO' WHERE id=1;",
   'DELETE FROM people WHERE id=1;',
   'SELECT p.name, r.title FROM people p JOIN roles r ON p.id=r.id;'
  ].join('\n')
 },{entities:[{id:'DB',name:'people',source:'storage.sql'}],endpoints:[
  {id:'API',executionPath:[query('DB','update','storage.sql:4')]}
 ]})
 assert.deepEqual(database.statements.map(x=>x.columns),[['id','name'],['name','id'],['id'],undefined,undefined])
 assert.ok(findings.some(x=>x.code==='storage-action'&&x.level==='conflict'&&x.expected==='update'&&x.observed==='delete'))
 assert.ok(links.some(x=>x.confidence==='recorded'&&x.action==='update'))
 assert.equal(links.find(x=>x.line===2).operationId,undefined)
})
test('Prisma scalar fields are bound to the actual query step without promoting relation objects or values',t=>{
 const path='api/handler.ts',entry=path+'#GET'
 const {functions}=scriptFacts(path,[
  'export async function GET(){',
  ' return prisma.user.findMany({where: {id: 5}, select: {name: true, legacy: true, disabled: false, posts:{select:{body:true}}}})',
  '}'
 ].join('\n'),{resolve:()=>({status:'unsupported'})})
 const {operations}=backendPaths({callGraph:{entries:[{id:'API',entry}],functions:[{...functions.get('GET'),path,symbol:'GET'}]}})
 const {links,findings}=inspect(t,{'schema.prisma':'model User {\n id Int @id\n name String\n}'},
  {entities:[{id:'USER',name:'User',source:'schema.prisma'}],endpoints:[{id:'API',executionPath:[query('USER','read',path)]}]},operations)
 assert.deepEqual(links,[{operationId:'API',entityId:'USER',action:'read',columns:['id','name','legacy'],path,line:2,confidence:'observed'}])
 assert.deepEqual(findings.map(x=>x.field),['legacy'])
})
test('SQL and ORM collisions stay out of auto-import and require direct pairing before reporting a conflict',t=>{
 const files={'migration.sql':'CREATE TABLE "User" (id INT PRIMARY KEY, points INT);',
  'schema.prisma':'model User {\n id Int @id\n points String\n}'}
 const entity={id:'DB',name:'User',source:'schema.prisma',migration:'migration.sql'}
 const {database,findings}=inspect(t,files,{entities:[entity]})
 assert.deepEqual(database.entities,[])
 assert.equal(database.declarations.length,2)
 assert.ok(findings.some(x=>x.code==='storage-orm-type'&&x.level==='conflict'&&x.field==='points'))
 assert.ok(inspect(t,files,{}).findings.some(x=>x.code==='storage-orm-type'&&x.level==='review'))
 const mapped={...files,'schema.prisma':'model User {\n points String @map("DO_NOT_ECHO")\n}'}
 assert.deepEqual(inspect(t,mapped,{entities:[entity]}).findings,[])
})
test('same names in different products do not inflate coverage or create a cross-product link',t=>{
 const files={'a/model.sql':'CREATE TABLE orders (id INT); SELECT id FROM orders;',
  'b/model.sql':'CREATE TABLE orders (id TEXT); SELECT id FROM orders;'}
 const entity={id:'DB',name:'orders',columns:[{name:'id',type:'Int'}]}
 const owner=path=>path.split('/')[0]
 const unknown=inspect(t,files,{entities:[entity]},[],owner)
 assert.ok(unknown.limits.some(x=>x.includes('Multiple products')))
 assert.ok(unknown.links.every(x=>!x.entityId))
 const scoped=inspect(t,files,{entities:[{...entity,source:'a/model.sql'}]},[],owner)
 assert.equal(scoped.links.find(x=>x.path==='a/model.sql').entityId,'DB')
 assert.equal(scoped.links.find(x=>x.path==='b/model.sql').entityId,undefined)
 assert.deepEqual(scoped.findings,[])
})
