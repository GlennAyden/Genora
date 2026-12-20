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

test('SQL read sites and foreign keys reach the canvas without inventing execution',t=>{
 const {run}=fixture(t,{
  'schema.sql':'CREATE TABLE authors(id INT PRIMARY KEY); CREATE TABLE books(id INT, author_id INT REFERENCES authors(id));',
  'query.sql':'SELECT books.id FROM books JOIN authors ON books.author_id=authors.id; SELECT id FROM books;'
 })
 const database=run()
 const flow=sourceFlow({scan:{database}})
 const byId=new Map(flow.nodes.map(n=>[n.id,n]))
 const edges=kind=>flow.edges.filter(e=>e.kind===kind).map(e=>[byId.get(e.from).label,byId.get(e.to).label,e.label])
 assert.deepEqual(edges('reference'),[['books','authors','author_id → authors.id']])
 assert.deepEqual(edges('storage').map(e=>e.slice(1)),[['books','read'],['authors','read'],['books','read']])
 assert.deepEqual(flow.paths,[])
})
test('an absent schema stays unresolved, without a cross-product name guess',t=>{
 const owner=p=>p.split('/')[0]
 const {run}=fixture(t,{'one/old.sql':'CREATE TABLE books(id INT)','two/query.sql':'SELECT id FROM books;'})
 const flow=sourceFlow({scan:{database:run(undefined,owner)},owner})
 assert.ok(flow.edges.some(e=>e.kind==='storage'&&e.confidence==='unmapped'))
 assert.ok(!flow.edges.some(e=>e.kind==='storage'&&flow.nodes.find(n=>n.id===e.to).kind==='table'))
})

test('physical reads and keys never bind implicitly to remapped logical models',t=>{
 const {run}=fixture(t,{
  'schema.prisma':'model Item {\n id Int @id\n @@map("inventory")\n}',
  'queries.sql':'CREATE TABLE purchase(item_id INT REFERENCES Item(id)); SELECT id FROM Item;'
 })
 const flow=sourceFlow({scan:{database:run()}})
 assert.ok(flow.nodes.some(n=>n.kind==='table'&&n.label==='Item'))
 assert.ok(flow.edges.some(e=>e.kind==='storage'&&e.confidence==='unmapped'))
 assert.ok(!flow.edges.some(e=>e.kind==='reference'))
})
test('DROP of multiple qualified tables prevents stale physical links for every target',t=>{
 const {run}=fixture(t,{'items.sql':'CREATE TABLE a(id INT); CREATE TABLE x.b(id INT); DROP TABLE IF EXISTS a, x.b CASCADE; SELECT id FROM x.b;'})
 const database=run()
 assert.deepEqual(database.entities,[])
 assert.ok(sourceFlow({scan:{database}}).edges.some(e=>e.kind==='storage'&&e.confidence==='unmapped'))
})

test('explicit ORM mapping requires the same schema, product and physical declarations',t=>{
 const {run}=fixture(t,{
  'schema.prisma':`model Loan {
    id Int @id
    title String @map("book_title") @default("NEVER_SHOWN")
    extra String @map("not_declared")
    @@map("loans")
    @@schema("office")
  }`,
  'tables.sql':'CREATE TABLE office.loans(id int,book_title text);CREATE TABLE shop.loans(id int,book_title int);'
 })
 const db=run()
 const [loan,office,shop]=['Loan','office.loans','shop.loans'].map(name=>db.entities.find(e=>e.name===name))
 assert.equal(loan.physical.name,office.name)
 assert.equal(loan.physical.schemaRevision,office.schemaRevision)
 assert.notEqual(shop.schemaRevision,office.schemaRevision)
 assert.equal(loan.columns[1].physical,'book_title')
 assert.equal(loan.columns[1].name,'title')
 assert.doesNotMatch(JSON.stringify(db),/NEVER_SHOWN|not_declared/)
 const split=run(undefined,p=>p.endsWith('.sql')?'other':'main')
 assert.equal(split.entities.find(e=>e.name==='Loan').physical,undefined)
 assert.deepEqual(run(),db)
})

test('drop history keeps alias revisions distinct without disclosing unconfirmed physical identifiers',t=>{
 const load=alias=>fixture(t,{'old.sql':'DROP TABLE Item;','schema.prisma':'model Item {\n id Int @id\n @@map("'+alias+'")\n}'}).run().declarations[0]
 const a=load('former_mapping'),b=load('new_mapping')
 assert.ok(a.dropHistory&&!a.physical)
 assert.notEqual(a.schemaRevision,b.schemaRevision)
 assert.doesNotMatch(JSON.stringify([a,b]),/_mapping/)
})

test('SQL alias, CTE and derived-table projections preserve column origins and ambiguous gaps',t=>{
 const {run}=fixture(t,{'report.sql':`
 SELECT b.title AS book, a.name FROM books b JOIN authors a ON b.author_id=a.id;
 WITH picked AS (SELECT author_id AS who FROM books) SELECT p.who AS writer FROM picked p;
 SELECT s.caption AS label FROM (SELECT title AS caption FROM books) AS s;
 SELECT id, * FROM books b JOIN authors a ON a.id=b.author_id;`})
 const {statements,limits}=run()
 assert.deepEqual(statements.map(r=>r.entity),['books','authors','books','books','books','authors'])
 const [books,authors,picked,sub,...ambiguous]=statements
 assert.deepEqual(books.reads.map(x=>[x.field,x.role]),[['title','select'],['author_id','filter']])
 assert.deepEqual(authors.reads.map(x=>x.field),['name','id'])
 assert.equal(picked.reads.find(x=>x.as==='writer').field,'author_id')
 assert.equal(sub.reads.find(x=>x.as==='label').field,'title')
 assert.ok(ambiguous.every(s=>s.reads.every(x=>x.role==='filter')))
 assert.match(limits.join(' '),/qualifiers/)
})

test('fold unquoted CTE identifiers and stop at positional aliases',t=>{
 const {run}=fixture(t,{'queries.sql':`
 WITH Picked AS (SELECT author_id AS WHo FROM books) SELECT p.who AS writer FROM picked P;
 SELECT s.caption AS label FROM (SELECT title AS caption, author_id AS who FROM books) AS s(who, caption);
 WITH "Selected" AS (SELECT title FROM books) SELECT title FROM selected;`})
 const {statements,limits}=run()
 assert.equal(statements[0].reads.find(x=>x.as==='writer').field,'author_id')
 assert.ok(!statements.some(s=>s.entity==='picked'||s.reads?.some(r=>r.as==='label')))
 assert.ok(statements.some(s=>s.entity==='selected'))
 assert.ok(limits.length)
})

test('SQL mutation roles and transaction boundaries never imply persistence',t=>{
 const db=fixture(t,{'a.sql':"BEGIN; INSERT INTO items(id,title) VALUES(1,'PRIVATE'); UPDATE items SET title='X' WHERE id=1 AND tenant=2; DELETE FROM items WHERE id=2; ROLLBACK;"}).run()
 const [create,update,remove]=db.statements
 assert.deepEqual(create.writes,['id','title'])
 assert.deepEqual(update.writes,['title'])
 assert.deepEqual(update.reads.map(x=>x.field),['id','tenant'])
 assert.equal(remove.rowRemoval,true)
 assert.deepEqual(remove.writes,[])
 assert.deepEqual(remove.reads.map(x=>x.field),['id'])
 assert.ok(db.statements.every(s=>s.transaction==='rollback declared'))
 const flow=sourceFlow({scan:{database:db}})
 assert.ok(flow.nodes.some(n=>n.transaction==='rollback declared'&&n.writes?.includes('title')))
 assert.doesNotMatch(JSON.stringify(db),/PRIVATE/)
})

test('a complex delete retains row removal without inventing filters',t=>{
 const db=fixture(t,{'x.sql':'DELETE FROM loans USING books WHERE loans.book_id=books.id;'}).run()
 assert.equal(db.statements[0].rowRemoval,true)
 assert.deepEqual(db.statements[0].reads,[])
 assert.ok(db.limits.length)
})
