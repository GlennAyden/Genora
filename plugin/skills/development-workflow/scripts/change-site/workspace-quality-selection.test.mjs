import test from 'node:test'
import assert from 'node:assert/strict'
import {casesInScope,caseContext,scopedEvidence} from './workspace-quality-scope.mjs'

const web={caseId:'A',platformId:'web',environment:'Test',revision:'b',device:'Desktop'}
const phone={...web,platformId:'mobile',device:'Phone'}
const current={...web,id:'now',evidenceIds:['capture']}
const old={...web,id:'old',revision:'a',evidenceIds:['archive']}
const mobile={...phone,id:'phone',evidenceIds:['log']}
const q={cases:[{id:'A',featureIds:['first']},{id:'B',featureIds:['second']}],
 results:[web,phone,{...web,caseId:'B'}],runs:[current,old,mobile],
 evidence:[{id:'capture'},{id:'archive'},{id:'log'},{id:'unknown'}]}

test('Quality search and evidence respect simultaneous target, feature and revision filters',()=>{
 assert.deepEqual(casesInScope(q,{target:'mobile'}).map(c=>c.id),['A'])
 assert.deepEqual(casesInScope(q,{target:'mobile',feature:'second'}),[])
 assert.deepEqual(casesInScope(q,{target:'mobile'},'B'),[])
 assert.deepEqual(scopedEvidence(q,{target:'web',revision:'b'}).map(e=>e.id),['capture'])
 assert.deepEqual(scopedEvidence(q,{target:'mobile',device:'Phone'}).map(e=>e.id),['log'])
 assert.deepEqual(scopedEvidence(q,{target:'mobile',device:'Desktop'}),[])
})

test('Opening an earlier execution keeps its own result and only the matching device history',()=>{
 const pane=caseContext(q,'A',{},null,'old')
 assert.deepEqual(pane.results,[old])
 assert.deepEqual(pane.history,[current,old])
 assert.deepEqual(pane.evidenceIds,['archive'])
 const conflict=caseContext(q,'A',{target:'mobile'},null,'old')
 assert.deepEqual(conflict.results,[])
 assert.deepEqual(conflict.evidenceIds,[])
})
