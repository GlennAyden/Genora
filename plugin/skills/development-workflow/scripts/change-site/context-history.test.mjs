import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {historyLimit,measured,measurements} from './context-history.mjs'
import {measurement} from './usage-model.mjs'
import {hash,store,report,load} from './context-lib.mjs'

test('legacy measurements are bounded, counters are linked once and exclude private details',()=>{
 const cache={selected:200,total:300,contextId:'a',actual:{contextId:'a',input:20,cached:10,output:7,secret:'test'}}
 const rows=measured(cache,{kind:'resume',selected:120,at:null})
 assert.equal(rows[0].kind,'legacy')
 assert.equal(measurement(rows[0]).numbers.Total,27)
 assert.equal(measurement(rows[1]).numbers,null)
 assert.doesNotMatch(JSON.stringify(rows),/secret/)
 assert.equal(measurements({...cache,contextId:'b'})[0].actual,undefined)
 const result=measurements({measurements:[null,...Array.from({length:50},(_,selected)=>({kind:'resume',selected,at:'private',secret:'never'}))]})
 assert.equal(result.length,historyLimit)
 assert.equal(result.at(-1).selected,49)
 assert.doesNotMatch(JSON.stringify(result),/never|private/)
})
test('repeated task keeps resume, delta and reread, skips previews and stays local',t=>{
 const home=mkdtempSync(join(tmpdir(),'genora-measures-')),root=join(home,'.room')
 const current=process.platform==='win32'?'USERPROFILE':'HOME',before=process.env[current]
 process.env[current]=home
 t.after(()=>{if(before===undefined)delete process.env[current];else process.env[current]=before;rmSync(home,{recursive:true,force:true})})
 mkdirSync(root)
 writeFileSync(join(root,'INDEX.md'),'# Project')
 writeFileSync(join(root,'delivery.md'),'# Tasks\n~~~genora-data\n{"tasks":[{"id":"T01","name":"Private item","status":"To do"}]}\n~~~')
 const run=(cmd,...args)=>{
  const r=spawnSync(process.execPath,['context.mjs',cmd,root,...args],{cwd:import.meta.dirname,encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}})
  assert.equal(r.status,0,r.stderr)
  return r.stdout
 }
 const key='task-'+hash('T01')
 const route=(...args)=>run('route','T01','--task','T01','--remember',...args)
 route()
 const prior=load(root,key)
 run('studio','resume','T01','--remember','--compact')
 route('--delta')
 route()
 run('route','T01','--task','T01','--preview')
 const out=JSON.parse(run('history','--task','T01'))
 assert.deepEqual(out.measurements.map(x=>x.kind),['initial','resume','delta','reread'])
 assert.doesNotMatch(JSON.stringify(out),/Private item/)
 assert.throws(()=>store(root,key,prior,prior),/history changed/)
 assert.deepEqual(report(root,[],null).tasks,[])
 assert.equal(report(root,[],null,'local').tasks[0].measurements.length,4)
 assert.equal(report(root,[],null,'included').tasks[0].measurements.length,4)
})
