import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {discoverDatabase} from './db-discovery.mjs'
import {sourceFlow} from './source-flow.mjs'
import {storageContracts} from './contract-storage.mjs'

function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-db-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [name,body] of Object.entries(files)){
  mkdirSync(dirname(join(root,name)),{recursive:true})
  writeFileSync(join(root,name),body)
 }
 return {root,run:(paths=Object.keys(files),owner)=>discoverDatabase(root,paths,owner)}
}

test('SQL discovery follows qualified names and ordered ALTER additions including composite foreign keys',t=>{
 const {root,run}=fixture(t,{
  'migrations/001.sql':`CREATE TABLE IF NOT EXISTS shop."orders" (
   id BIGINT, site_id INT, total DECIMAL(8,2) NOT NULL, PRIMARY KEY (id,site_id)
  );
  CREATE TABLE detail (id INT PRIMARY KEY, order_id BIGINT, shop_id INT);`,
  'migrations/002.sql':`ALTER TABLE detail ADD COLUMN note TEXT DEFAULT 'do not emit',
   ADD CONSTRAINT detail_parent FOREIGN KEY(order_id,shop_id) REFERENCES shop.orders(id,site_id);`
 })
 const {entities,limits}=run(['migrations/002.sql','migrations/001.sql'])
 assert.deepEqual(limits,[])
 const [orders,detail]=entities
 assert.equal(orders.name,'shop.orders')
 assert.deepEqual(orders.primaryKey,['id','site_id'])
 assert.equal(orders.columns[2].nullable,false)
 assert.equal(detail.columns.length,4)
 assert.deepEqual(detail.primaryKey,['id'])
 assert.equal(detail.columns[1].references,'shop.orders.id')
 assert.equal(detail.columns[2].references,'shop.orders.site_id')
 assert.equal(detail.confidence,'medium')
 assert.doesNotMatch(JSON.stringify(entities),/do not emit/)
 assert.match(readFileSync(join(root,'migrations/002.sql'),'utf8'),/do not emit/)
})
test('SQL operations are static locations only, ignoring comments, row values, procedures, and dynamic SQL',t=>{
 const {run}=fixture(t,{'queries.sql':`-- SELECT * FROM ghost;
 SELECT a.id FROM accounts a JOIN metadata m ON m.id=a.id;
 /* nested /* SELECT * FROM ghost; */ */
 INSERT INTO accounts (name) VALUES ('DELETE FROM ghost; SECRET_ROW');
 UPDATE accounts SET name='x';
 DELETE FROM metadata WHERE id=1;
 DO $$ BEGIN SELECT * FROM ghost; END; $$;
 EXECUTE 'SELECT FROM ghost';
 COPY accounts FROM STDIN;
 DELETE FROM ghost;`})
 const {statements,limits}=run()
 assert.deepEqual(statements.map(q=>[q.entity,q.action,q.line]),[
  ['accounts','read',2],['metadata','read',2],['accounts','create',4],['accounts','update',5],['metadata','delete',6]
 ])
 assert.ok(limits.length)
 assert.doesNotMatch(JSON.stringify(run()),/SECRET_ROW|ghost/)
})
test('Prisma relations preserve logical names, optionals, compound identity and relation fields',t=>{
 const {run}=fixture(t,{'schema.prisma':`model Ledger {
  id Int @id
  items Entry[]
 }
 model Entry {
  tenant Int
  parentId Int
  note String? @default("PRIVATE_SAMPLE")
  ledger Ledger @relation(fields: [parentId], references: [id])
  @@id([tenant,parentId])
  @@map("PRIVATE_TABLE")
 }`})
 const {entities:[ledger,entry],limits}=run()
 assert.equal(ledger.columns.length,1)
 assert.deepEqual(ledger.primaryKey,['id'])
 assert.equal(entry.columns[1].references,'Ledger.id')
 assert.equal(entry.columns[2].nullable,true)
 assert.deepEqual(entry.primaryKey,['tenant','parentId'])
 assert.match(limits.join(' '),/physical/)
 assert.doesNotMatch(JSON.stringify(run()),/PRIVATE_/)
})
test('no cross-product merging, guesses on conflicting declarations, or protected source reads',t=>{
 const body='CREATE TABLE accounts (id int primary key)'
 const {run}=fixture(t,{'a/1.sql':body,'b/2.sql':body,'secrets.sql':body,'dist/private.sql':body,'tests/file.sql':body})
 assert.deepEqual(run().entities,[])
 assert.match(run().limits.join(' '),/inconsistent/)
 const groups=run(undefined,path=>path.split('/')[0])
 assert.deepEqual(groups.entities.map(x=>x.product),['a','b'])
 assert.deepEqual(run(['../outside.sql','.env.sql','secrets.sql','dist/private.sql']).entities,[])
})
test('unsupported and oversized inputs are marked for review without returning invented fields',t=>{
 const {run}=fixture(t,{
  'huge.sql':' '.repeat(512*1024+1),
  'partial.sql':"CREATE TABLE partial(id int, name varchar(20);",
  'remove.sql':"CREATE TABLE removed(id int); DROP TABLE removed;",
  'unknown.sql':"ALTER TABLE external ADD COLUMN count INT;"
 })
 assert.equal(run().entities.length,0)
 assert.ok(run().limits.length>=2)
})

test('SQL drop history preserves a separate current ORM model without restoring a physical table',t=>{
 const {run}=fixture(t,{
  'before.sql':'CREATE TABLE Item (id int); CREATE TABLE Old (id int);',
  'remove.sql':'DROP TABLE Item; DROP TABLE Old;',
  'again.sql':'CREATE TABLE Item (id int);',
  'schema.prisma':'model Item {\n  id Int @id\n}'
 })
 const database=run()
 assert.deepEqual(database.entities,[])
 assert.equal(database.declarations.length,1)
 const [model]=database.declarations
 assert.equal(model.name,'Item')
 assert.equal(model.dropHistory,true)
 assert.equal(model.confidence,'candidate')
 const scan={database,syntax:{symbols:[{id:'A',name:'load',path:'load.ts',kind:'function'}]}}
 const facts={queries:[{from:'A',entity:'item',operation:'findMany',line:3,column:1,confidence:'observed'}]}
 const flow=sourceFlow({scan,facts})
 const target=flow.nodes.find(n=>n.kind==='table')
 assert.match(target.detail,/DROP TABLE/)
 assert.equal(target.recordId,undefined)
 assert.equal(target.confidence,'candidate')
 assert.ok(flow.edges.some(e=>e.to===target.id&&e.kind==='storage'&&e.confidence==='candidate'))
 scan.backend={operations:[{id:'LIST',steps:[{kind:'query',source:'load.ts:3',action:'read',entity:'item'}]}]}
 const links=storageContracts({scan,emit:()=>{},limit:()=>{}})
 assert.ok(!links.some(row=>row.confidence==='observed'))
})
