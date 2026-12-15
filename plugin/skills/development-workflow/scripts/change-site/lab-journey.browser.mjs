// End-to-end rehearsal on generated documents. No project arguments or external services.
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {loadProject,projectCommand} from './project-workflow.mjs'
import {persist} from './content-index.mjs'
import {documentId} from './document-sources.mjs'
import {labDesign} from './lab-design.mjs'
import {startLab,labPage} from './lab-app.mjs'
import {visitStudio,runCLI} from './journey-browser.mjs'
const tmp=mkdtempSync(join(tmpdir(),'genora-lifecycle-'))
const root=join(tmp,'library')
const hash=data=>createHash('sha256').update(data).digest('hex')
const results={scope:'Temporary web and SQLite application. Simulated choices. No production review.'}
try{
 const room=runCLI('example',root,'--profile','web')
 const cmd=(mode,...args)=>projectCommand([mode,root,...args])
 assert.equal(cmd('detect').project.kind,'genora')
 assert.equal(cmd('guide').instructions.status,'created')
 function change(domain,fn){
  const file=join(room,domain+'.md')
  const text=readFileSync(file,'utf8')
  const next=text.replace(/(~~~genora-data\r?\n)([\s\S]*?)(\r?\n~~~)/,(_,start,data,end)=>{
   const model=JSON.parse(data)
   fn(model)
   return start+JSON.stringify(model,null,2)+end
  })
  assert.notEqual(next,text)
  writeFileSync(file,next)
 }
 const owner=documentId('product.md',readFileSync(join(room,'product.md'),'utf8'))
 change('product',p=>{p.features[0].docId=owner})
 const original=loadProject(room)
 assert.equal(original.m.features.length,1)
 assert.ok(original.m.requirements.some(r=>r.featureId==='FEAT-001'))
 const browser=await chromium.launch({channel:process.env.GENORA_BROWSER||'chrome',headless:true})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(8000)
  await page.route('**/*',r=>/^https?:/.test(r.request().url())&&!r.request().url().startsWith('http://127.0.0.1:')?r.abort():r.continue())
  results.design=await labDesign(room,page,labPage())
  assert.equal(results.design.choice,'B')
  assert.equal(results.design.distinct,3)
  assert.equal(results.design.prototypeState,'approved')
  assert.equal(results.design.otherUnchanged,true)
  await page.goto('about:blank')
  await page.setContent(labPage())
  await page.locator('[data-borrow]').click()
  await page.getByRole('status').filter({hasText:/borrowed/i}).waitFor()
  results.prototypeInteraction=true
  const code='lab-app.mjs'
  copyFileSync(join(import.meta.dirname,code),join(root,code))
  change('engineering',e=>{e.endpoints[0].source=code;e.bindings[0].source=code})
  const first=loadProject(room)
  persist(room,first.inv,first.m.id)
  results.initialRevision=first.inv.revision
  const svc=await startLab(root)
  try{
   await page.goto(svc.url)
   await page.locator('[data-borrow]').click()
   await page.getByRole('status').filter({hasText:/borrowed/i}).waitFor()
   const response=await page.request.post(svc.url+'loans',{data:{bookId:1}})
   const invalid=await page.request.post(svc.url+'loans',{data:{bookId:0}})
   assert.equal(response.status(),409)
   assert.equal(invalid.status(),400)
   results.errors=[response.status(),invalid.status()]
   await page.locator('[data-history]').click()
   await page.locator('[data-loans] li').first().waitFor()
   assert.equal(await page.locator('[data-loans] li').count(),1)
  }finally{await svc.close()}
  const restarted=await startLab(root)
  try{
   const loans=await (await page.request.get(restarted.url+'loans')).json()
   assert.deepEqual(loans,[{loanId:1,bookId:1}])
   results.persistedCount=loans.length
  }finally{await restarted.close()}
  const before=cmd('check','--feature','FEAT-001','--file',code)
  assert.ok(before.quality.issues.some(i=>i.code==='documentation-drift'))
  // The simulated implementation replaced the catalog stub. Sync alone
  // must not authorize silently retiring that earlier source mapping.
  const retired=before.quality.removed.find(x=>x.id.startsWith('SRC-'))
  assert.ok(retired?.previousHash)
  assert.ok(before.quality.issues.some(i=>i.code==='removed-record'))
  change('product',m=>{
   m.decisions=[...m.decisions||[],{id:'DEC-LAB',name:'Replace catalog stub',status:'Accepted',at:'2026-01-01T00:00:00Z',
    key:'documentation-removal:'+retired.id,value:retired.previousHash,affectedIds:['FEAT-001'],
    rationale:'The local lab now uses the interactive implementation in lab-app.mjs.'}]
   m.features.push({id:'FEAT-002',name:'Loan history',docId:owner})
   m.requirements.push({id:'REQ-002',featureId:'FEAT-002',text:'Read earlier loans'})
   m.criteria.push({id:'AC-002',requirementId:'REQ-002',text:'No duplicate records after restart'})
   m.criteria.push({id:'AC-003',requirementId:'REQ-001',text:'A duplicate request returns 409'})
  })
  change('engineering',m=>{
   m.endpoints.push({id:'API-002',name:'History',kind:'api',method:'GET',path:'/loans',serviceId:'SVC-001',featureIds:['FEAT-002'],source:code,entityIds:['DB-001'],criterionIds:['AC-002'],executionPath:[{kind:'query',action:'read',entityId:'DB-001',label:'Read loans'}]})
   m.endpoints[0].criterionIds.push('AC-003')
   m.endpoints[0].errors='400 invalid book, 409 duplicate loan'
  })
  change('validation',m=>{
   m.cases.push({id:'TC-002',name:'No duplicate after restart',criterionIds:['AC-002','AC-003'],targetId:'API-002',relatedIds:['API-001'],kind:'integration',expected:'409 then one row after restarting the service'})
  })
  const quality=cmd('check','--feature','FEAT-002','--file',code,'--doc','.room/engineering.md').quality
  assert.equal(quality.status,'ready',JSON.stringify(quality.issues))
  const beforeProof=loadProject(room)
  const ref='assets/evidence/history.json'
  mkdirSync(join(room,'assets/evidence'),{recursive:true})
  const bytes=JSON.stringify({simulation:true,errors:results.errors,rowsAfterRestart:results.persistedCount})
  writeFileSync(join(room,ref),bytes)
  const stamp={revision:hash(readFileSync(join(root,code))).slice(0,16),at:new Date().toISOString(),environment:'local'}
  change('validation',m=>{
   m.evidence=[{id:'EV-002',targetId:'API-002',kind:'integration',ref,sha256:hash(bytes),fingerprint:beforeProof.inv.fingerprints['API-002'],...stamp}]
   m.runs=[{id:'RUN-002',caseId:'TC-002',result:'passed',evidenceIds:['EV-002'],...stamp}]
  })
  const after=loadProject(room)
  assert.equal(after.m.content.evidenceState['EV-002'],'Valid')
  assert.equal(after.m.features.length,2)
  assert.notEqual(after.inv.revision,first.inv.revision)
  assert.ok(after.delta.changed.includes('API-001'))
  after.inv.verifySource()
  persist(room,after.inv,after.m.id)
  const final=loadProject(room)
  assert.equal(final.inv.revision,after.inv.revision)
  assert.equal(final.inv.integrity.state,'Healthy')
  assert.equal(final.m.content.evidenceState['EV-002'],'Valid')
  results.finalRevision=final.inv.revision
  results.docs=quality.status
  const trace=cmd('trace','--id','DB-001').trace
  assert.ok(trace.nodes.some(n=>n.id==='FEAT-002'))
  assert.ok(trace.nodes.some(n=>n.id==='TC-002'))
 }finally{await browser.close()}
 await visitStudio(room,async(p,open)=>{
  await open('Features')
  await p.locator('[data-passport-link="FEAT-002"]').first().click()
  await p.waitForURL(/view=FeaturePassport/)
  await open('Integration&eng_tab=architecture&eng_id=API-002')
  await p.locator('[data-stack-step="query"]').first().waitFor()
  await p.setViewportSize({width:390,height:840})
  await open('Health')
  await p.locator('.hc-quality > summary').click()
  await p.locator('.hc-quality[open]').waitFor()
 })
 assert.equal(loadProject(room).inv.revision,results.finalRevision)
 console.log(JSON.stringify({...results,studio:true}))
}finally{rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
