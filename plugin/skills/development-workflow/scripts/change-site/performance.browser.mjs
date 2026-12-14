// node performance.browser.mjs <loopback root> <results> <stage> [local preview]
import assert from 'node:assert/strict'
import {runBrowserSuite} from './browser-suite.mjs'
const preview=process.argv[5]
await runBrowserSuite('performance',async({p,l,step,base,go,tick,check})=>{
 const open=async(view,folder='large')=>{
  await go(view,folder)
  await l('#studio-content[aria-busy=false]').waitFor()
  await tick()
 }
 const requests=()=>p.evaluate(()=>performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname))
 await check('Core without detail or graph modules',async()=>{
  await open('Overview')
  assert.equal(await l('h1').first().count(),1)
  const initial=await p.evaluate(()=>JSON.parse(document.querySelector('#data').textContent))
  assert.ok(initial.studioDetails.registry&&initial.studioDetails.passports)
  assert.ok(!initial.content.registry)
  assert.ok(!(await requests()).some(x=>x.includes('/detail-')))
  const bytes=await p.evaluate(()=>performance.getEntriesByType('resource').filter(x=>x.name.endsWith('.js')).reduce((a,b)=>a+b.decodedBodySize,0))
  assert.ok(bytes<1000000,'startup JS '+bytes)
  await p.keyboard.press('Control+k');await l('.jump input').first().waitFor()
  assert.equal((await requests()).filter(x=>x.includes('/detail-')).length,1)
  await p.keyboard.press('Escape')
  await l('#menu a').filter({hasText:/^Features$/}).first().click()
  await l('.ft-table tbody tr').first().waitFor()
  assert.equal((await requests()).filter(x=>x.includes('/detail-')).length,2)
 })
 await check('Direct link and graph',async()=>{
  await open('Relationships&id=API-001')
  await l('h1').first().waitFor()
  await open('Sitemap','full');await l('.react-flow__node').first().waitFor()
 })
 await check('Legacy aliases and small model',async()=>{
  await open('Perubahan','seven')
  assert.equal(await l('h1').first().innerText(),'Changes')
  assert.ok(!(await requests()).some(x=>x.includes('/detail-')))
 })
 if(preview)await check('Private data and static revalidation',async()=>{
  const html=await p.request.get(preview+'studio.html')
  assert.equal(html.headers()['cache-control'],'no-store')
  const css=await p.request.get(preview+'assets/studio.css')
  assert.ok(css.headers().etag)
  const again=await p.request.get(preview+'assets/studio.css',{headers:{'If-None-Match':css.headers().etag}})
  assert.equal(again.status(),304)
 })

 if(+step>=2){
  await check('Review mounts expanded groups and keeps drafts',async()=>{
   await open('Review','full')
   const groups=l('.rv-group')
   await groups.first().waitFor()
   assert.equal(await l('.rv-group:not([open]) article').count(),0)
   const note=l('.rv-group textarea').first()
   await note.fill('Temporary review')
   await p.getByRole('button',{name:'Collapse all'}).click()
   await note.waitFor({state:'detached'})
   await p.getByRole('button',{name:'Expand all'}).click()
   assert.equal(await l('.rv-group article').count(),await p.evaluate(()=>JSON.parse(document.querySelector('#data').textContent).review.groups.flat().length))
   assert.equal(await note.inputValue(),'Temporary review')
   await open('Review&rv_check=E07-01','full')
   await l('#rv-E07-01').first().waitFor()
  })
  await check('Reader and diagram controls',async()=>{
   await p.goto(base+'/full/doc-8.html')
   const text=l('.diagram-text summary').first()
   await text.press('Enter')
   assert.equal(await l('.diagram-text li').count(),3)
   await l('[data-action=in]').first().click()
  })
 }
 if(+step>=2)for(const [route,selector] of [['Features','.ft-entry'],['Tasks','.dl-list [data-task]']]){
  await check(route+' expands in keyboard order',async()=>{
   await open(route)
   if(route==='Tasks'){await l('.dl-tabs a').filter({hasText:'List'}).click();await l('.dl-list').waitFor()}
   const more=l('button.result-more').first()
   await more.waitFor()
   assert.equal(await l(selector).count(),40)
   await more.press('Enter');await tick()
   assert.equal(await l(selector).count(),80)
   assert.ok(await p.evaluate(()=>!!document.activeElement.closest('tr,li,[data-task],.ft-entry')))
  })
 }


 if(+step>=3)await check('Progressive search, keyboard wrap and exact ID',async()=>{
  await open('Features')
  await p.keyboard.press('Control+k')
  const field=l('.jump input'),rows=l('.jump [role=option]')
  await l('.jump .result-more').waitFor()
  assert.equal(await rows.count(),40)
  await l('.jump .result-more').click();await tick()
  assert.equal(await rows.count(),80)
  assert.equal(await field.getAttribute('aria-activedescendant'),'jump-40')
  await field.press('ArrowUp');await tick()
  assert.equal(await field.getAttribute('aria-activedescendant'),'jump-39')
  const last=await p.evaluate(()=>JSON.parse(document.querySelector('#data').textContent).content.features.at(-1).id)
  await field.fill(last);await tick()
  assert.ok((await rows.first().getAttribute('href')).includes(last))
  await field.fill('');await field.press('ArrowUp');await tick()
  assert.equal(await rows.count(),+(await rows.first().getAttribute('aria-setsize')))
  await field.press('Escape')
 })


 if(+step>=4){
  if(preview)await check('Private preview cache stays private',async()=>{
   assert.equal((await p.request.get(preview+'live-pixels.json')).status(),404)
   assert.equal((await p.request.get(base+'/full/live-pixels.json')).status(),404)
  })
  await check('Repeated navigation and dialog retention after GC',async()=>{
   await open('Features')
   const cdp=await p.context().newCDPSession(p)
   const samples=[]
   try{
    for(let i=1;i<=55;i++){
     await p.keyboard.press('Control+k')
     await l('.jump input').fill('feature')
     await p.keyboard.press('Escape')
     await l('.jump').waitFor({state:'detached'})
     if(i%5===0){
      for(const name of ['Overview','Features']){
       await l('#menu a').filter({hasText:new RegExp('^'+name+'$')}).first().click()
       await l('#studio-content[aria-busy=false]').waitFor()
       await tick()
      }
      await cdp.send('HeapProfiler.collectGarbage')
      const {usedSize}=await cdp.send('Runtime.getHeapUsage')
      samples.push({i,usedSize,...await cdp.send('Memory.getDOMCounters')})
     }
    }
    console.log('memory',JSON.stringify(samples))
    const start=samples[1],end=samples.at(-1)
    assert.ok(end.nodes-start.nodes<400&&end.jsEventListeners-start.jsEventListeners<80&&end.usedSize-start.usedSize<4000000,'Check retained nodes, handlers, or heap')
   }finally{await cdp.detach()}
  })
 }


 if(+step>=5){
  await check('Details recover from one failed request',async()=>{
   const pattern='**/assets/detail-*.json'
   await p.route(pattern,r=>r.fulfill({status:503,body:'unavailable'}),{times:1})
   await go('Features','large')
   await l('#studio-content [role=alert]').getByRole('button',{name:'Retry'}).click()
   await l('.ft-entry').first().waitFor()
   assert.equal(await l('.ft-entry').count(),40)
  })
  await check('Health reveals more results without losing keyboard focus',async()=>{
   await open('Health')
   const button=l('button.result-more').first()
   await button.waitFor()
   assert.equal(await l('.hc-item').count(),40)
   await button.press('Enter');await tick()
   assert.equal(await l('.hc-item').count(),80)
   assert.ok(await p.evaluate(()=>document.activeElement.matches('.hc-item')))
  })
 }


 if(+step>=5)await check('All Canvas tabs draw directly from the large core model',async()=>{
  for(const mode of ['Sitemap','UserFlow','Wireflow']){
   await open(mode)
   await l('.react-flow__node').first().waitFor()
   assert.ok(!(await requests()).some(x=>x.includes('/detail-')),mode)
  }
 })

},{preview})
