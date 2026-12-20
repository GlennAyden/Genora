import {test} from 'node:test'
import assert from 'node:assert/strict'
import {eligible,estimateSources,recordLink} from './workspace-knowledge-model.mjs'

test('Knowledge excludes ambiguous and restricted references and never links a duplicate requirement',()=>{
 const ref={id:'a'}
 assert.ok(eligible(ref))
 for(const r of [{},{...ref,blocked:true},{...ref,ambiguous:true},{...ref,external:true}])assert.equal(eligible(r),false)
 const data={features:{items:[]},design:{screens:[]},product:{requirements:[{id:'a',ambiguous:true}]},quality:{cases:[]},architecture:{nodes:[]}}
 assert.equal(recordLink({data,docs:new Map(),entities:new Map()},'a'),undefined)
})
test('Handoff estimates count only explicitly linked selected documents and reject missing or duplicate measurements',()=>{
 const refs=[{id:'a',kind:'documents'},{id:'f',kind:'features'}]
 const row={docId:'a',tokens:42}
 assert.equal(estimateSources(refs,{sources:[row,{docId:'b',tokens:7}]}),42)
 assert.equal(estimateSources(refs,{sources:[{...row,tokens:0}]}),0)
 for(const usage of [{sources:[row,row]},{sources:[]},{mode:'excluded',sources:[row]},null])assert.equal(estimateSources(refs,usage),null)
})
