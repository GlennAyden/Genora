import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {scanProject} from './scan-project.mjs'
import {loanExample} from './loan-fixture.mjs'

function sample(t,files){
 const root=mkdtempSync(join(tmpdir(),'journey-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 function put(path,body){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),body)}
 for(const [p,text] of Object.entries(files))put(p,text)
 return {root,put}
}
const hints=s=>s.relationships.filter(r=>r.kind==='endpoint').flatMap(r=>r.proposals||[])
const shared={
 'app/library/page.tsx':"function sign(){return fetch('/api/auth')} export default function Library(){return <button onClick={sign}/>}",
 'app/editor/page.tsx':"function login(){return fetch('/api/auth')} export default function Edit(){return <button onClick={login}/>}",
 'app/api/auth/route.ts':'export function GET(){return 1}'
}
test('one action supports reviewing a combined capability, never an automatic merge',t=>{
 const {root}=sample(t,loanExample)
 const scan=scanProject(root)
 const [h]=hints(scan)
 assert.equal(h.featureId,scan.features.find(f=>f.name==='Books').id)
 assert.equal(h.journey.data.length,1)
 assert.ok(h.journey.groups.length&&h.journey.alternative)
 assert.equal(h.journey.journeys[0].steps.at(-1),scan.operations[0].id)
 assert.equal(scan.relationshipReview.counts.pending,1)
 assert.equal(scan.features.length,2)
 assert.ok(!scan.features.find(f=>f.id===h.featureId).endpointIds.length)
})
test('two screens using one shared service stay separate even with recorded screen IDs',t=>{
 const {root}=sample(t,shared)
 const first=scanProject(root)
 assert.equal(hints(first).length,2)
 const model={features:[{id:'A',name:'One'},{id:'B',name:'Two'}],
  screens:first.screens.map((s,i)=>({...s,id:'SCR-'+i,featureIds:[i?'B':'A']}))}
 const s=scanProject(root,{model})
 assert.deepEqual(hints(s).map(h=>h.featureId).sort(),['A','B'])
 assert.ok(hints(s).every(h=>h.journey?.shared))
 assert.equal(s.features.length,2)
})
test('separate product roots do not share a journey even with identical route names',t=>{
 const files={}
 for(const name of ['web','mobile'])for(const [p,s] of Object.entries(loanExample))files[name+'/'+p]=s
 const {root}=sample(t,files)
 const scan=scanProject(root,{products:['all']})
 assert.equal(hints(scan).length,2)
 for(const h of hints(scan)){
  const target=scan.operations.find(o=>o.id===h.journey.journeys[0].steps.at(-1))
  assert.equal(target.source.split('/')[0],scan.features.find(f=>f.id===h.featureId).sources[0].split('/')[0])
 }
})

import {suggestJourneys} from './feature-candidates.mjs'
test('an explicit consumer and a second static caller share a service without collapsing their IDs',()=>{
 const op={id:'API',kind:'endpoint',featureIds:['A'],classification:'direct',basis:'action ID'}
 const scan={relationships:[{id:'S',kind:'screen',featureIds:['B']},op],flow:{
  nodes:[{id:'S',kind:'screen',source:'page.ts'},{id:'API',kind:'api',source:'handler.ts'}],
  edges:[{from:'S',to:'API',kind:'request'}],paths:[{nodes:['S','API']}]}}
 suggestJourneys(scan,{summary:{groups:[]}},()=>'.')
 assert.equal(op.proposals[0].journey.shared,true)
 assert.deepEqual(op.candidateIds,['B'])
 assert.deepEqual(op.featureIds,['A'])
})

import {reviewRelationships} from './scan-review.mjs'
import {readFileSync} from 'node:fs'
const decide=({key,fingerprint},status)=>({key,fingerprint,status,actor:'Owner',reason:'Reviewed source and interface'})
test('review follows evidence, not display text, project names or an unrelated file',t=>{
 const {root,put}=sample(t,loanExample)
 const s=scanProject(root)
 const decisions=[decide(s.relationshipReview.items[0],'accepted')]
 const fingerprint=JSON.stringify(decisions)
 hints(s)[0].journey.groups=['display-only']
 assert.equal(reviewRelationships(s,decisions).relationshipReview.items[0].status,'accepted')
 put('lib/archive.ts','export function createLoan(){return 6}')
 const repeat=scanProject(root,{decisions})
 assert.equal(repeat.relationshipReview.items[0].status,'accepted')
 const other=sample(t,loanExample)
 assert.equal(scanProject(other.root,{decisions}).relationshipReview.items[0].status,'stale')
 const original=readFileSync(join(root,'lib/loans.ts'),'utf8')
 put('lib/loans.ts',original.replace('data: {bookId}', 'data: {bookId: bookId + 1}'))
 const changed=scanProject(root,{decisions})
 assert.equal(changed.relationshipReview.items[0].status,'stale')
 assert.ok(!changed.relationships[0].confirmedFeatureIds)
 assert.equal(JSON.stringify(decisions),fingerprint)
 assert.equal(readFileSync(join(root,'app/books/page.tsx'),'utf8'),loanExample['app/books/page.tsx'])
})
test('accept, reject and defer keep assignment separate and preserve the decision input',t=>{
 const {root}=sample(t,shared)
 const first=scanProject(root)
 const decisions=first.relationshipReview.items.map((item,i)=>decide(item,i?'rejected':'accepted'))
 const next=scanProject(root,{decisions})
 assert.deepEqual(next.relationshipReview.counts,{accepted:1,rejected:1,pending:0,stale:0})
 assert.deepEqual(next.relationships[0].featureIds,first.relationships[0].featureIds)
 assert.deepEqual(scanProject(root).relationshipReview,first.relationshipReview)
})

test('schema type changes reopen the affected review even if the list of columns stays equal',t=>{
 const {root,put}=sample(t,loanExample)
 const decisions=[decide(scanProject(root).relationshipReview.items[0],'accepted')]
 const path='prisma/schema.prisma'
 put(path,loanExample[path].replace('bookId Int','bookId String'))
 assert.equal(scanProject(root,{decisions}).relationshipReview.items[0].status,'stale')
})

import {existsSync} from 'node:fs'
import {journeyRevision} from './scan-review.mjs'
test('a changed mount reopens only the related prior decision and keeps legacy evidence stable',t=>{
 const {root,put}=sample(t,shared)
 const candidate=scanProject(root)
 const decisions=candidate.relationshipReview.items.map((item,i)=>decide(item,i?'accepted':'rejected'))
 const prior=JSON.stringify(decisions)
 const again=scanProject(root,{decisions})
 assert.deepEqual(again.relationshipReview.items.map(x=>x.status),['rejected','accepted'])
 const changedPath='app/library/page.tsx'
 put(changedPath,shared[changedPath].replace('return fetch','log();return fetch'))
 const changed=scanProject(root,{decisions})
 assert.equal(changed.relationshipReview.counts.stale,1)
 const stale=changed.relationshipReview.items.find(x=>x.status==='stale')
 const old=decisions.find(d=>d.key===stale.key)
 assert.deepEqual(stale.previous,{status:old.status,fingerprint:old.fingerprint})
 assert.equal(JSON.stringify(decisions),prior)
 assert.equal(existsSync(join(root,'.room')),false)
 const api={id:'O',source:'r.ts',method:'GET',path:'/books'}
 const nodes=new Map([['O',{kind:'api',source:'r.ts'}],['B',{kind:'api',source:'other.ts'}]])
 const revision=(fileHash,ids,mounted)=>journeyRevision({operations:[api],syntax:{symbols:[{kind:'module',path:'app.ts',fileHash}]},
  endpoints:mounted?[{source:'r.ts',route:'/books',methods:['GET'],registration:{mounts:[{path:'app.ts',line:3,prefix:'/'}]}}]:[]},root)(ids,nodes)
 assert.notEqual(revision('one',['O'],true),revision('two',['O'],true))
 assert.equal(revision('one',['B'],true),revision('two',['B'],false))
})
