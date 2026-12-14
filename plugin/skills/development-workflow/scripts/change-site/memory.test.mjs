import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory.mjs'
test('decision history survives replacement, conflicts need shared scope and active rules',()=>{
 const d={id:'D1',name:'A',key:'Storage',value:'local',status:'Accepted',affectedIds:['F'],at:'2026-10-01'}
 const next={...d,id:'D2',at:'2026-11-01',supersedes:'D1',value:'network'}
 const proposal={...d,id:'D3',status:'Proposed',at:'2026-12-01'}
 const m={decisions:[d,next,proposal],constraints:[{...d,id:'C',affectedIds:['G']}]}
 const r=memory(m)
 assert.equal(r.replacements.D1,'D2')
 assert.deepEqual(r.timeline.map(x=>x.id),['D3','D2','D1'])
 assert.equal(r.conflicts.length,1)
 assert.equal(r.conflicts[0].to,'D2')
 assert.equal(memory({}).timeline.length,0)
})
