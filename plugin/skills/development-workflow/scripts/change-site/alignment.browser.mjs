// Run against an isolated Studio export served over loopback.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base=new URL(process.argv[2])
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))
const browser=await chromium.launch({channel:process.env.GENORA_BROWSER||'chrome',headless:true})
try{
 const page=await browser.newPage()
 const errors=[],requests=[]
 page.setDefaultTimeout(12000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.origin!==base.origin||req.method()!=='GET')return r.abort()
  if(/standard-\d+-platform\.json$/.test(url.pathname)){
   requests.push(url.pathname)
   if(requests.length===1)return r.fulfill({status:503,body:'offline'})
  }
  await r.continue()
 })
 await page.goto(new URL('studio.html?view=Review',base).href)
 await page.getByRole('button',{name:'Guidelines',exact:true}).click()
 const panel=page.getByRole('dialog',{name:'Project guidelines'})
 const topic=panel.getByLabel('Standard topic')
 for(const [id,label] of [['05','Layar dan aset untuk beberapa target'],['07','Kode per target']]){
  await topic.selectOption(id)
  const control=panel.getByText('Platform guidance',{exact:true})
  await control.waitFor()
  assert.equal(requests.length,id==='05'?0:2)
  await control.click()
  if(id==='05')await panel.getByRole('button',{name:'Retry'}).click()
  await panel.getByText(label,{exact:true}).waitFor()
  assert.ok(requests.at(-1).endsWith('standard-'+id+'-platform.json'))
 }
 await topic.selectOption('01')
 assert.equal(await panel.getByText('Platform guidance').count(),0)
 await page.keyboard.press('Escape')
 await panel.waitFor({state:'hidden'})
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({requests,retry:true,close:true,errors}))
}finally{await browser.close()}
