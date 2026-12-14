import test from 'node:test'
import assert from 'node:assert/strict'
import {sectionDelta,dependencyNotice} from './context-delta.mjs'
import {partition} from './context-lib.mjs'
test('identify changes, deletion and moves separately from positional shifts',()=>{
 const old=partition('# A\nFirst\n# B\nSecond\n# C\nThird\n# D\nFourth')
 const {state}=sectionDelta(old)
 const after=sectionDelta(partition('# C\nThird\n# B\nOther\n# A\nFirst'),state,true)
 assert.deepEqual(after.removed,[7])
 assert.deepEqual(after.moved,[[5,1],[1,5]])
 assert.equal(after.emit.length,3)
 const one=sectionDelta(partition('# A\nReplaced\nWith more\n# B\nSecond\n# C\nThird\n# D\nFourth'),state,true)
 assert.equal(one.emit.length,1)
 assert.doesNotMatch(JSON.stringify(state),/First|Second/)
})
test('ambiguous parts are reread and old cache formats do not lose information',()=>{
 const list=partition('# Same\nOne\n# Same\nTwo')
 assert.match(sectionDelta(list,{parts:[]},true).reason,/lama/)
 const state=sectionDelta(list).state
 assert.match(sectionDelta(list.slice(1),state,true).reason,/berulang/)
 assert.equal(sectionDelta(list,state,true).emit.length,0)
})
test('unavailable and partial dependency coverage remains explicit',()=>{
 assert.match(dependencyNotice(null,null),/belum dapat/)
 const start={revision:'r0',kinds:{evidence:'old',code:'a'}}
 assert.match(dependencyNotice(start,{revision:'r1',kinds:{evidence:'new'}}),/evidence, code/)
 assert.match(dependencyNotice(start,start),/belum diketahui/)
})

import {routeContext} from './context-route.mjs'
import {domains,tokens} from './context-lib.mjs'
test('long text regression budget never replaces a selected contract or release constraint',()=>{
 const lead='# TEST-888\nTEST-888 '+('kalimat tetap. '.repeat(600))+'\n## Revisi TEST-888\nTEST-888 '
 const pick=text=>{
  const doc={name:'validation.md',domain:'Validation',parts:partition(lead+text+'\n## Decision\nDo not release.')}
  return routeContext([doc],{query:'TEST-888',chosen:domains}).selected.get(doc.name)
 }
 const first=pick('before'),after=pick('requestId')
 const {emit}=sectionDelta(after,sectionDelta(first).state,true)
 assert.ok(first.some(x=>x.text.includes('Do not release')))
 assert.ok(after.some(x=>x.text.includes('Do not release')))
 assert.match(emit.map(x=>x.text).join(' '),/requestId/)
 assert.ok(tokens(emit.map(x=>x.text).join('\n'))<tokens(after.map(x=>x.text).join('\n'))/5)
})
