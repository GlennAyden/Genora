// Only ever mutate a new temporary project. Serve it with the real loopback adapter.
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {init,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {inspectIndex,persist} from './content-index.mjs'

const parent=mkdtempSync(join(tmpdir(),'genora-browser-')),root=join(parent,'.room')
const browser=await chromium.launch({channel:process.env.GENORA_BROWSER||'chrome',headless:true})
const errors=[]
async function visit(readOnly,action){
 const child=spawn(process.execPath,['open.mjs',root,'--port','0',...readOnly?['--read-only']:[]],{cwd:import.meta.dirname,stdio:['ignore','pipe','inherit'],windowsHide:true})
 const page=await browser.newPage()
 page.setDefaultTimeout(18000)
 page.on('pageerror',e=>errors.push(e.message))
 const timer=setTimeout(()=>child.kill(),60000)
 try{
  for await(const line of createInterface({input:child.stdout})){
   if(!line.startsWith('Genora Studio http://127.0.0.1:'))continue
   const url=line.split(' ').at(-1)+'studio.html?view=Health'
   await page.goto(url)
   const panel=page.locator('.hc-integrity')
   await panel.locator('summary').click()
   await action(page,panel)
   return
  }
  throw Error('Local preview unavailable')
 }finally{
  clearTimeout(timer)
  await page.close()
  if(child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done}
 }
}
try{
 init(root,'Integrity',['web'])
 const p=project(root),v=inventory(p,p.render())
 persist(root,v,v.project)
 const file=join(root,'.genora','relations.json'),bytes=readFileSync(file)
 writeFileSync(file,'{')
 await visit(true,async(page,panel)=>{
  assert.match(await panel.innerText(),/Corrupted/)
  assert.equal(await panel.getByRole('button').count(),0)
 })
 await visit(false,async(page,panel)=>{
  const click=name=>panel.getByRole('button',{name,exact:true}).click()
  await click('Preview repair')
  await click('Cancel')
  assert.equal(readFileSync(file,'utf8'),'{')
  await click('Preview repair')
  const response=page.waitForResponse(r=>r.url().endsWith('/_gw/selection')&&r.request().postData()?.includes('confirm'))
  await click('Confirm repair')
  assert.equal((await (await response).json()).filesWritten,1)
  assert.deepEqual(readFileSync(file),bytes)
  await page.locator('.hc-integrity summary').filter({hasText:'Healthy'}).waitFor()
 })
 assert.equal(inspectIndex(root,v).report.state,'Healthy')
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({readOnly:true,cancel:true,confirmed:true,refreshed:true,byteParity:true,errors}))
}finally{
 await browser.close()
 rmSync(parent,{recursive:true,force:true})
}
