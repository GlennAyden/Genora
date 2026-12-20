// node accessibility.browser.mjs <loopback exports> <evidence directory> [stage]
import assert from 'node:assert/strict'
import {runBrowserSuite} from './browser-suite.mjs'
await runBrowserSuite('accessibility',async({p,l,step,base,go,tick,check})=>{
 const size=async(width,height)=>{await p.setViewportSize({width,height});await tick()}
 const key=async k=>{await p.keyboard.press(k);await tick()}
 const press=async s=>{await l(s).first().focus();await key('Enter')}
 for(const [w,h] of [[1366,850],[390,844]])for(const colorScheme of ['dark','light']){
  await size(w,h)
  await p.emulateMedia({colorScheme})
  await check('Design contrast '+w+' '+colorScheme,async()=>{
   await go('Design')
   const ratios=await l('.dr-links a').evaluateAll(links=>links.map(a=>{
    const luminance=color=>color.match(/[0-9.]+/g).slice(0,3).reduce((s,c,i)=>{
     const v=c/255
     return s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    },.05)
    const t=luminance(getComputedStyle(a).color),bg=luminance(getComputedStyle(a.parentElement).backgroundColor)
    return Math.max(t,bg)/Math.min(t,bg)
   }))
   assert.ok(ratios.length>=4&&ratios.every(v=>v>=4.5),String(ratios))
  })
  await check('Overview disclosure '+w+' '+colorScheme,async()=>{
   await go('Overview')
   await l('.ov .ov-metrics').first().waitFor()
   await go('Overview','fresh')
   const s=l('.ov .ov-more > summary').first()
   assert.ok((await s.boundingBox()).height>=36)
   await s.press('Enter');assert.ok(await s.evaluate(n=>n.parentElement.open))
   await s.press('Space');assert.ok(await s.evaluate(n=>!n.parentElement.open))
  })
 }
 for(const [v,selector] of [['Delivery','.dl-row>a[href*="finding"]'],['Relationships&point=02','.registry p a'],['Relationships&point=06','.registry p a'],['Relationships&id=API-001','.registry p a']]){
  await check(v+' inline links',async()=>{
   await go(v)
   const links=l(selector)
   await links.first().waitFor()
   assert.ok(await links.evaluateAll(ns=>ns.every(n=>getComputedStyle(n).textDecorationLine.includes('underline'))))
  })
 }

 if(+step>=2){
  for(const h of [655,844])await check('Present keyboard order '+h,async()=>{
   await size(390,h);await go('Prototype');await press('.pp-present')
   const active=l(':focus')
   await key('Tab')
   assert.equal(await active.getAttribute('aria-label'),'Zoom out')
   const visible=async()=>{
    const [y,bottom,bar]=await active.evaluate(n=>{
     const r=n.getBoundingClientRect()
     return [r.top,r.bottom,document.querySelector('.pp-journey').getBoundingClientRect().bottom]
    })
    assert.ok(y>=bar-1&&bottom<=h,JSON.stringify({y,bottom,bar,h}))
   }
   await visible()
   for(let i=0;i<18&&!await l('.prototype-buttons button:focus').count();i++)await key('Tab')
   assert.ok(await l('.prototype-buttons button:focus').count())
   await visible()
   await key('Shift+Tab');await visible()
   await key('Escape');await l('.pp-present[aria-pressed=false]:focus').waitFor({timeout:1500})
  })
  await check('Drawer skip restores content',async()=>{
   await go('Overview');await press('[aria-label="Navigation menu"]')
   for(let i=0;i<4;i++)await key('Shift+Tab')
   await key('Enter')
   assert.ok(await l('#studio-content:focus:not([inert])').count())
  })
  await check('Task modal restores opener',async()=>{
   await go('Tasks&task_layout=board');await press('.tk-title')
   await l('[aria-label="Close quick view"]:focus').first().waitFor()
   await key('Escape');await l('.tk-title:focus').waitFor()
  })
 }


 if(+step>=3){
  for(const v of ['Sitemap','UserFlow','Wireflow','Releases','Testing','Testing#coverage','Catalog',...['20','21','22','23','24'].map(id=>'Memory&point='+id)]){
   await check(v+' heading hierarchy',async()=>{
    await go(v)
    await l('h1').first().waitFor({state:'attached'})
    if(['Sitemap','UserFlow','Wireflow'].includes(v)){
     assert.equal(await l('.xp-tools[role=region][aria-label]').count(),1)
     assert.equal(await l('[role=region] main').count(),0)
    }
    const levels=await l('h1,h2,h3,h4').evaluateAll(ns=>ns.filter(n=>n.getClientRects().length).map(n=>+n.tagName[1]))
    assert.ok(levels[0]===1&&levels.every((n,i)=>!i||n<=levels[i-1]+1),JSON.stringify(levels))
   })
  }
  await check('Token summary definitions',async()=>{
   await go('TokenUsage')
   assert.equal(await l('.tu-summary>div>dt+dd+dd.tu-note').count(),3)
  })
  await check('Reader region and language inheritance',async()=>{
   await p.goto(base+'/full/doc-8.html')
   await l('.reader-tools[role=region][aria-label]').waitFor()
   assert.equal(await l('html').getAttribute('lang'),'en')
   assert.equal(await l('#content article').first().getAttribute('lang'),null)
  })
 }


 if(+step>=4){
  for(const embedded of [false,true])await check('Diagram as text '+(embedded?'Plan':'Reader'),async()=>{
   if(embedded)await go('Changes&change=CHG-001&section=plan')
   else await p.goto(base+'/full/doc-8.html')
   const frame=l('.ch-diagram iframe').first()
   if(embedded)await frame.scrollIntoViewIfNeeded()
   const root=embedded?frame.contentFrame():p
   const figure=root.locator('figure.diagram').first()
   await figure.locator('svg').first().waitFor()
   await figure.locator('.diagram-text summary').press('Enter')
   const rows=await figure.locator('.diagram-text li').allTextContents()
   assert.equal(rows.length,3)
   assert.match(rows[0],/Permintaan anggota leads to Cek nomor transaksi/i)
   assert.match(rows[2],/Validasi pada kedua target/i)
   await figure.locator('[data-action=in]').press('Enter')
  })
  for(const w of [320,390])await check('Search destination '+w,async()=>{
   await size(w,844);await go('Overview');await key('Control+k')
   await l('[role=combobox]').fill('pinjam')
   const labels=l('#jump-options [role=option]>small')
   await labels.first().waitFor()
   await l('#jump-options [role=option]>small').filter({hasText:'Documents'}).first().waitFor()
   assert.ok(await labels.evaluateAll(ns=>ns.every(n=>{
    const r=document.createRange()
    r.selectNodeContents(n)
    return r.getClientRects().length===1&&n.getBoundingClientRect().right<=innerWidth
   })))
   await key('ArrowDown');await key('Escape')
  })
  await check('Review failed import preserves evidence',async()=>{
   await go('Review&domain=Engineering&rv_q=E07-01')
   const field=l('.audit article textarea:visible').first()
   await field.fill('Trial')
   await field.press('Tab')
   await l('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{bad')})
   await l('#rv-save-status').filter({hasText:'Choose Import JSON again'}).waitFor()
   assert.equal(await field.inputValue(),'Trial')
  })
 }


 if(+step>=5){
  await check('Legacy seven-document route',async()=>{
   await go('Perubahan','seven')
   await p.getByRole('heading',{level:1,name:'Changes'}).waitFor()
   await p.getByText('7 documents',{exact:true}).first().waitFor()
  })
  await check('Forced colors and focus',async()=>{
   await p.emulateMedia({forcedColors:'active'})
   await go('Features');await key('Tab');await key('Enter');await key('Tab')
   assert.ok(await l(':focus').evaluate(n=>n.matches(':focus-visible')&&getComputedStyle(n).outlineStyle!=='none'))
   await p.emulateMedia({forcedColors:'none'})
  })
  await check('Explore restores API hit',async()=>{
   await go('Explore');await l('.hub input').first().fill('API-001')
   await l('.hub-matches a').first().press('Enter')
   await p.waitForFunction(()=>document.activeElement?.innerText?.includes('POST /loans')&&document.activeElement!==document.body)
   await p.goBack();await l('.hub-matches a:focus').waitFor()
  })
  await check('Design tab arrows',async()=>{
   await go('Design')
   await l('[role=tab][aria-selected=true]').first().press('ArrowRight')
   await l('[role=tab][aria-selected=true]:focus').filter({hasText:'Preview'}).waitFor()
  })
  if(process.env.GENORA_TEST_LANG)await check('Local language scope and override',async()=>{
   await go('Overview','language')
   await l('h1[lang="id"]').waitFor()
   await p.goto(base+'/language/doc-8.html')
   await l('article[lang="en-GB"]').first().waitFor()
   await p.goto(base+'/language/index.html')
   await l('article[lang="id"]').first().waitFor()
  })
 }

})
