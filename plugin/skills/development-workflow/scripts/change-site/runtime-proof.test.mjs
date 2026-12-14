import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate} from './evaluation.mjs'
import {releaseRows,runtimeRows} from './runtime-proof.mjs'

function sample(runtime){
 const scope={platformId:'TGT-1',device:'Mobile',environment:'staging',revision:'r2'}
 const proof={...scope,id:'E',targetId:'API',ref:'record.txt',kind:'integration'}
 const c={id:'C',kind:'integration',targets:[{targetId:'TGT-1',device:'Mobile',environment:'staging'}]}
 const m={targets:[{id:'TGT-1',platform:'android'}],cases:[c],evidence:[proof],
  runs:[{...scope,id:'R',runtime,runtimeName:runtime?'Pixel 8':undefined,result:'passed',caseId:'C',evidenceIds:['E']}]}
 const inv={owned:new Map([['E',[['ref','hash']]]]),fingerprints:{API:'r2'},nodes:new Map([['C',{item:c}],['E',{item:proof}]])}
 m.content=evaluate(m,inv)
 return m
}

test('runtime evidence distinguishes contract, legacy, browser and native execution',()=>{
 for(const runtime of [undefined,'contract','emulator','device','simulator','browser']){
  const m=sample(runtime)
  assert.equal(m.content.environmentResults[0].result,runtime==='browser'?'unverified':'passed')
  assert.equal(runtimeRows(m)[0].level,runtime==='browser'?'issue':!runtime||runtime==='contract'?'unknown':'verified')
 }
 const m=sample('emulator')
 m.evidence[0].runtime='device'
 assert.equal(runtimeRows(m)[0].level,'issue')
 delete m.evidence[0].runtime
 m.content.evidenceState.E='Outdated'
 assert.equal(runtimeRows(m)[0].level,'review')
})

test('deployment proof must match release, target, environment and revision',()=>{
 const m=sample('device')
 m.releases=[{...m.runs[0],id:'REL',build:'Gradle',artifact:'demo.apk',status:'Deployed',distribution:'Internal'}]
 const proof=m.evidence[0]
 assert.equal(releaseRows(m)[0].level,'review')
 Object.assign(proof,{targetId:'REL',kind:'deployment'})
 assert.equal(releaseRows(m)[0].level,'verified')
 for(const field of ['revision','platformId','environment']){
  const previous=proof[field]
  proof[field]='other'
  assert.equal(releaseRows(m)[0].level,'review')
  proof[field]=previous
 }
 m.releases[0].status='Pending'
 assert.equal(releaseRows(m)[0].level,'review')
})
