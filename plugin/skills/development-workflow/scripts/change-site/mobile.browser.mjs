// node mobile.browser.mjs <static root> <evidence folder> <stage> [Studio loopback URL]
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {runBrowserSuite} from './browser-suite.mjs'
const preview=process.argv[5]
await runBrowserSuite('mobile',async({p,l,step,base,go,tick,check,params})=>{
 const size=async(width,height)=>{await p.setViewportSize({width,height});await tick()}
 const shot=name=>p.screenshot({path:join(process.argv[3],name+'.png')})
 const tap=async loc=>{await loc.first().tap();await tick()}
 const btn=name=>p.getByRole('button',{name,exact:true}).first()
 const widthOK=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 for(const [mode,url] of [['static',base+'/full/'],['local',preview]])if(url){
  for(const [w,h] of [[1440,900],[768,1024],[390,844]])await check(mode+' Plan '+w,async()=>{
   await size(w,h)
   await p.goto(url+'studio.html?view=Changes&change=CHG-001&section=plan')
   const selector='.ch-diagram iframe',el=l(selector).first()
   await el.scrollIntoViewIfNeeded()
   const frame=p.frameLocator(selector).first(),svg=frame.locator('.diagram-window svg').first()
   await svg.waitFor()
   const old=await svg.boundingBox()
   await tap(frame.locator('[data-action=in]'))
   assert.ok((await svg.boundingBox()).width>old.width)
   if(w===390)await shot(mode+'-plan')
   if(mode==='local'){
    const link=new URL(await el.getAttribute('src'),url)
    for(const [search,expected] of [[link.search,"'self'"],['',"'none'"],['?figure=9999',"'none'"]]){
     link.search=search
     assert.ok((await p.request.get(link.href)).headers()['content-security-policy'].includes('frame-ancestors '+expected))
    }
   }
   await widthOK()
  })
 }
 await check('Missing diagram falls back to source',async()=>{
  await go('Changes&change=CHG-001&section=plan')
  const el=l('.ch-diagram iframe').first()
  await el.scrollIntoViewIfNeeded()
  await el.evaluate(n=>n.src='about:blank')
  await l('.ch-diagram p[role=status]').first().waitFor()
  assert.match(await l('.ch-diagram a').first().getAttribute('href'),/#diagram-/)
 })
 await check('Cross-domain labels and column picker',async()=>{
  await size(320,568);await go('Review')
  await tap(l('.rv-matrix summary'))
  await l('.rv-column select').selectOption({label:'Operations'})
  const row=l('.rv-table tbody tr').first()
  assert.equal(await row.locator('td:visible').count(),1)
  assert.match(await row.innerText(),/Operations/)
  assert.ok(await l('.rv-table').evaluate(n=>n.scrollWidth<=n.clientWidth))
  await shot('standards')
  await size(1440,900)
  assert.equal(await row.locator('td:visible').count(),6)
 })
 await check('Review keeps active evidence in view',async()=>{
  await size(390,844);await go('Review&domain=Engineering&rv_q=E07-01')
  const field=l('.audit article textarea:visible').first()
  await tap(field);await field.fill('Test note')
  for(const [w,h] of [[390,348],[844,390]]){
   await size(w,h)
   await p.waitForFunction(()=>{const n=document.activeElement,r=n.getBoundingClientRect();return n.value==='Test note'&&r.bottom<=innerHeight&&r.top>=0&&document.elementFromPoint(r.left+20,r.top+15)===n})
   await shot('focus-'+w)
  }
 })
 if(+step>=2){
  await check('Adaptive board, sidebar boundary and task return',async()=>{
   await go('Tasks&task_layout=board')
   for(const w of [900,901,640,390]){
    await size(w,690)
    assert.ok(await l('.dl-board').evaluate(n=>n.children.length>=3&&n.scrollWidth<=n.clientWidth+1))
    if(w===901)await shot('board')
   }
   await tap(l('.dl-board .tk-title'))
   await l('dialog[open]').waitFor()
   await size(844,390);await p.goBack()
   await p.waitForFunction(()=>document.activeElement.closest('.dl-board')!==null)
  })
  await check('Compact overview, screens and health filters',async()=>{
   await size(390,844)
   for(const [route,selector,max] of [['Overview','.ov-panel',545],['ScreenMap','.xp-pair',448],['Health','.hc-item',455]]){
    await go(route);const el=l(selector).first();await el.waitFor()
    await shot(route)
    assert.ok((await el.boundingBox()).y<max,route+' first item')
    if(route==='Overview')continue
    const trigger=l(route==='Health'?'.hc-toggle':'.xp-filter button[aria-expanded]')
    await tap(trigger)
    const sel=l(route==='Health'?'.hc-filters select':'.si-order select').first()
    await sel.selectOption({index:1})
    const value=await sel.inputValue()
    await tap(trigger);assert.ok(await sel.isHidden())
    await size(1024,768);assert.ok(await sel.isVisible())
    assert.equal(await sel.inputValue(),value)
    await size(390,844);await widthOK()
   }
  })
  await check('Mobile health report shortcut keeps access to the full report',async()=>{
   await size(390,844)
   await go('Health')
   const search=l('.hc-filters input[type=search]')
   await search.focus()
   for(const width of [844,390]){
    await size(width,width===844?390:844)
    await p.waitForFunction(()=>document.activeElement?.matches('.hc-filters input[type=search]'))
   }
   await tap(l('.hc-tools summary'))
   await tap(l('.hc-tools a[href="#health-reports"]'))
   await p.waitForURL(/#health-reports$/)
   assert.ok(await l('#health-reports').evaluate(el=>el===document.activeElement))
   assert.ok(await l('#health-reports').evaluate(el=>el.getBoundingClientRect().top<innerHeight))
   await tap(l('.hc-quality>summary'))
   await l('.hc-quality[open]').waitFor()
  })
 }
 if(+step>=3){
  for(const mode of ['Wireflow','UserFlow','Sitemap'])await check(mode+' focus mode and return',async()=>{
   await size(844,390);await go(mode)
   const graph=l('.graph .react-flow').first()
   await graph.waitFor()
   await tap(btn('Fit all'))
   const before=await graph.boundingBox()
   await tap(btn('Full screen'));await btn('Exit full screen').waitFor();await tick()
   const box=await graph.boundingBox()
   await shot(mode)
   assert.ok(box.height>before.height&&Math.min(box.y+box.height,390)-box.y>=273,JSON.stringify(box))
   await tap(btn('Zoom In'));await tap(btn('Fit all'))
   await size(390,844);await tap(btn('Exit full screen'));await btn('Full screen').waitFor()
   if(mode==='Wireflow')await shot('portrait-tools')
   await widthOK()
  })
  await check('Relationship graph in landscape',async()=>{
   await size(390,844);await go('Relationships&point=02')
   await tap(btn('Graph'));await l('.rg-graph').waitFor()
   await size(844,390)
   await p.waitForFunction(()=>document.querySelector('.rg-graph').getBoundingClientRect().top<280)
   await tap(btn('Full screen'));await l('.rg-wide[open]').waitFor()
   await shot('relationships')
   assert.ok((await l('.rg-wide .rg-graph').boundingBox()).height>=273)
   await tap(btn('Exit full screen'))
  })
  await check('Comparison labels, slider and variant selection',async()=>{
   await size(390,844);await go('Design')
   await btn('Stacked').waitFor()
   await tap(btn('Slider'))
   await size(844,390)
   assert.equal(await btn('Slider').getAttribute('aria-pressed'),'true')
   await size(390,844)
   const current=()=>l('.dr-variants [aria-pressed=true]').innerText()
   const initial=await current()
   await tap(btn('Next variant'));assert.notEqual(await current(),initial)
   await l('.dr-pager').evaluate(n=>n.scrollIntoView({block:'center'}));await tick()
   await shot('variants')
   await tap(btn('Previous variant'));assert.equal(await current(),initial)
   await widthOK()
  })
  await check('Compact prototype, simulation and presentation',async()=>{
   await size(320,568);await go('Prototype')
   const canvas=l('.pp-player .dv-canvas').first()
   await canvas.waitFor()
   assert.ok((await canvas.boundingBox()).y<435)
   await tap(p.getByRole('button',{name:/Pinjam.*Bukti/}))
   assert.equal(params().get('screen'),'SCR-002')
   await tap(btn('Previous step'));assert.equal(params().get('screen'),'SCR-001')
   await tap(btn('Present'));await tick()
   const r=await canvas.boundingBox()
   await shot('presentation')
   assert.ok(Math.min(568,r.y+r.height)-r.y>325,JSON.stringify(r))
   await tap(btn('Zoom in'));await tap(btn('Fit image'))
   await tap(btn('Exit presentation'))
   await widthOK()
  })
 }
 if(+step>=4){
  await check('Touch editors and disclosure targets',async()=>{
   await size(390,844)
   for(const view of ['Overview','Engineering','Simulation&point=25','Testing','Review','Health','ScreenMap']){
    await go(view)
    const invalid=await l('#studio-content').evaluate(root=>[...root.querySelectorAll('summary,textarea,input[type=search],select')].filter(n=>n.offsetWidth&&(n.matches('summary')?n.offsetHeight<40:parseFloat(getComputedStyle(n).fontSize)<16)).map(n=>n.outerHTML.slice(0,90)))
    assert.deepEqual(invalid,[],view+' '+invalid.join())
    await widthOK()
   }
  })
  await check('Registry paging, rotation, row return and full search',async()=>{
   await size(390,844);await go('Relationships&point=02')
   const links=l('.rg-table [data-page-row]')
   assert.equal(await links.count(),12)
   await tap(l('.rg-more'))
   assert.equal(await links.count(),24)
   const id=await links.nth(21).getAttribute('data-entity-id')
   await links.nth(21).tap();await l('.rg-inspector[open]').waitFor()
   await size(844,390);await btn('Close inspector').tap();await l('.rg-table').waitFor()
   await p.waitForFunction(id=>document.activeElement?.dataset.entityId===id,id)
   await size(390,844)
   await tap(l('.rg-jump'))
   const search=l('.rg-search input[type=search]')
   await search.fill(id);await tick()
   assert.ok(await l('[data-entity-id="'+id+'"]').count())
   await shot('registry')
  })
  await check('Passport keeps section navigation at mobile widths',async()=>{
   await size(320,568);await go('FeaturePassport&feature=FEAT-001')
   await tap(l('.pa-jump a[href="#validation"]'))
   await p.waitForFunction(()=>document.querySelector('.pa-jump [aria-current]')?.hash==='#validation')
   await shot('passport')
   const nav=await l('.pa-jump').boundingBox()
   assert.ok(nav.y<130&&nav.height<75)
   assert.ok((await l('#validation').boundingBox()).y>=nav.y+nav.height-3)
   await widthOK()
  })
 }
 if(+step>=5){
  await check('Legacy package and aliases remain readable after rotation',async()=>{
   await size(320,568);await go('Perubahan','seven')
   await p.getByText('7 documents',{exact:true}).first().waitFor()
   await widthOK();await size(844,390);await widthOK()
   await size(390,844);await go('Paspor&point=08&ft_focus=FEAT-001')
   await l('a[href*="feature=FEAT-001"][href*="#dependencies"]').first().waitFor()
   await widthOK()
  })
  await check('Health finding and feature tab survive changing width',async()=>{
   await size(1024,768);await go('Health')
   await tap(l('.hc-item'))
   const id=params().get('check')
   assert.ok(id);await size(390,844)
   assert.equal(params().get('check'),id)
   assert.equal(await l('.hc-item[aria-expanded=true]').count(),1)
   await go('Features&ft_preview=FEAT-001&ft_detail=tests')
   await l('.ft-panel').waitFor()
   await size(844,390);await size(320,568)
   assert.equal(params().get('ft_detail'),'tests')
   assert.equal(params().get('ft_preview'),'FEAT-001')
   await widthOK()
  })
 }
}, {touch:true,preview})
