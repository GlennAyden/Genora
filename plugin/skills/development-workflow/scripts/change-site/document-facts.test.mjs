import test from 'node:test'
import assert from 'node:assert/strict'
import {documentFacts} from './document-facts.mjs'

const endpoint={id:'API-1',name:'Login',kind:'api',method:'POST',path:'/api/login',featureIds:['F','DASH'],source:'src/login.js'}
const feature={id:'F',name:'Login',docId:'DOC-P'}
const dashboard={id:'DASH',name:'Dashboard',docId:'DOC-P'}
const requirement={id:'REQ-2',text:'Show dashboard',featureId:'DASH'}

function inspect({api=endpoint,features=[feature,dashboard],requirements=[requirement],product='',engineering='',sources=[]}={}){
 const docs=[{id:'DOC-P',path:'product.md'},{id:'DOC-E',path:'engineering.md'}]
 const texts=new Map([['product.md',product],['engineering.md',engineering]])
 const nodes=new Map(),entries=[],prose=Object.create(null)
 for(const [type,items] of Object.entries({documents:docs,features,requirements,endpoints:[api]})){
  for(const item of items){
   nodes.set(item.id,{type,item})
   entries.push({id:item.id,source:type==='endpoints'?'engineering.md':'product.md'})
  }
 }
 const facts=documentFacts({codeLayout:{sources}},{nodes,entries,docs,texts,prose})
 return {facts,prose}
}

test('structured facts ignore incidental edits and preserve behavior by ID',()=>{
 const before=inspect()
 const after=inspect({
  api:{path:'/api/login',...endpoint,featureIds:['DASH','F'],state:'Verified',revision:'r2',updatedAt:'later',evidenceIds:['E'],hash:'changed'},
  features:[dashboard,{...feature,name:'   **Login** ',reviewStatus:'Approved'}],
  requirements:[{...requirement,text:' Show\n\tdashboard '}],
  product:'\n\n',engineering:'\n'
 })
 assert.deepEqual(before,after)
 const edited=inspect({requirements:[{...requirement,text:'Show the team dashboard'}]})
 assert.notEqual(before.facts['REQ-2'],edited.facts['REQ-2'])
 assert.equal(before.facts.F,edited.facts.F)
 assert.equal(before.facts['API-1'],edited.facts['API-1'])
 for(const patch of [{path:'/api/session'},{method:'PUT'},{access:'Requires a registered user'}]){
  const changed=inspect({api:{...endpoint,...patch}})
  assert.notEqual(before.facts['API-1'],changed.facts['API-1'])
  assert.equal(before.facts.F,changed.facts.F)
 }
})

test('source links and ordered execution steps count but unrelated links do not',()=>{
 const steps=[{kind:'request',label:'Sign in'},{kind:'service',label:'Create a session'}]
 const state=executionPath=>inspect({api:{...endpoint,executionPath}}).facts['API-1']
 assert.notEqual(state(steps),state(steps.toReversed()))
 const sources=[{targetId:'API-1',path:'src/route.js'},{targetId:'API-1',path:'src/session.js'}]
 const snapshot=inspect({sources}).facts
 assert.deepEqual(snapshot,inspect({sources:sources.toReversed()}).facts)
 assert.notEqual(snapshot['API-1'],inspect().facts['API-1'])
 assert.equal(snapshot.F,inspect().facts.F)
})

test('shared prose belongs only to an unambiguous section in its owner document',()=>{
 const product='# Product\n\n## F · Login\nUse a **code**.\n\n## Dashboard [DASH]\nShow totals.\n'
 const before=inspect({product})
 const cosmetic=inspect({
  product:'---\nupdatedAt: later\n---\n'+product.replace('**code**','\n  code')+
   '\n~~~genora-data\n{"note":"testing"}\n~~~\n\n<!-- ignored -->\n',
  engineering:'## F\nUnrelated reference.\n'
 })
 assert.deepEqual(Object.keys(before.prose).sort(),['DASH','F'])
 assert.deepEqual(before,cosmetic)
 const after=inspect({product:product.replace('totals','all totals')})
 assert.equal(before.prose.F,after.prose.F)
 assert.notEqual(before.prose.DASH,after.prose.DASH)
 assert.deepEqual(before.facts,after.facts)
 const ambiguous='## F and DASH\nShared section.\n\n## FEAT-99\nOther.\n\n~~~text\n## F\nExample\n~~~\n'
 assert.deepEqual(Object.keys(inspect({product:ambiguous}).prose),[])
})

test('implicit prose requires a unique explicit owner and leaves no raw text or file content',()=>{
 const product='# Login\n\nOne sign-in per session.\n'
 const only={features:[feature],requirements:[],product}
 const {facts,prose}=inspect(only)
 assert.deepEqual(Object.keys(prose),['F'])
 assert.notEqual(prose.F,inspect({...only,product:product+'Validate each request.'}).prose.F)
 assert.deepEqual(Object.keys(inspect({...only,features:[feature,dashboard]}).prose),[])
 assert.deepEqual(Object.keys(inspect({...only,features:[{id:'F',name:'Login'}]}).prose),[])
 assert.deepEqual(Object.keys(facts).sort(),['API-1','F'])
 for(const hash of [...Object.values(facts),...Object.values(prose)])assert.match(hash,/^[a-f0-9]{64}$/)
})
