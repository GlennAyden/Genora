import test from 'node:test'
import assert from 'node:assert/strict'
import {testLink,relationship,recordURL,readScreen,screenURL,scopedLink,runtimeLink} from './record-links.mjs'

test('use registered types, preserve change context and keep unsupported types in Relationships',()=>{
 const id='a/#& b'
 for(const [type,kind] of [['cases','case'],['runs','run'],['findings','finding']]){
  assert.equal(recordURL(type,id),'?view=Testing#'+kind+'-a%2F%23%26%20b')
 }
 assert.equal(testLink('run','R','?view=Changes&change=C&section=validation'),'?view=Changes&change=C&section=validation#run-R')
 assert.equal(recordURL('services','RUN-001'),relationship('RUN-001'))
 assert.equal(recordURL('tasks','T'),'?view=Tasks&task=T')
 assert.equal(recordURL('features','F'),'?view=FeaturePassport&feature=F')
 assert.equal(recordURL('documents','D',{docs:[{id:'D',url:'doc-1.html'}]}),'doc-1.html')
 assert.equal(recordURL('events','A',{content:{changePages:{items:[{id:'C',events:['A']}]}}}),'?view=Changes&change=C&section=history')
 assert.equal(recordURL('events','A'),relationship('A'))
 assert.equal(runtimeLink('a&b'),'?view=Technical&point=32&target=a%26b')
 assert.equal(scopedLink('Integration','a&b'),'?view=Integration&feature=a%26b')
 assert.equal(scopedLink('Tasks'),'?view=Tasks')
 assert.equal(recordURL('features'),'?view=Features')
})
test('Wireflow deep links round-trip selection and clear absent variants without losing other query fields',()=>{
 const options={id:'SCR-002',device:'Phone',state:'Empty / error',viewId:'V+1'}
 const url=screenURL('https://example.invalid/studio.html?view=Wireflow&point=1',options)
 assert.deepEqual(readScreen(url.search),options)
 const next=screenURL(url,{id:'A'})
 assert.equal(next.search,'?view=Wireflow&point=1&screen=A')
 assert.equal(readScreen('?view=Wireflow').id,null)
})

import {focusTestSection,testSections} from './record-links.mjs'
test('only known report sections participate in test navigation, separate from case anchors',()=>{
 assert.equal(focusTestSection('#case-x'),null)
 assert.equal(focusTestSection('#constructor'),null)
 assert.equal(testSections.reports,'Code coverage')
 assert.equal(testSections['visual-check'],'Visual comparison')
})
