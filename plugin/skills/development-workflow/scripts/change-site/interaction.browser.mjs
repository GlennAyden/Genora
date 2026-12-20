// Run against a disposable static export (full, seven and demo) on loopback only.
import assert from 'node:assert/strict'
import {runBrowserSuite,overviewLinks} from './browser-suite.mjs'

await runBrowserSuite('interaction',async({p,ctx,step,base,params,tick,go,check,l,click})=>{
 const waitFor=async(fn,arg)=>p.waitForFunction(fn,arg)
 if(+step>=1){
 const review='Review&domain=Engineering&rv_q=E07-01'
 const field='.audit article textarea:visible'
 async function download(){
  const [dl]=await Promise.all([p.waitForEvent('download'),click('.audit .export')])
  assert.equal(dl.suggestedFilename(),'review.json')
  const {readFileSync}=await import('node:fs')
  return JSON.parse(readFileSync(await dl.path(),'utf8'))
 }
 await check('Filtered draft, rejected import and cross-tab dashboard',async()=>{
  await go('Overview')
  const t=await ctx.newPage()
  try{
   await t.goto(base+'/full/studio.html?view='+review)
   await t.locator(field).first().fill('Evidence A')
   await t.locator('.audit article select').first().selectOption({label:'Passed'})
   await waitFor(()=>[...document.querySelectorAll('.ov-domain')].some(a=>a.innerText.includes('Engineering')&&a.innerText.includes('1 / 150')))
   await go(review)
   await l(field).first().fill('Evidence B')
   const raw=await download()
   assert.equal(raw.checks['E07-01'].note,'Evidence B')
   assert.ok(Object.keys(raw.checks).length>1)
   assert.match(await l('#rv-export-info').innerText(),new RegExp(Object.keys(raw.checks).length+' project entries'))
   await l('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{bad')})
   await p.getByText(/Import rejected/).first().waitFor()
   assert.equal(await l(field).first().inputValue(),'Evidence B')
  }finally{await t.close()}
 })
 await check('Unresolved export identifies the local draft',async()=>{
  await go(review)
  const t=await ctx.newPage()
  try{
   await t.goto(p.url())
   await t.locator(field).first().waitFor()
   await l(field).first().focus()
   await t.locator(field).first().fill('Other tab')
   await p.getByRole('button',{name:'Export my draft',exact:true}).first().waitFor()
   assert.equal((await download()).checks['E07-01'].note,'Evidence B')
   await click('.rv-conflict')
   await click('.rv-diff button:text-is("Use saved version")')
   await l('.rv-panel').waitFor({state:'detached'})
   const merged=await download()
   assert.equal(merged.checks['E07-01'].note,'Other tab')
   await l('#file').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(merged))})
   await l('.rv-panel button:text-is("Replace draft")').waitFor()
   await click('.rv-panel button:text-is("Cancel")')
   await p.reload()
   await l(field).first().waitFor()
   assert.equal(await l(field).first().inputValue(),'Other tab')
  }finally{await t.close()}
 })
 }
 if(+step>=2){
 await check('Inspector restores Catalog and general registry still works',async()=>{
  await go('Catalog&cat_q=pinjam&cat_tab=components&cat_id=CMP-001')
  await click('#xp-detail a[href*="Relationships"]')
  await l('.rg-inspector a[href*="view=Catalog"]').waitFor()
  await p.keyboard.press('Escape')
  await l('#xp-detail a[href*="Relationships"]:focus').waitFor()
  assert.equal(params().get('cat_q'),'pinjam')
  await go('Relationships&id=CMP-001')
  await click('.rg-inspector button[aria-label="Close inspector"]')
  await p.waitForURL(/view=Relationships$/)
 })
 await check('History closes nested search before restoring task focus',async()=>{
  await go('Tasks')
  await click('a[href*="&task="]')
  await l('.tk-panel[open]').waitFor()
  await p.keyboard.press('Control+k')
  await l('.jump input').waitFor()
  await p.goBack()
  await l('a[href*="&task="]:focus').waitFor()
  assert.equal(await l('dialog[open]').count(),0)
  await p.goForward()
  await l('.tk-panel[open]').waitFor()
  await p.keyboard.press('Escape')
  await l('a[href*="&task="]:focus').waitFor()
 })
 await check('Coverage alerts land on their own cells',async()=>{
  await go('Overview')
  const urls=await overviewLinks(p,'.ov-alert[href*="tc_kind="]')
  assert.ok(new Set(urls).size>=4)
  for(const url of new Set(urls)){
   await p.goto(url)
   const cell=l('#matrix [aria-current=true][data-kind]')
   await cell.waitFor()
   assert.equal(await cell.getAttribute('data-kind'),params().get('tc_kind'))
   assert.equal(await cell.evaluate(n=>n.closest('[data-feature-id]').dataset.featureId),params().get('tc_feature'))
  }
  await click('#matrix button:text-is("Clear filters")')
  assert.equal(params().has('tc_kind'),false)
  await go('Testing#coverage')
  await l('#matrix').waitFor()
 })
 }
 if(+step>=3){
 await check('Quick jump exposes a partial index and retries without losing input',async()=>{
  await p.route('**/assets/documents.js',r=>r.abort(),{times:1})
  await go('Overview')
  await p.keyboard.press('Control+k')
  await l('.jump input').fill('FEAT-001')
  await l('.jump .index-warning').waitFor()
  assert.equal(await l('#jump-options a').count(),1)
  await click('.jump .index-warning button')
  await l('#jump-4').waitFor()
  assert.equal(await l('.jump input').inputValue(),'FEAT-001')
  assert.equal(await l('.jump .index-warning').count(),0)
  await l('.jump input').fill('pinjam')
  await l('.jump-group').first().waitFor()
  await l('.jump input').fill('SCR-001')
  const links=await l('#jump-options a').allInnerTexts()
  assert.equal(links.length,3)
  assert.ok(links.every(t=>t.includes('SCR-001')))
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await p.waitForURL(/view=Design.*SCR-001/)
 })
 await check('Documents and jump share recovery, including search state',async()=>{
  await p.route('**/assets/documents.js',r=>r.abort(),{times:1})
  await go('Documents')
  await l('.index-warning').waitFor()
  await l('.dl-page input[type=search]').fill('Product')
  await p.keyboard.press('Control+k')
  await click('.jump .index-warning button')
  await l('.dl-page .index-warning').waitFor({state:'detached'})
  await p.keyboard.press('Escape')
  assert.equal(await l('.dl-page input[type=search]').inputValue(),'Product')
 })
 }
 if(+step>=4){
 for(const view of ['Features','Changes','Documents','Health','Requirements','ScreenMap','Catalog','Assets','Integration','Tasks','Releases','Review','Explore','TokenUsage','Relationships','Technical','Memory']){
  await check('Reset retains keyboard focus · '+view,async()=>{
   await go(view)
   const field=l('#studio-content input[type=search]:visible').first()
   await field.fill('zz-no-such')
   const reset=p.getByRole('button',{name:/^(Clear|Reset)( all)?( filters| search| query| results)?$/i}).last()
   await reset.press('Enter')
   await waitFor(()=>document.activeElement.matches('#studio-content input[type=search]')&&!document.activeElement.value)
   if(view==='Health')assert.ok(await field.evaluate(el=>el===document.activeElement))
  })
 }
 await check('Usage default and extra filters preserve grid',async()=>{
  await go('Assets&point=11&as_screen=stale&as_layout=grid','demo')
  await click('.xp-applied button:text-is("Clear filters")')
  assert.match(await l('.xp-applied').innerText(),/Default/)
  await click('.xp-applied button')
  await click('.xp-applied button:text-is("Restore view defaults")')
  assert.match(await l('.xp-applied').innerText(),/Mapped usage/)
  assert.equal(params().get('as_layout'),'grid')
 })
 await check('Counts use singular and plural',async()=>{
  await go('Review&domain=Engineering&rv_q=E07-01')
  assert.equal(await l('.rv-scope strong').first().innerText(),'1 check')
  await l('[aria-label="Search checks"]').fill('zz-no-such')
  assert.equal(await l('.rv-scope strong').first().innerText(),'0 checks')
  await l('[aria-label="Search checks"]').fill('')
  assert.equal(await l('.rv-scope strong').first().innerText(),'150 checks')
 })
 }
 if(+step>=5){
 for(const folder of ['seven','fresh','multi','sparse']){
  await check('Review and search compatibility · '+folder,async()=>{
   await go('Review',folder)
   await l('#review-list').waitFor({state:'attached'})
   await p.keyboard.press('Control+k')
   await l('.jump input').fill('Overview')
   await l('#jump-0').waitFor()
   await p.keyboard.press('Escape')
   assert.equal(params().get('view'),'Review')
   await go('Testing#coverage',folder)
   await l('#studio-content').waitFor()
   assert.ok(await l('#studio-content').innerText())
  })
 }
 await check('Mobile recovery and keyboard return',async()=>{
  await p.setViewportSize({width:390,height:844})
  await go('Features')
  await l('#studio-content input[type=search]').first().fill('zz-no-such')
  await click('.ui-empty button')
  await waitFor(()=>document.activeElement.matches('input[type=search]'))
  await p.keyboard.press('Control+k')
  await l('.jump input').fill('pinjam')
  await l('.jump-group').first().waitFor()
  assert.ok(await l('.jump').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  await p.keyboard.press('Escape')
  assert.ok(await p.evaluate(()=>document.activeElement.matches('#studio-content input[type=search]')))
 })
 await check('Document ID copy reports success or recovery truthfully',async()=>{
  await go('Documents')
  await click('summary[aria-label^="Details for"]')
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{window.copied=v}}}))
  await click('details[open] button:text-is("Copy ID")')
  assert.match(await p.evaluate(()=>window.copied),/^DOC-/)
  await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new Error('denied')}})
  await click('details[open] button:text-is("Copy ID")')
  assert.match(await l('details[open] [role=status]').first().innerText(),/Select the ID/)
 })
 }
})
