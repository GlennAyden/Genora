import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync,mkdirSync,readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {loanExample} from './loan-fixture.mjs'
import {scanProject} from './scan-project.mjs'
import {codeCommand} from './code-command.mjs'

test('renaming a loan field keeps previous UI, API and test references without applying migrations',t=>{
 const root=mkdtempSync(join(tmpdir(),'column-impact-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const schema='prisma/schema.prisma'
 const suite='tests/loans.test.ts'
 const write=(path,data)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),data)}
 for(const [k,v] of Object.entries(loanExample))write(k,v)
 write(suite,"import {createLoan} from '../lib/loans'; test('loan',()=>createLoan(2))")
 const previous=scanProject(root)
 const answer=codeCommand(root,'Loan.bookId',{impact:true,'no-index':true})
 assert.equal(answer.selected.kind,'column')
 assert.ok(answer.impact.reached.some(n=>n.relation==='writes-column'))
 const rename=loanExample[schema].replace('bookId Int','volumeId Int').replace('[bookId]','[volumeId]')
 write(schema,rename)
 const diff=scanProject(root,{previous:JSON.parse(JSON.stringify(previous))}).comparison.schema
 const removed=diff.changes.find(x=>x.field==='bookId')
 assert.equal(removed.possibleRename,diff.changes.find(x=>x.field==='volumeId').id)
 assert.equal(removed.id,answer.selected.id)
 assert.ok(removed.before.consumers.some(c=>c.kind==='api'))
 assert.ok(removed.before.consumers.some(c=>c.kind==='screen'))
 assert.ok(removed.before.tests.some(entry=>entry.path===suite&&entry.candidate&&entry.reason))
 assert.equal(readFileSync(join(root,schema),'utf8'),rename)
 write(schema,loanExample[schema].replace('bookId Int','bookId String'))
 const type=scanProject(root,{previous}).comparison.schema.changes
 assert.equal(type[0].action,'type')
 assert.equal(type[0].nextType,'String')
 for(const side of ['before','after']){
  assert.ok(type[0][side].consumers.some(c=>c.kind==='api'))
  assert.ok(type[0][side].tests.some(entry=>entry.path===suite&&entry.candidate&&entry.reason))
 }
 const model={id:'P',features:[{id:'F',name:'Lending'}],screens:[{id:'SCR-1',route:'/books',source:'app/books/page.tsx',featureIds:['F']}],
  endpoints:[{id:'API-1',kind:'api',method:'POST',path:'/api/loans',source:'app/api/loans/route.ts',featureIds:['F']}]}
 const pinned=scanProject(root,{model})
 write(schema,loanExample[schema].replace('bookId Int','bookId Int?'))
 assert.equal(scanProject(root,{model,previous:pinned}).comparison.schema.changes[0].action,'type')
 const nullable=scanProject(root,{previous})
 assert.equal(nullable.comparison.schema.changes[0].action,'nullability')
 write(schema,loanExample[schema].replace('bookId Int','').replace(/  book Book [^\n]+/,''))
 const removal=scanProject(root,{model,previous:pinned}).comparison.schema.changes.find(c=>c.field==='bookId')
 assert.equal(removal.action,'removed')
 assert.equal(removal.possibleRename,undefined)
 assert.ok(removal.before.features.includes('F'))
 assert.equal(removal.after,undefined)
})

test('physical table movement is visible even if the field name stays unchanged',t=>{
 const root=mkdtempSync(join(tmpdir(),'table-alias-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 writeFileSync(join(root,'db.sql'),'CREATE TABLE north.items(id int); CREATE TABLE south.items(id int);')
 const set=namespace=>writeFileSync(join(root,'schema.prisma'),'model Item {\n id Int @id\n @@map("items")\n @@schema("'+namespace+'")\n}')
 set('north')
 const previous=scanProject(root)
 set('south')
 const row=scanProject(root,{previous}).comparison.schema.changes[0]
 assert.equal(row.action,'mapping')
 assert.deepEqual(row.priorMapping,['north.items','id'])
 assert.deepEqual(row.nextMapping,['south.items','id'])
})

test('unsupported DDL cannot turn missing evidence into confirmed column removal',t=>{
 const root=mkdtempSync(join(tmpdir(),'table-partial-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const sql='CREATE TABLE loans(id int, title text);'
 writeFileSync(join(root,'ddl.sql'),sql)
 const previous=scanProject(root)
 for(const alter of ['RENAME COLUMN title TO name','DROP COLUMN title']){
  writeFileSync(join(root,'ddl.sql'),sql+' ALTER TABLE loans '+alter+';')
  const {schema}=scanProject(root,{previous}).comparison
  assert.ok(schema.limits.after.length)
  assert.equal(schema.changes.find(c=>c.field==='id').action,'missing from partial scan')
  assert.ok(!schema.changes.some(c=>c.action==='removed'))
 }
})

import {simulate} from './simulation.mjs'
import {attachCode} from './code-view.mjs'
import {codeIndex} from './code-index.mjs'
test('simulation compares object column declarations and returns the same unmigrated consumers as code impact',t=>{
 const root=mkdtempSync(join(tmpdir(),'simulation-field-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [file,body] of Object.entries(loanExample)){
  mkdirSync(dirname(join(root,file)),{recursive:true})
  writeFileSync(join(root,file),body)
 }
 const scan=scanProject(root)
 const m={entities:[{id:'DB',name:'Loan',source:'prisma/schema.prisma',columns:[{name:'id',type:'Int'},{name:'bookId',type:'Int'}]}],
  content:{registry:{entries:[{id:'DB',type:'entities'}],links:[]},flow:attachCode(scan.flow,codeIndex(scan))}}
 const before=JSON.stringify(m)
 const change=columns=>simulate(m,{action:'change',id:'DB',field:'columns',value:JSON.stringify(columns)})
 const result=change([{name:'id',type:'Int'}])
 const all=codeCommand(root,'Loan.bookId',{impact:true})
 assert.deepEqual(result.change.removed,['bookId'])
 assert.deepEqual(result.columns[0].consumers.map(c=>c.id),all.impact.reached.slice(1).map(x=>x.id))
 assert.ok(result.columns[0].consumers.some(c=>c.relation==='writes-column'))
 assert.equal(change([{name:'id',type:'Int'},{name:'bookId',type:'String'}]).columns[0].change,'change')
 assert.equal(change(['id','id']).change.mode,'invalid')
 assert.equal(JSON.stringify(m),before)
 for(const [file,body] of Object.entries(loanExample))assert.equal(readFileSync(join(root,file),'utf8'),body)
})

import {readCode} from './code-view.mjs'
import {codePaths} from './code-paths.mjs'
import {consumerWalk} from './code-consumers.mjs'
test('UI to API to field and back to caller tests agrees across CLI, compact packet and exported Studio projection',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-column-path-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const files={...loanExample,'tests/lending.test.ts':"import {createLoan} from '../lib/loans';test('borrow',()=>createLoan(1))"}
 for(const [file,body] of Object.entries(files)){
  mkdirSync(dirname(join(root,file)),{recursive:true})
  writeFileSync(join(root,file),body)
 }
 const scan=scanProject(root,{products:['all']})
 const full=codeIndex(scan,undefined,{},root)
 const view=readCode(JSON.parse(JSON.stringify(attachCode(scan.flow,full))))
 const start='button · onClick',field='Loan.bookId',options={mode:'related',to:field}
 const forward=codeCommand(root,start,options)
 const review=codeCommand(root,field,{mode:'related',direction:'reverse',to:start,impact:true})
 const compact=codeCommand(root,start,{...options,budget:3000,'for-ai':true})
 const ids=path=>path.nodes.map(n=>n.id)
 const path=forward.trace.paths[0]
 assert.ok(path.nodes.some(n=>n.kind==='api'))
 assert.ok(path.steps.some(step=>step.kind==='writes-column'))
 assert.deepEqual(ids(path),ids(review.trace.paths[0]).reverse())
 assert.deepEqual(compact.records.find(r=>r.via&&r.steps).via,path.steps.map(s=>s.label||s.kind))
 const studio=codePaths(view,forward.selected.id,review.selected.id,options)
 assert.deepEqual(ids(studio.paths[0]),ids(path))
 assert.deepEqual(consumerWalk(view,review.selected).queue.map(r=>r.id),review.impact.reached.map(r=>r.id))
 assert.ok(review.impact.suites.some(s=>s.path==='tests/lending.test.ts'))
 assert.equal(view.revision,compact.revision)
 const legacy=readCode({nodes:[],edges:[],code:{revision:'old',rows:[],links:[],limits:[]}})
 assert.equal(codePaths(legacy,forward.selected.id,review.selected.id).status,'missing endpoint')
 for(const [file,body] of Object.entries(files))assert.equal(readFileSync(join(root,file),'utf8'),body)
})
