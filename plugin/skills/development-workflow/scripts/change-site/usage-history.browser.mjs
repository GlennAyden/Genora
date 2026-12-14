// Exercise a local preview build and an isolated default export over loopback.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base=new URL(process.argv[2])
assert.equal(base.hostname,'127.0.0.1')
const browser=await chromium.launch({channel:process.env.GENORA_BROWSER||'chrome',headless:true})
const errors=[]
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(12000)
 page.on('pageerror',e=>errors.push(e.message))
 const url=prefix=>new URL(prefix+'/studio.html?view=TokenUsage&tu_tab=tasks',base).href
 await page.goto(url('shared'))
 await page.getByText('Local history excluded',{exact:true}).waitFor()
 assert.equal(await page.locator('.tu-history').count(),0)
 for(const width of [1366,390]){
  await page.setViewportSize({width,height:900})
  await page.goto(url('local'))
  await page.reload()
  const panel=page.locator('.tu-history')
  await panel.getByRole('heading',{name:'Measurement history'}).waitFor()
  assert.equal(await panel.getByRole('row').count(),6)
  await panel.getByRole('button',{name:'Show all 6 measurements'}).click()
  assert.equal(await panel.getByRole('row').count(),7)
  for(const label of ['Delta','Initial read','Reread','Resume'])assert.ok((await panel.innerText()).includes(label))
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await panel.getByRole('button',{name:'Show latest five'}).click()
  await page.getByRole('link',{name:'Sources',exact:true}).click()
  await page.getByRole('link',{name:'Tasks',exact:true}).click()
  await panel.waitFor()
 }
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({widths:[1366,390],history:6,expanded:true,staticExcluded:true,errors}))
}finally{await browser.close()}
