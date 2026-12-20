// Run against a disposable static export (full and seven) on loopback only.
import assert from 'node:assert/strict'
import {runBrowserSuite,overviewLinks} from './browser-suite.mjs'

await runBrowserSuite('routing',async({p,ctx,step,base,params,tick,go,check,l,click})=>{
 await check('Review aliases and current producers',async()=>{
  await go('Overview')
  assert.equal(await l('a[href*="issues="]').count(),0)
  // Test the stale source and a fresh finding separately. Never upgrade the source fixture.
  const review=await p.evaluate(()=>JSON.parse(document.getElementById('data').textContent).review)
  if(review.saved?.revision!==review.revision){
   assert.ok((await overviewLinks(p,'a[href*="rv_status=needs-review"]')).length>0)
   await p.evaluate(({id,revision})=>{
    const checks={'E08-01':{note:'Synthetic routing check',state:'Perlu perbaikan',revision}}
    localStorage.setItem('gw-review:'+id+':'+revision,JSON.stringify({schema:1,project:id,revision,checks}))
   },review)
   await go('Overview')
  }
  assert.ok((await overviewLinks(p,'a[href*="rv_status=needs-changes"]')).length>=2)
  if(review.saved?.revision!==review.revision)await p.evaluate(({id,revision})=>localStorage.removeItem('gw-review:'+id+':'+revision),review)
  await go('Review&domain=Engineering&issues=1')
  await p.waitForURL(/rv_status=needs-changes/)
  assert.equal(params().get('domain'),'Engineering')
 })
 for(const slug of ['FeaturePassport','Paspor'])await check('List '+slug,async()=>{
  await go(slug+'&point=08&ft_focus=FEAT-001')
  assert.equal(params().get('view'),'Features')
  await click('a[href*="feature=FEAT-001"][href*="#dependencies"]')
  await l('#dependencies').waitFor()
  assert.equal(params().get('view'),'FeaturePassport')
  await p.goBack();await l('.quality-origin').waitFor()
  assert.equal(params().get('point'),'08')
  assert.equal(params().get('view'),'Features')
 })
 for(const url of ['Changes&change=old-id','FeaturePassport&feature=old-id','Design&screen=old-id','Testing#case-old-id','Review&rv_check=old-id','old-id'])await check('Recovery '+url,async()=>{
  await go(url)
  const notice=l('[role=status]').filter({hasText:'old-id'}).first()
  await notice.locator('a').first().click()
  await l('#studio-content').waitFor()
  assert.ok(!p.url().includes('old-id'))
 })
 await check('Legacy change package',async()=>{
  await go('Perubahan','seven')
  assert.equal(params().get('view'),'Changes')
  await p.getByText('7 documents',{exact:true}).first().waitFor()
 })
 if(step>=2){
  await check('History restores the quick view control and forward content',async()=>{
   await go('Features')
   await click('.ft-entry button[aria-expanded]')
   await p.locator('#menu').getByText('Health',{exact:true}).press('Enter')
   await tick()
   await p.goBack()
   await l('.ft-entry button[aria-expanded=true]:focus').waitFor()
   await p.goForward()
   await l('#studio-content:focus, #studio-content :focus').first().waitFor()
   assert.equal(params().get('view'),'Health')
  })
  await check('Valid zero and unknown filters',async()=>{
   await go('Delivery')
   await click('a[href*="task_status=Done"]')
   await p.getByText('No completed tasks.',{exact:true}).waitFor()
   assert.equal(await l('select[aria-label=Status] option:checked').innerText(),'Done')
   await go('Tasks&task_status=missing')
   assert.match(await l('select[aria-label=Status] option:checked').innerText(),/Unavailable/)
  })
  await check('Explore origin remains visible at 320px',async()=>{
   await p.setViewportSize({width:320,height:740})
   await go('Features&point=08&explore_q=dependencies')
   assert.match(await l('.quality-origin').innerText(),/Features & Assets/)
   assert.ok(await l('.ui-topic').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().height<=n.parentElement.clientHeight))
   await click('.quality-origin a')
   assert.equal(params().get('explore_q'),'dependencies')
   assert.equal(params().get('explore_focus'),'08')
  })
  await p.setViewportSize({width:1440,height:900})
 }
 if(step>=3){
  await check('Real sidebar and breadcrumb links, menu expansion stays local',async()=>{
   await go('Overview')
   const engineering=l('#menu a[href="?view=Engineering"]')
   const next=ctx.waitForEvent('page')
   await engineering.click({modifiers:['ControlOrMeta']})
   const tab=await next
   await tab.locator('#menu a[aria-current][href="?view=Engineering"]').waitFor()
   assert.equal(params().get('view'),'Overview')
   await tab.close()
   await click('#menu button[aria-label="Engineering menu"]')
   assert.equal(params().get('view'),'Overview')
   await click('#menu a[href="?view=Integration"]')
   await click('.crumbs a[href="?view=Engineering"]')
   assert.equal(params().get('view'),'Engineering')
  })
  for(const [q,views] of [['SCR-001',['ScreenMap','Design','Prototype']],['Canvas',['Wireflow','Sitemap','UserFlow']]]){
   await check('Search '+q,async()=>{
    await go('Overview')
    await p.keyboard.press('Control+k')
    const input=l('.jump input')
    await input.fill(q)
    await l('#jump-2').waitFor()
    const urls=await l('#jump-options a').evaluateAll(nodes=>nodes.map(n=>new URL(n.href).searchParams.get('view')))
    for(const view of views)assert.ok(urls.includes(view),view)
    await input.press('Enter')
    await p.waitForURL('**/*view='+views[0]+'*')
    await l('#studio-content').waitFor()
    if(q==='SCR-001')assert.equal(params().get('screen'),q)
   })
  }
 }
 if(step>=4){
  await check('Library and scoped reader return',async()=>{
   await go('Documents&doc_domain=Engineering')
   const doc=l('a[data-doc-id]').first()
   await doc.waitFor()
   const id=await doc.getAttribute('data-doc-id')
   await doc.click()
   await l('#back-results[href*="doc_focus="]').waitFor()
   assert.match(await l('#back-results').innerText(),/Back to results/)
   assert.equal(await l('gw-nav a[data-tab=Dokumen]').getAttribute('href'),'studio.html?view=Documents')
   await click('#back-results')
   await l('a[data-doc-id]:focus').waitFor()
   assert.equal(await l('a[data-doc-id]:focus').getAttribute('data-doc-id'),id)
   assert.equal(params().get('doc_domain'),'Engineering')
   await l('a[data-doc-id]:focus').click()
   await click('gw-nav a[data-tab=Dokumen]')
   assert.equal(params().get('doc_domain'),null)
  })
  await check('Mobile select, cancel and repeat selection',async()=>{
   await p.setViewportSize({width:390,height:844})
   await go('Overview')
   const trigger='button[aria-label="Navigation menu"]'
   await click(trigger)
   await p.keyboard.press('Escape')
   await l(trigger+':focus').waitFor()
   for(const mode of ['Engineering','Integration','Integration']){
    await click(trigger)
    await click('#menu a[href="?view='+mode+'"]')
    await l('#studio-content h1:focus').waitFor()
    assert.equal(params().get('view'),mode)
    assert.equal(await l('#studio-content').evaluate(e=>e.inert),false)
   }
   await p.setViewportSize({width:1440,height:900})
  })
 }
 if(step>=5){
  for(const domain of ['Product','Experience','Engineering','Delivery','Validation','Operations']){
   await check('Scoped review and Back from '+domain,async()=>{
    await go(domain)
    const a=l('a[href*="view=Review&domain='+domain+'"]').filter({hasText:/Review this domain/}).first()
    await a.click()
    await l('#review-list').waitFor({state:'attached'})
    assert.equal(params().get('domain'),domain)
    assert.equal(params().get('view'),'Review')
    await l('#menu a[aria-current][href="?view=Review"]').waitFor()
    await p.goBack()
    await a.waitFor()
    assert.equal(params().get('view'),domain)
   })
  }
  for(const [name,url,target] of [
   ['Review bookmark','review.html?domain=Engineering#review-list','Review'],
   ['Release bookmark','studio.html?view=Tugas#releases','Releases'],
   ['Canvas bookmark','studio.html?view=Kanvas','Wireflow'],
   ['Documents bookmark','studio.html?view=Dokumen','Documents']
  ])await check(name,async()=>{
   await p.goto(base+'/seven/'+url,{waitUntil:'commit'})
   await p.waitForURL(u=>u.searchParams.get('view')===target)
   await l('#studio-content').waitFor()
   assert.equal(new URL(p.url()).hash,new URL(url,base).hash)
   if(target==='Review')assert.equal(params().get('domain'),'Engineering')
  })
  for(const id of ['EVD-001','EVD-002','EVD-003'])await check('Evidence '+id,async()=>{
   await go('Testing#proof-'+id)
   await l('[data-evidence-id="'+id+'"]:focus').waitFor()
  })
  await check('Explore points are unique and address the feature list',async()=>{
   await go('Explore')
   const hrefs=await l('a[data-point][href*="point="]').evaluateAll(a=>a.map(x=>x.href))
   const points=hrefs.map(h=>new URL(h).searchParams.get('point'))
   assert.equal(new Set(points).size,36)
   for(const href of hrefs){
    const url=new URL(href)
    if(['07','08','09'].includes(url.searchParams.get('point')))assert.equal(url.searchParams.get('view'),'Features')
   }
  })
  await check('Native shell links on all six domains',async()=>{
   for(const view of ['Overview','Product','Experience','Engineering','Delivery','Validation','Operations','Review','Explore']){
    await go(view)
    const links=await l('#menu a').evaluateAll(nodes=>nodes.map(n=>n.href))
    assert.equal(links.length,new Set(links).size)
    assert.ok(links.length>=13)
    assert.equal(await l('#menu a[aria-current=page]').count(),1)
    assert.equal(await l('a[href*="review.html"],a[href*="issues=1"]').count(),0)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
  })
 }
})
