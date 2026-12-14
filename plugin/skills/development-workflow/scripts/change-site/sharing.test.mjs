import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {sharing,chooseDocuments} from './sharing.mjs'
import {sourceAllowed} from './source-policy.mjs'
test('only explicitly selected current documents, including legacy and external references',()=>{
 const root=resolve('room'),p={root,file:resolve(root,'changes/old/01-brief.md'),front:'',body:'Test',tokens:[]}
 const c=sharing(root,[p,{...p,root:undefined,file:resolve('another.md')}])
 const plan={version:1,profile:'public',documents:[c.documents[0]]}
 assert.deepEqual(chooseDocuments(c,plan),[0])
 assert.equal(c.documents[0].packageId,'old')
 for(const documents of [[],[...plan.documents,...plan.documents],[{...c.documents[1],external:false}],[{...c.documents[0],hash:'old'}]])
  assert.throws(()=>chooseDocuments(c,{...plan,documents}))
})
test('shared source boundaries preserve ordinary names and limit sensitive outputs',()=>{
 for(const op of ['read','public','inventory','checkpoint','discover']){
  for(const p of ['.env','../file','a/secrets/b','credentials/key','node_modules/a'])assert.equal(sourceAllowed(p,op),false)
  assert.ok(sourceAllowed('changes/old/01-brief.md',op))
 }
 assert.ok(sourceAllowed('private.md','discover'))
 assert.ok(!sourceAllowed('private.md','public'))
})
