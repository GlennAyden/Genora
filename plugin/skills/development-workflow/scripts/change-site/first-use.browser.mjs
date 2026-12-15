// Run from a prepared generator. Only temporary projects are created.
import {recordedChecks,importJourney} from './import-status.browser.mjs'
import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {join,dirname} from 'node:path'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'

const dir=import.meta.dirname
const browser=await chromium.launch({channel:process.env.GENORA_BROWSER||'chrome',headless:true})
const tmp=realpathSync(mkdtempSync(join(tmpdir(),'genora-first-')))
const errors=[],journeys=[]
const cli=(...args)=>execFileSync(process.execPath,['open.mjs',...args],{cwd:dir,windowsHide:true,encoding:'utf8',timeout:90000}).trim()
async function visit(source,label,action,readOnly=true){
 const child=spawn(process.execPath,['open.mjs',source,...(readOnly?['--read-only']:[]),'--port','0'],{cwd:dir,windowsHide:true,stdio:['ignore','pipe','inherit']})
 const timeout=setTimeout(()=>child.kill(),125000)
 const page=await browser.newPage()
 page.setDefaultTimeout(30000)
 page.on('pageerror',err=>errors.push(err.message))
 try{
  for await(const line of createInterface({input:child.stdout})){
   if(!line.startsWith('Genora Studio http://127.0.0.1:'))continue
   const url=line.split(' ').at(-1)
   await page.route('**/*',r=>{
    const u=r.request().url()
    if(u.startsWith(url)||!/^https?:/.test(u))return r.continue()
    errors.push('Non-local request');return r.abort()
   })
   const open=view=>page.goto(url+'?view='+view)
   await open('Overview')
   await page.locator('.ov').waitFor()
   for(const method of ['GET','HEAD']){
    const icon=await page.request.fetch(new URL('/favicon.ico',url).href,{method})
    assert.equal(icon.status(),204)
    assert.equal((await icon.body()).length,0)
   }
   assert.equal((await page.request.get(new URL('/missing-preview-file.ico',url).href)).status(),404)
   try{await action(page,open)}catch(error){errors.push(label+' '+error.message);return}
   journeys.push(label)
   return
  }
  throw Error('Preview unavailable: '+label)
 }finally{
  clearTimeout(timeout)
  await page.close()
  if(child.exitCode===null&&child.signalCode===null){const closed=once(child,'exit');child.kill();await closed}
 }
}
try{
 const room=join(tmp,'.room')
 assert.equal(cli('init',room,'A new project','--capabilities','web,api'),room)
 const file=join(room,'product.md')
 await visit(room,'new project',async (p,open)=>{
  const next=p.locator('.ov-continue')
  assert.match(await next.innerText(),/Open Product/)
  await p.locator('.ov-more > summary').click()
  await p.locator('.ov-metrics').waitFor()
  await next.click()
  await p.locator('#pb-help > summary').click()
  await p.locator('#pb-help .dh-content').waitFor()
  const brief='# Product\n\nReaders need a receipt for each loan.\n'
  writeFileSync(file,brief)
  await open('Overview')
  await p.getByRole('heading',{name:'Map your first feature'}).waitFor()
  await next.click()
  await p.locator('#pb-help .dh-content').waitFor()
  writeFileSync(file,brief+'\n~~~genora-data\n{"features":[{"id":"FEAT-001","name":"Borrow a book"}]}\n~~~\n')
  await open('Overview')
  await p.getByRole('heading',{name:'Define a requirement'}).waitFor()
  await next.click()
  await p.waitForURL(/view=Requirements/)
  await open('Features')
  await p.locator('[data-passport-link="FEAT-001"]').first().click()
  await p.waitForURL(/view=FeaturePassport/)
 })
 assert.ok(!existsSync(join(room,'.genora')))
 for(const profile of ['web','api']){
  const dest=join(tmp,profile)
  const root=cli('example',dest,'--profile',profile)
  assert.equal(root,join(dest,'.room'))
  const audit=JSON.parse(cli('content','audit',root,'--compact'))
  assert.equal(audit.counts.features,1)
  assert.equal(audit.counts.screens||0,profile==='web'?2:0)
  assert.equal(audit.counts.cases,1)
  assert.equal(audit.counts.runs||0,0)
  assert.match(cli('content','lookup',root,'FEAT-001'),/Pinjam buku/)
  await visit(root,profile,async(p,open)=>{
   await recordedChecks(p,open)
   await open('Changes')
   const change=p.locator('a[data-change="CHG-001"]').first()
   await change.click()
   await p.locator('.ch-page').waitFor()
   await open('Features')
   await p.locator('[data-passport-link="FEAT-001"]').first().click()
   await p.waitForURL(/view=FeaturePassport/)
  })
  assert.ok(!existsSync(join(root,'.genora')))
 }
 const demo=join(dir,'demo'),model=join(demo,'studio.json'),before=readFileSync(model)
 await visit(demo,'legacy',async(p,open)=>{
  assert.equal(await p.locator('.ov-start').count(),0)
  await open('Features')
  await p.getByText(/Suggested mappings/).first().waitFor()
 })
 assert.deepEqual(readFileSync(model),before)
 await importJourney({tmp,cli,visit})
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({journeys,errors}))
}finally{
 await browser.close()
 if(dirname(tmp)===realpathSync(tmpdir()))rmSync(tmp,{recursive:true,force:true,maxRetries:3})
}
