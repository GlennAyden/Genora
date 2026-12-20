import test from 'node:test'
import assert from 'node:assert/strict'
import {validate} from './validate.mjs'
import {stackTrace} from './full-stack.mjs'
import {engineeringModel} from './engineering-model.mjs'
import {scanProject} from './scan-project.mjs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'

const model=()=>({schemaVersion:1,id:'P',capabilities:['web','api','database'],features:[{id:'F',name:'Orders'}],
 screens:[{id:'UI',name:'Order',actions:[{id:'SEND',label:'Save',to:'UI'}]}],
 services:[{id:'SVC',name:'Orders'}],entities:[
 {id:'BOOKS',name:'Books',columns:[{name:'id',type:'int'}]},
 {id:'ITEMS',name:'Lines',columns:[{name:'book',type:'int',references:'BOOKS.id'}]}],
 endpoints:[
 {id:'POST',name:'Save',featureIds:['F'],kind:'api',method:'POST',path:'/orders',actionIds:['SEND'],executionPath:[
  {kind:'middleware',label:'Check membership'},{kind:'service',serviceId:'SVC',label:'Order'},
  {kind:'transaction',action:'begin',label:'Begin'},{kind:'query',entityId:'ITEMS',action:'create',label:'Add item'},
  {kind:'transaction',action:'commit',label:'Commit'},{kind:'event',action:'publish',operationId:'MAIL',label:'Notify'}]},
 {id:'MAIL',name:'Mail',kind:'job',trigger:'orders.ready',executionPath:[{kind:'event',action:'consume',operationId:'POST',label:'Process'}]},
 {id:'OTHER',name:'Other',kind:'job',trigger:'daily',serviceId:'SVC'}],
 requirements:[{id:'REQ',featureId:'F',text:'Create orders'}],
 criteria:[{id:'AC',requirementId:'REQ',text:'An order is saved'}],
 cases:[{id:'CASE',name:'Create',targetId:'POST',criterionIds:['AC'],expected:'Saved'}]})
function trace(m,id){
 const {links,nodes}=validate(m)
 return stackTrace(m,{links,entries:[...nodes].map(([id,{type,item}])=>({id,type,name:item.name}))},id)
}
test('a full stack trace is reversible and bounded by operation ownership',()=>{
 const m=model()
 for(const id of ['F','UI','ITEMS','POST','MAIL']){
  const r=trace(m,id)
  assert.deepEqual(r.operations.map(x=>x.id).sort(),['MAIL','POST'])
  for(const key of ['CASE','UI','POST','SVC','ITEMS','BOOKS'])assert.ok(r.nodes.some(n=>n.id===key),id+' -> '+key)
  assert.equal(r.nodes.some(n=>n.id==='OTHER'),false)
 }
 const view=engineeringModel(m)
 assert.ok(view.related('POST').entities.some(e=>e.id==='ITEMS'))
 assert.ok(view.related('ITEMS').endpoints.some(e=>e.id==='POST'))
 assert.ok(view.related('BOOKS').entities.some(e=>e.id==='ITEMS'))
 assert.throws(()=>trace(m,'UNKNOWN'),/Unknown/)
})
test('dangling steps, inconsistent operations and incomplete transactions are diagnosed',()=>{
 const m=model(),op=m.endpoints[0]
 op.executionPath[3].entityId='OTHER'
 assert.throws(()=>validate(m),/entityId/)
 op.executionPath[3].entityId='ITEMS'
 op.executionPath[3].action='commit'
 assert.throws(()=>validate(m),/incompatible/)
 op.executionPath=op.executionPath.slice(0,3)
 assert.ok(validate(m).warnings.some(s=>s.includes('transaction outcome')))
 op.executionPath.push({kind:'transaction',action:'rollback',label:'Cancel'})
 assert.ok(!validate(m).warnings.some(s=>s.includes('transaction outcome')))
})
test('scoped discovery does not execute SQL or infer runtime success',t=>{
 const root=mkdtempSync(join(tmpdir(),'stack-profile-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const p of ['site','other']){
  mkdirSync(join(root,'apps',p),{recursive:true})
  writeFileSync(join(root,'apps',p,'schema.sql'),"CREATE TABLE "+p+" (id INT PRIMARY KEY); INSERT INTO "+p+" VALUES ('NO_PAYLOAD');")
 }
 const scan=scanProject(root,{products:['apps/site']})
 assert.deepEqual(scan.database.entities.map(e=>e.name),['site'])
 assert.ok(!JSON.stringify(scan.database).includes('NO_PAYLOAD'))
 assert.equal(scan.backend.operations.length,0)
})

test('a recorded local path preserves distinct symbols in one file without discovery or synthetic HTTP',()=>{
 const m=model()
 m.bindings=[{id:'BTN',screenId:'UI',actionId:'SEND',source:'src/app.ts#onSave',handler:'onSave'}]
 const op=m.endpoints[0]
 delete op.method;delete op.path
 Object.assign(op,{kind:'local',handler:'commitOrder',source:'src/app.ts#commitOrder'})
 const out=trace(m,'SEND')
 assert.equal(out.nodes.find(n=>n.id==='BTN').source,'src/app.ts#onSave')
 assert.equal(out.nodes.find(n=>n.id==='POST').handler,'commitOrder')
 assert.equal(out.operations.find(o=>o.id==='POST').path,undefined)
 assert.ok(out.operations.some(o=>o.steps.some(s=>s.entityId==='ITEMS')))
 assert.ok(!out.operations.some(o=>o.id==='OTHER'))
 assert.match(out.scope,/No runtime/)
})

test('36-12 a scheduled job sharing a service does not imply a screen or an HTTP call',()=>{
 const m=model()
 const task=m.endpoints.find(x=>x.id==='OTHER')
 task.executionPath=[{kind:'query',entityId:'BOOKS',action:'read',label:'Inspect inventory'}]
 const r=trace(m,'OTHER')
 assert.deepEqual(r.operations.map(o=>o.id),['OTHER'])
 assert.ok(r.nodes.some(n=>n.id==='BOOKS'))
 assert.ok(!r.nodes.some(n=>['UI','SEND','POST'].includes(n.id)))
 assert.equal(r.operations[0].path,undefined)
 assert.match(r.scope,/No runtime/)
})
