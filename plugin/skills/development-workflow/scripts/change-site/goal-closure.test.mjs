import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {recordedPhase,recordGoal} from './goal-outcome-fixture.mjs'
import {projectCommand} from './project-workflow.mjs'
import {phaseSummary} from './phase-ui.mjs'

function final(f){
 const report=projectCommand(['check',f.root,'--workflow','--change',f.id])
 return report.workflow.checks.find(c=>c.code==='goal-outcome')
}
test('a green phase still needs an independent final goal check after integration',t=>{
 const f=recordedPhase(t,{complete:true})
 assert.equal(f.check().next.status,'final')
 assert.equal(final(f).status,'unknown')
 recordGoal(f)
 const phase=f.check()
 assert.deepEqual(phase.outstanding,[])
 assert.equal(phase.goal.status,'ready')
 assert.equal(phaseSummary(phase).forward,'Goal evidence verified')
 assert.equal(final(f).status,'ready')
 const last=f.v.testing.outcomes.at(-1)
 for(const edit of [{revision:'obsolete'},{at:f.outcome.at},{summary:'TODO'},{caseIds:['CASE-001']},{caseIds:['CASE-002']}]){
  f.v.testing.outcomes[1]={...last,...edit};f.save()
  assert.notEqual(final(f).status,'ready')
 }
})
test('all tests can pass while the goal is still blocked, without losing prior results',t=>{
 const f=recordedPhase(t,{complete:true})
 recordGoal(f,'gap')
 assert.ok(f.v.runs.every(r=>r.result==='passed'))
 assert.equal(final(f).status,'blocked')
 f.v.testing.outcomes.push({...f.v.testing.outcomes[1],at:'2026-01-02T02:06:00Z',verdict:'met',summary:'Access confirmed'})
 f.save()
 assert.equal(final(f).status,'ready')
 assert.equal(f.v.testing.outcomes.length,3)
})
test('a second process can inspect the same record without a conversation or project writes',t=>{
 const f=recordedPhase(t,{complete:true});recordGoal(f)
 const read=()=>readdirSync(f.room,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>readFileSync(join(x.parentPath,x.name),'utf8'))
 const before=read()
 const child=spawnSync(process.execPath,['tools.mjs','project','handoff',f.root,'--id',f.feature,'--budget','2400'],{cwd:import.meta.dirname,windowsHide:true,encoding:'utf8'})
 assert.equal(child.status,0,child.stderr)
 assert.ok(JSON.parse(child.stdout).records.length)
 assert.match(child.stdout,/TASK-001/)
 assert.deepEqual(read(),before)
})
test('legacy project remains byte-identical without phase metadata',t=>{
 const root=mkdtempSync(join(tmpdir(),'old-goal-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const docs=join(root,'docs');mkdirSync(docs)
 writeFileSync(join(docs,'INDEX.md'),'# Original')
 const file=join(docs,'studio.json')
 const raw=JSON.stringify({title:'Old',screens:[{id:'A',name:'Start'}],tasks:[{id:'T',name:'Original',status:'Planned',steps:['Study']}],components:[]})
 writeFileSync(file,raw)
 const before=readdirSync(root,{recursive:true})
 assert.equal(projectCommand(['check',root,'--workflow']).workflow.status,'unknown')
 assert.equal(readFileSync(file,'utf8'),raw)
 assert.deepEqual(readdirSync(root,{recursive:true}),before)
})

test('replacement tests remain required even without milestone metadata, legacy non-record fields are ignored',t=>{
 const f=recordedPhase(t,{complete:true})
 const row={...f.task,status:'Planned',milestone:undefined,replacements:['legacy']}
 f.put('delivery',{tasks:[row]})
 const check=()=>projectCommand(['check',f.root,'--workflow','--change',f.id]).workflow
 assert.ok(!check().checks.some(x=>x.code==='replacement-tests'))
 row.replacements=[{from:'a.js',to:'b.js',disposition:'remove'}]
 f.put('delivery',{tasks:[row]})
 assert.ok(check().outstanding.includes('replacement-tests'))
})
