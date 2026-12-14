import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const base=new URL(process.argv[2])
assert.equal(base.hostname,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[]
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 async function check(name,run){
  try{await run()}catch(e){errors.push(name+': '+e.message.slice(0,340))}
 }
 for(const width of [1366,390]){
  await page.setViewportSize({width,height:890})
  const go=async view=>page.goto(new URL('internal/studio.html?view='+view,base).href)
  await check('Profile '+width,async()=>{
  await go('Documents')
  const panel=page.locator('.ep-panel')
  await panel.locator('summary').first().click()
  const list=page.getByRole('group',{name:'Documents to export'})
  await list.getByRole('checkbox',{name:/Private fixture/}).check()
  await panel.getByText(/Resolve blocking findings/).waitFor()
  assert.equal(await panel.getByRole('button',{name:'Download plan'}).count(),0)
  await list.getByRole('checkbox',{name:/Private fixture/}).uncheck()
  await list.getByRole('checkbox',{name:/Public guide/}).check()
  await panel.getByRole('checkbox',{name:/approve this PNG/}).check()
  await panel.getByRole('checkbox',{name:/reviewed this link/}).check()
  const [file]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'Download plan'}).click()])
  const plan=JSON.parse(readFileSync(await file.path(),'utf8'))
  assert.equal(plan.documents.length,1)
  assert.equal(plan.assets.length,1)
  assert.equal(plan.links.length,1)
  await panel.getByRole('radio',{name:'Internal'}).check()
  await panel.getByText(/Full internal build/).waitFor()
  })
  for(const view of ['Health','Validation','Assets']){
   await check(view+' '+width,async()=>{
   await go(view)
   await page.locator('details.ep-summary summary').click()
   await page.getByText('Review export plan →',{exact:true}).click()
   await page.locator('.ep-panel[open] .ep-form').waitFor()
   })
  }
  await check('Technical '+width,async()=>{
  await go('Technical&point=36')
  await page.locator('.te-supply summary').click()
  await page.locator('.te-supply').getByText('Lockfile SHA-256').waitFor()
  })
  await check('Reader '+width,async()=>{
  await page.goto(new URL('public/index.html',base).href)
  await page.locator('#doc-list a').first().waitFor({state:'attached'})
  assert.equal(await page.locator('a[href^="studio.html"]').count(),0)
  assert.equal(await page.locator('article img').count(),1)
  await page.locator('article img').evaluate(img=>img.decode())
  assert.equal(await page.locator('article a').filter({hasText:'Reviewed website'}).getAttribute('href'),'https://example.invalid/guide')
  if(width===390)await page.locator('#browse').click()
  await page.locator('#doc-list a').first().waitFor()
  await page.locator('#search').fill('Public guide')
  await page.locator('#results a').first().waitFor()
  })
  checks.push(width)
 }
 console.log(JSON.stringify({widths:checks,errors}))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
