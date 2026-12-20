import test from 'node:test'
import assert from 'node:assert/strict'
import {measurement,relatedScreens} from './workspace-product-model.mjs'

test('Product renders zero, percent and user-specified metric units only once',()=>{
 assert.equal(measurement(0,'percent'),'0%')
 assert.equal(measurement(null,'percent'),'Not measured')
 assert.equal(measurement('','percent','Not set'),'Not set')
 assert.equal(measurement('0.25','s'),'0.25 s')
 assert.equal(measurement('≥ 99%','percent'),'≥ 99%')
})

test('Requirement experience honors direct references even without a feature or image',()=>{
 const screens=[{id:'direct',requirementIds:['r']},{id:'criterion',criterionIds:['a']},
  {id:'conflict',requirementIds:['other']},{id:'legacy'},{id:'duplicate',ambiguous:true,requirementIds:['r']}]
 const r={id:'r',criterionIds:['a']}
 assert.deepEqual(relatedScreens(screens,r,{screenIds:['legacy','conflict']}).map(s=>s.id),['direct','criterion','legacy'])
 assert.deepEqual(relatedScreens(screens,r,null).map(s=>s.id),['direct','criterion'])
})
