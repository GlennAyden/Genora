import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fence} from './project.mjs'
import {loadProject,projectCommand} from './project-workflow.mjs'
import {persist} from './content-index.mjs'
import {documentId} from './document-sources.mjs'

function setup(t){
 const root=mkdtempSync(join(tmpdir(),'genora-column-')),room=join(root,'.room')
 mkdirSync(room)
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const doc=(file,data)=>writeFileSync(join(room,file+'.md'),fence('data',data))
 doc('INDEX',{id:'P',schemaVersion:1,capabilities:['api','database']})
 doc('product',{features:[{id:'F',name:'Orders',docId:documentId('product.md','')}],
  requirements:[{id:'REQ',text:'No duplicates',featureId:'F'}],
  criteria:[{id:'AC',text:'Idempotent creation',requirementId:'REQ'}]})
 doc('engineering',{entities:[{id:'DB',name:'orders',source:'schema.sql',columns:[{name:'id',type:'integer'},{name:'total',type:'integer'}]}],
  endpoints:[{id:'OP',name:'Add',featureIds:['F'],method:'POST',kind:'api',path:'/orders',
   executionPath:[{kind:'query',entityId:'DB',action:'create',label:'Insert order'}]}]})
 doc('validation',{cases:[{id:'TC',name:'No duplicate orders',kind:'integration',criterionIds:['AC'],expected:'One row',targetId:'OP'}],
  findings:[{id:'BUG',name:'Two rows',severity:'High',priority:'P1',targetId:'OP',regressionCaseId:'TC'}]})
 const sql=join(root,'schema.sql')
 writeFileSync(sql,'CREATE TABLE orders (id int, total int);')
 const baseline=loadProject(room)
 persist(room,baseline.inv,'P')
 const run=(...args)=>spawnSync(process.execPath,['content.mjs','impact',room,...args],{
  cwd:import.meta.dirname,windowsHide:true,encoding:'utf8',timeout:30000})
 return {root,room,sql,run}
}

test('column impact is read-only, traces query-only operation references and preserves incomplete consumers',t=>{
 const {room,root,run}=setup(t)
 const file=join(room,'.genora/revisions.json'),before=readFileSync(file)
 for(const flags of [[],['--code',root]]){
  const result=run('DB','--column','total',...flags)
  assert.equal(result.status,0,result.stderr)
  const report=JSON.parse(result.stdout)
  assert.deepEqual(report.column,{entityId:'DB',name:'total',recorded:true,scope:'entity'})
  assert.deepEqual(report.items.map(x=>x.caseId),['TC'])
  assert.deepEqual(report.regression.cases.map(x=>x.caseId),['TC'])
  assert.notEqual(report.regression.status,'ready')
  assert.ok(report.chains.find(x=>x.id==='OP').steps.some(step=>step.field==='executionPath.entityId'))
  assert.ok(report.regression.risks.some(x=>x.findingId==='BUG'))
  assert.ok(report.regression.documents.some(x=>x.path==='engineering.md'))
  assert.ok(report.limits.some(reason=>reason.includes('Column-level')))
 }
 assert.deepEqual(readFileSync(file),before)
})
test('an unknown or invalid column cannot silently produce a clean empty scope',t=>{
 const {run}=setup(t)
 const raw=run('DB','--column','old_total')
 assert.equal(raw.status,0,raw.stderr)
 const report=JSON.parse(raw.stdout)
 assert.equal(report.column.recorded,false)
 assert.ok(report.limits.some(x=>x.includes('not present')))
 assert.deepEqual(report.items.map(x=>x.caseId),['TC'])
 for(const args of [['F','--column','name'],['DB','--column','../bad'],['DB','--column','id','--file','schema.sql']])
  assert.notEqual(run(...args).status,0)
})
test('an edited database file carries the regression through project check',t=>{
 const {root,sql}=setup(t)
 writeFileSync(sql,'CREATE TABLE orders (id int, total text);')
 const {impact}=projectCommand(['check',root,'--file','schema.sql'])
 assert.deepEqual(impact.regression.cases.map(x=>x.caseId),['TC'])
 assert.ok(impact.regression.risks.some(x=>x.findingId==='BUG'))
 assert.ok(impact.featureIds.includes('F'))
})

test('optional scan limits remain distinct from the recorded impact in a structured room',t=>{
 const {root,run}=setup(t)
 const {revision,codeImpact,...recorded}=JSON.parse(run('DB','--code',root).stdout)
 assert.ok(revision)
 assert.ok(Array.isArray(codeImpact.lineage.limits))
 assert.deepEqual(recorded,JSON.parse(run('DB').stdout))
})
