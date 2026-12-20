import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readDecisions,reviewRelationships} from './scan-review.mjs'

const scan=()=>({
 projectId:'PRJ-one',
 features:['A','B','C'].map(id=>({id,name:'Feature '+id})),
 operations:[{id:'O',source:'app/orders/route.ts',method:'POST',path:'/orders'}],
 relationships:[
  {kind:'endpoint',id:'O',basis:'recorded',featureIds:['A'],candidateIds:['A','B','C','B'],evidenceHash:'revision1',
   proposals:[{featureId:'B',classification:'conditional',line:4},{featureId:'C',classification:'shared'}]},
  {kind:'test',path:'tests/orders.test.ts',basis:'candidate',featureIds:['B'],evidenceHash:'revision1'},
  {kind:'test',path:'tests/cart.test.ts',basis:'recorded',featureIds:['C'],caseIds:['TC1'],candidateIds:['C','A']},
  {kind:'screen',id:'S',candidateIds:['A']}
 ]
})
const decide=({key,fingerprint},status='accepted')=>({key,fingerprint,status,actor:'Product owner',reason:'Reviewed the call site.'})

test('edge review keeps explicit owners and cases, handles partial decisions and repeated scans',()=>{
 const s=reviewRelationships(scan())
 const {items,template}=s.relationshipReview
 assert.equal(items.length,4)
 assert.equal(template.key,items[0].key)
 assert.equal(items[0].classification,'conditional')
 assert.deepEqual(s.relationships[0].candidateIds,['B','C'])
 const decisions=[decide(items[0]),decide(items[1],'rejected'),decide(items[2])]
 const result=reviewRelationships(s,decisions)
 assert.equal(result.relationshipReview.items[0].origin,'decision')
 assert.equal(result.relationshipReview.items[0].fingerprint,items[0].fingerprint)
 assert.deepEqual(result,reviewRelationships(scan(),decisions))
 const [operation,file,recorded,screen]=result.relationships
 assert.deepEqual(operation.featureIds,['A'])
 assert.deepEqual(operation.candidateIds,[])
 assert.deepEqual(operation.confirmedFeatureIds,['B'])
 assert.deepEqual(file.confirmedFeatureIds,['B'])
 assert.deepEqual(recorded.candidateIds,['A'])
 assert.deepEqual(recorded.featureIds,['C'])
 assert.deepEqual(recorded.caseIds,['TC1'])
 assert.deepEqual(screen.candidateIds,['A'])
 assert.deepEqual(result.relationshipReview.counts,{accepted:2,rejected:1,pending:1,stale:0})
 assert.equal(result.relationshipReview.items[1].reason,decisions[1].reason)
 assert.equal(result.relationshipReview.template.key,items[3].key)
})

test('changed evidence, contracts or projects reopen the affected edge and a missing candidate stays dormant',()=>{
 const {items}=reviewRelationships(scan()).relationshipReview
 const decision=decide(items[0])
 for(const change of [
  s=>s.projectId='different',s=>s.relationships[0].evidenceHash='revision2',
  s=>s.operations[0].method='DELETE',s=>s.relationships[0].proposals[0].line++,
  s=>s.features[1].name='New name'
 ]){
  const s=scan()
  change(s)
  const result=reviewRelationships(s,[decision]).relationshipReview
  assert.equal(result.items[0].key,decision.key)
  assert.equal(result.items[0].status,'stale')
  assert.equal(result.items[0].actor,undefined)
  assert.notEqual(result.template.fingerprint,decision.fingerprint)
  assert.equal(s.relationships[0].confirmedFeatureIds,undefined)
  assert.deepEqual(s.relationships[0].candidateIds,['B','C'])
 }
 const reordered=scan()
 reordered.features.reverse()
 reordered.relationships[0].proposals.reverse()
 assert.equal(reviewRelationships(reordered,[decision]).relationshipReview.items[0].status,'accepted')
 const other=scan()
 other.relationships[0].featureIds.push('B')
 assert.deepEqual(reviewRelationships(other,[decision]).relationshipReview.unmatched,[decision.key])
 assert.deepEqual(other.relationships[0].candidateIds,['C'])
 assert.ok(!JSON.stringify(other).includes(decision.actor))
})

test('relationship decision files are bounded, strict, read-only and safe to validate',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-relationships-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const path=join(root,'decisions.json')
 const decision=decide(reviewRelationships(scan()).relationshipReview.items[0])
 const valid=JSON.stringify([decision])
 writeFileSync(path,valid)
 assert.deepEqual(readDecisions(path),[decision])
 assert.equal(readFileSync(path,'utf8'),valid)
 assert.deepEqual(readDecisions(),[])
 for(const row of [{extra:'ignored'},{status:'pending'},{fingerprint:'?'},{key:'O'},{reason:'   '},{actor:'person@example.com'}]){
  writeFileSync(path,JSON.stringify([{...decision,...row}]))
  assert.throws(()=>readDecisions(path),/Invalid relationship decision/)
 }
 writeFileSync(path,JSON.stringify([decision,decision]))
 assert.throws(()=>readDecisions(path),/Duplicate relationship decision/)
 writeFileSync(path,valid.replace('"reason":','"reason":"duplicate","reason":'))
 assert.throws(()=>readDecisions(path),/duplicate keys/)
 writeFileSync(path,'[]'+' '.repeat(512*1024))
 assert.throws(()=>readDecisions(path),/512 KiB/)
 writeFileSync(path,valid)
 linkSync(path,join(root,'second.json'))
 assert.throws(()=>readDecisions(path),/without links/)
})

test('anonymous scopes also protect legacy tests and proposals removed during re-review stay dormant',()=>{
 const input=()=>({...scan(),projectId:undefined})
 const a=reviewRelationships(input(),[],undefined,'one')
 const d=a.relationshipReview.items.map(i=>decide(i))
 const b=reviewRelationships(input(),d,undefined,'two')
 assert.ok(b.relationshipReview.items.every(i=>i.status==='stale'))
 reviewRelationships(a,d)
 assert.equal(a.relationshipReview.counts.accepted,4)
 a.relationships[0].proposals=[]
 reviewRelationships(a,d)
 assert.equal(a.relationshipReview.counts.accepted,2)
 assert.equal(a.relationshipReview.unmatched.length,2)
})
