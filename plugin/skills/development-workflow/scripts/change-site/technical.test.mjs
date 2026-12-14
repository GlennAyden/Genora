import test from 'node:test'
import assert from 'node:assert/strict'
import {controls,environments,technical} from './technical.mjs'
import {validate} from './validate.mjs'
test('configuration accepts names only and compares missing and additional keys',()=>{
 const env={id:'ENV-1',name:'qa',keys:['URL']}
 const other={id:'ENV-2',name:'production',keys:['BASE'],compareTo:'ENV-1'}
 const model={schemaVersion:1,id:'PRJ-1',capabilities:['web'],screens:[],environments:[env,other]}
 assert.match(environments(model)[1].message,/URL.*BASE/)
 for(const entry of [{...env,keys:['KEY=private']},{...env,values:{key:'private'}}])
  assert.throws(()=>validate({...model,environments:[entry]}),/environments/)
})
test('recovery and compliance need in-scope evidence, not just status text',()=>{
 const at='2025-10-01T00:00:00Z'
 const m={content:{evidenceState:{E:'Valid'},environmentResults:[]},controls:[{id:'C',affectedIds:['S'],area:'privacy',result:'pass',at,evidenceIds:['E']}],
  incidents:[{id:'I',state:'Recovered',recovery:'Rollback',at,evidenceIds:['E']}],
  evidence:[{id:'E',targetId:'I',ref:'proof.txt',kind:'manual',at}]}
 assert.equal(technical(m)[4].items[0].level,'verified')
 assert.equal(controls(m)[1].level,'review')
 m.content.evidenceState.E='Outdated'
 assert.equal(technical(m)[4].items[0].level,'review')
})

test('unknown key inventories never imply equivalent environments or echo assignments',()=>{
 const rows=environments({environments:[{id:'a',name:'dev'},{id:'b',keys:['TOKEN=secret']},{id:'c',keys:[],compareTo:'a'}]})
 assert.ok(rows.every(x=>x.level==='unknown'))
 assert.doesNotMatch(JSON.stringify(rows),/secret|key names match/)
 assert.match(rows[2].message,/comparison unavailable/)
})
