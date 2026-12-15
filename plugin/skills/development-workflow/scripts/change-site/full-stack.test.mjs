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
