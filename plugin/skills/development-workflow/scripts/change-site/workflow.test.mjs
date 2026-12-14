import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'

function fixture(t){
 const home=mkdtempSync(join(tmpdir(),'genora-workflow-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const root=join(home,'.room')
 mkdirSync(root)
 const write=(name,body)=>writeFileSync(join(root,name),body)
 function context(command,...args){
  const p=spawnSync(process.execPath,['context.mjs',command,root,...args],{cwd:import.meta.dirname,encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}})
  assert.equal(p.status,0,p.stderr)
  return p.stdout.trim()
 }
 return {write,context,home,root}
}
test('handoff keeps constraints, criteria and vetoes in both languages',t=>{
 const {write,context}=fixture(t)
 write('plan.md','# Plan\n## Test results\nLocal checks passed.\n## Release decision\nDO NOT RELEASE until approval.\n## 7. Urutan implementasi yang diusulkan\n| T01 | Akses terbatas |\n## Other\nOmitted')
 const text=context('handoff','plan.md')
 for(const phrase of ['checks passed','DO NOT RELEASE','Akses terbatas'])assert.ok(text.includes(phrase))
 assert.doesNotMatch(context('handoff','plan.md','--section','Test results'),/DO NOT RELEASE/)
})
test('delta reveals legacy access and state edits and stays quiet on unchanged data',t=>{
 const {write,context}=fixture(t)
 const save=(access,state)=>write('experience.md','# Example\n~~~genora-canvas\n'+JSON.stringify([{id:'login',views:[{state}],actions:[{access}]}])+'\n~~~')
 const read=()=>context('route','login','--task','Q1','--remember','--delta')
 save('member','Default')
 read()
 assert.match(read(),/Tidak ada perubahan/)
 save('admin','Denied')
 const changed=read()
 assert.match(changed,/admin/)
 assert.match(changed,/Denied/)
 assert.match(read(),/Tidak ada perubahan/)
})

import {releaseSummary} from './overview-readiness.mjs'
import {proofRows} from './evaluation.mjs'

test('independent CLI readers refresh a stale task, keep the decision and never sync implicitly',t=>{
 const {context,write,root}=fixture(t)
 mkdirSync(join(root,'changes','policy'),{recursive:true})
 const save=status=>write('delivery.md','# Delivery\n~~~genora-data\n'+JSON.stringify({tasks:[
  {id:'T01',name:'Access',status,depends:[]},{id:'T02',name:'Review',status:'To do',depends:['T01']}
 ]})+'\n~~~')
 write('INDEX.md','# Example')
 write('changes/policy/02-plan.md','# Plan\n## Criteria\nT01 must be private.')
 write('changes/policy/03-review.md','# Review\n## Release decision\nDo not release until approval.')
 save('To do')
 const read=(...args)=>JSON.parse(context('studio','resume','T01',...args))
 const before=read()
 assert.equal(before.stale,null)
 assert.equal(read('--revision',before.revision).stale,false)
 save('Done')
 const after=read('--revision',before.revision)
 assert.equal(after.stale,true)
 assert.equal(after.task.status,'Done')
 assert.deepEqual(after.pending.map(t=>t.id),['T02'])
 assert.match(after.packages[0].decisions[0].text,/Do not release/)
 assert.match(after.packages[0].criteria[0].text,/private/)
 assert.ok(after.warnings.some(w=>w.includes('No linked test')))
 assert.equal(existsSync(join(root,'.genora')),false)
})
test('a recorded contract pass cannot conceal a device failure or prove a native session',()=>{
 const m={targets:[{id:'ios',platform:'ios'}],runs:[{id:'R',runtime:'contract',revision:'v1',evidenceIds:['E']}],
  content:{testing:{runIssues:{}},environmentResults:[{caseId:'C',runId:'R',result:'passed',platformId:'ios'}]}}
 const proof=proofRows(m,m.content.environmentResults)
 assert.equal(proof[0].runtime,'contract')
 assert.deepEqual(proof[0].evidenceIds,['E'])
 assert.equal(proof[0].revision,'v1')
 assert.equal(releaseSummary(m,{results:[]}).platforms[0].state,'Needs verification')
 m.content.environmentResults.push({caseId:'X',result:'failed',platformId:'ios'})
 assert.equal(releaseSummary(m,{results:[]}).state,'Blocked')
})
test('release controls distinguish missing evidence, a blocker and readiness for review',()=>{
 const decide=m=>releaseSummary(m,{results:[]})
 assert.equal(decide({}).state,'Not assessed')
 const m={content:{features:[{id:'F',readiness:{ready:true,done:true}}],
  testing:{caseInfo:{C:{status:'Lulus'}}},environmentResults:[{caseId:'C',result:'passed'}]}}
 assert.equal(decide(m).state,'Ready for review')
 m.content.findings=[{id:'B',state:'Open',blocking:true}]
 const result=decide(m)
 assert.equal(result.state,'Blocked')
 assert.ok(result.gates.some(g=>g.reason?.includes('B')))
})

test('handoff includes the approved solution and steps and identifies omissions',t=>{
 const {context,write}=fixture(t)
 write('plan.md','# Plan\n## Rancangan solusi\nSafe retry\n## Implementasi\nTASK-001 API-001\n## Validasi\nTC-001\n## Other\nBackground.')
 const output=context('handoff','plan.md')
 for(const word of ['Safe retry','TASK-001','API-001','TC-001','Handoff parsial','Other'])assert.ok(output.includes(word),word)
 assert.doesNotMatch(output,/Background/)
})

test('compact orientation, narrow index and preview preserve default outputs and do not write',t=>{
 const {context,write,home}=fixture(t)
 write('product.md','# Ana\n\nScope.\n## Public\n\nItems')
 write('other.md','# More')
 assert.equal(JSON.parse(context('index','--compact')).files.length,2)
 const rows=context('index','--file','product.md').split('\n').map(x=>JSON.parse(x))
 assert.equal(rows.length,2)
 assert.ok(rows.every(x=>x.source.startsWith('product.md:')&&x.hash))
 const preview=JSON.parse(context('route','scope','--preview'))
 assert.ok(preview.selected>0)
 assert.equal(preview.files[0].name,'product.md')
 assert.equal(existsSync(join(home,'.genora')),false)
})

test('a short edit does not resend a long sibling and deletion is explicit',t=>{
 const {write,context}=fixture(t)
 const fixed='# Long\nTEST-888 '+('unchanged '.repeat(600))
 const read=()=>context('route','TEST-888','--task','T','--remember','--delta')
 write('product.md',fixed+'\n## Short\nTEST-888 before')
 read()
 write('product.md',fixed+'\n## Short\nTEST-888 after')
 const changed=read()
 assert.match(changed,/after/)
 assert.doesNotMatch(changed,/unchanged/)
 write('product.md',fixed)
 assert.match(read(),/hilang dari pilihan/)
})
test('global release veto, edited unselected sources and query changes are visible',t=>{
 const {write,context}=fixture(t)
 write('delivery.md','# Delivery\n~~~genora-data\n{"tasks":[{"id":"T01","name":"Build","status":"To do"}]}\n~~~')
 write('validation.md','# Validation\nTest notes')
 const read=q=>context('route',q,'--task','W','--remember','--delta')
 assert.match(read('T01'),/Build/)
 write('validation.md','# Validation\nOther notes')
 assert.match(read('lanjut T01'),/di luar bagian terpilih/)
 write('validation.md','# Validation\nOther notes\n## Release veto\nDo not release until approved.')
 assert.match(read('T01'),/Do not release/)
 assert.match(read('Another'),/Baca ulang/)
})

test('focused handoff points to the source, preserves blockers and skips unrelated work',t=>{
 const {write,context}=fixture(t)
 write('plan.md','# Plan\n## Implementation\nT01 [Contract](engineering.md#api)\n### Step\nCheck permissions.\n## Other\nT010 unrelated\n## Review\nDo not release.')
 const text=context('handoff','plan.md','--focus','T01')
 for(const term of ['plan.md:2','engineering.md#api','Check permissions','Do not release','Handoff parsial'])assert.ok(text.includes(term),term)
 assert.doesNotMatch(text,/T010/)
})
