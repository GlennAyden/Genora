import test from 'node:test'
import assert from 'node:assert/strict'
import {domainGuidance} from './domain-guidance.mjs'

const domains=['Product','Experience','Engineering','Delivery','Validation','Operations']
function model(){
 return {schemaVersion:1,review:{domains,docs:domains.map(name=>({key:name.toLowerCase(),url:name+'.html'}))},
  screens:[],content:{features:[]},sharing:{mode:'read-only'}}
}

test('six domains suggest a next step without granting write permission in preview or export',()=>{
 for(const mode of ['internal','read-only','interactive']){
  const m=model()
  m.sharing.mode=mode
  for(const name of domains){
   const guide=domainGuidance(m,name)
   assert.ok(guide.example&&guide.question&&guide.missing)
   assert.equal(guide.source,name+'.html')
   assert.equal(guide.prompt.includes('Do not modify files'),mode!=='interactive')
  }
 }
})
test('product narrative is distinct from a heading, structured mappings and acceptance criteria',()=>{
 const m=model(),read=()=>domainGuidance(m,'Product')
 const blocks=[{type:'heading',text:'Problem'}]
 m.review.docs[0].sections=[{blocks}]
 assert.equal(read().hasNarrative,false)
 assert.match(read().prompt,/Ask about the problem/)
 blocks.push({type:'text',text:'A member needs proof of a loan.'})
 assert.equal(read().hasNarrative,true)
 assert.match(read().prompt,/Map the existing brief/)
 m.content.features.push({id:'FEAT-001'})
 assert.equal(read().missing,false)
 assert.match(read().prompt,/Propose a requirement/)
 m.requirements=[{id:'REQ-001'}]
 assert.match(read().prompt,/Propose testable acceptance/)
 m.criteria=[{id:'AC-001'}]
 assert.match(read().prompt,/Review features/)
})
test('a service can start without screens and an absent document has no manufactured link',()=>{
 const m=model()
 m.review.docs=[]
 m.content.hasUI=false
 const info=domainGuidance(m,'Experience')
 assert.equal(info.source,undefined)
 assert.match(info.prompt,/triggers/)
 m.endpoints=[{id:'API-001'}]
 assert.equal(domainGuidance(m,'Experience').missing,false)
 delete m.schemaVersion
 assert.match(domainGuidance(m,'Experience').prompt,/Map actors/)
})
