// node viewport.browser.mjs <loopback root containing full/> <output directory>
// Layout probes complement (and do not replace) mobile.browser.mjs journeys.
import {runBrowserSuite} from './browser-suite.mjs'
import {directory} from './directory.mjs'
import {routeName} from './ui-labels.mjs'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const topics=directory.flatMap(g=>g.items.map(x=>routeName(x.view)+'&point='+x.point))
const main=['Overview','Features','Changes','Documents','Health','Product','Experience','Engineering','Delivery','Validation','Operations','Requirements','Integration','Tasks','Releases','Testing','Review','Explore','ScreenMap','Assets','Design','Prototype','Catalog','TokenUsage','Sitemap','UserFlow','Wireflow']
const details=['FeaturePassport&feature=FEAT-001','Features&ft_preview=FEAT-001&ft_detail=tests','Changes&change=CHG-001&section=plan','Review&domain=Engineering&rv_q=E07-01','Relationships&id=API-001','Tasks&task=TASK-002','Testing#coverage','doc-1.html','doc-8.html','index.html','Catalog&cat_id=CMP-001','Health&level=issue','Integration&tab=contracts&id=API-001','Testing#case-TC-001','Tasks&task_layout=board']
const runs=[...main,...topics,...details]
const sizes=[[1920,1080],[1440,900],[1280,720],[1024,768],[901,690],[900,690],[768,1024],[640,720],[430,932],[390,844],[360,800],[320,568],[844,390]]

function measure(){
 const root=document.documentElement
 const controls=[...document.querySelectorAll('#studio-content :is(button,select,summary,input,textarea,[role=button]),#content :is(button,select,summary,input,textarea),.studio-top button')]
 const data={width:innerWidth,height:innerHeight,overflow:root.scrollWidth-root.clientWidth,blocked:!!document.querySelector('#studio-content[inert]'),small:[],fonts:[]}
 for(const n of controls){
  if(!n.clientWidth||n.disabled||getComputedStyle(n).visibility==='hidden')continue
  const label=n.getAttribute('aria-label')||n.title||n.innerText?.trim().slice(0,50)||n.type
  // A wrapping checkbox label is also a pointer target. Record clipped
  // keyboard shortcuts separately and check their size when focused.
  const hit=n.matches('input[type=checkbox]')?n.closest('label')||n:n
  const r=hit.getBoundingClientRect()
  if(Math.min(r.width,r.height)<24){
   if(n.id==='xp-details-button'&&getComputedStyle(n).clipPath!=='none') (data.clipped??=[]).push(label)
   else if(n.matches('.prototype-hotspot')){
    // An image hotspot scales with its image. Require an equivalent visible
    // action for this exact choice in the current player at every size.
    const choice=n.closest('.pp-player')?.querySelector('[data-prototype-choice="'+n.dataset.choiceIndex+'"]')
    const box=choice?.getBoundingClientRect()
    if(!box||choice.disabled||choice.getAttribute('aria-label')!==label||getComputedStyle(choice).visibility==='hidden'||Math.min(box.width,box.height)<24)
     data.small.push(label)
    else (data.scaledHotspots??=[]).push({label,controlHeight:box.height})
   }else data.small.push(label)
  }
  if(n.matches('input[type=search],textarea,select')&&parseFloat(getComputedStyle(n).fontSize)<16)data.fonts.push(label)
 }
 return data
}
await runBrowserSuite('viewport',async({ctx,base,check})=>{
 const rows=[]
 async function scan(list){
  const page=await ctx.newPage()
  for(const view of list)await check(view,async()=>{
   const reader=view.includes('.html')
   await page.setViewportSize({width:1440,height:900})
   await page.goto(base+'/full/'+(reader?view:'studio.html?view='+view))
   await page.locator(reader?'#content,#browse':'#studio-content').first().waitFor({state:'attached'})
   if(view==='Documents')await page.locator('.dl-page input[type=search]').first().waitFor()
   if(view.startsWith('Review'))await page.locator('#review-list').waitFor({state:'attached'})
   if(['Sitemap','UserFlow','Wireflow'].includes(view))await page.locator('.react-flow__node').first().waitFor()
   await page.evaluate(()=>document.fonts.ready)
   const results=[]
   for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
    const measurement=await page.evaluate(measure)
    results.push({view,...measurement})
   }
   if(results.some(r=>r.clipped?.length)){
    await page.setViewportSize({width:1440,height:900})
    const button=page.locator('#xp-details-button')
    await button.focus()
    await page.waitForFunction(()=>document.activeElement?.id==='xp-details-button')
    const rect=await button.boundingBox()
    assert.ok(rect&&Math.min(rect.width,rect.height)>=24)
   }
   rows.push(...results)
   assert.deepEqual(results.filter(d=>d.overflow>0||d.blocked||d.small.length||d.width<=760&&d.fonts.length),[])
  },page)
  await page.close()
 }
 await Promise.all([scan(runs.filter((_,i)=>i%2===0)),scan(runs.filter((_,i)=>i%2))])
 writeFileSync(join(process.argv[3],'measurements.json'),JSON.stringify(rows))
 await check('Complete layout coverage',async()=>assert.equal(rows.length,runs.length*sizes.length))
})
