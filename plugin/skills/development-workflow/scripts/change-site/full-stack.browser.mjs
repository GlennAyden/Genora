import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {runCLI,visitStudio} from './journey-browser.mjs'

const root=mkdtempSync(join(tmpdir(),'genora-erd-'))
try{
 const room=runCLI('example',join(root,'catalog'),'--profile','web')
 const result=JSON.parse(runCLI('project','trace',room,'--id','DB-002'))
 assert.ok(result.trace.nodes.some(r=>r.id==='SCR-001'))
 await visitStudio(room,async(p,go)=>{
  await go('Integration&eng_tab=architecture&eng_id=API-001')
  const map=p.locator('.stack-map')
  await map.locator('[data-stack-step="query"]').first().waitFor()
  for(const width of [1440,390]){
   await p.setViewportSize({width,height:850})
   await map.locator('path[data-fk]').first().waitFor({state:'attached'})
   await map.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
   const size=await map.evaluate(el=>[el.clientWidth,el.scrollWidth,...[...el.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>el.getBoundingClientRect().right+3&&!x.closest('.stack-surface')).slice(0,6).map(x=>[x.tagName,x.className,x.clientWidth])])
   assert.ok(size[1]<=size[0]+3,JSON.stringify({width,size}))
   await map.getByLabel('Zoom in',{exact:true}).click()
   await map.getByLabel('Zoom out',{exact:true}).click()
   await map.getByRole('button',{name:'Fit',exact:true}).click()
   await map.getByRole('button',{name:'Full screen',exact:true}).click()
   await p.getByRole('dialog').getByLabel('Focus data entity').selectOption('DB-002')
   await p.getByRole('dialog').locator('[data-stack-entity="DB-002"]').waitFor()
   await p.keyboard.press('Escape')
   await p.getByRole('dialog').waitFor({state:'hidden'})
  }
  await map.locator('[data-stack-entity="DB-002"] a').first().click()
  await p.waitForURL(/eng_tab=data/)
  await p.locator('[data-eng-id="DB-002"] a[href*="eng_id=API-001"]').first().click()
  await p.waitForURL(/eng_tab=contracts/)
  await p.getByText('Show on map',{exact:false}).first().click()
  await map.waitFor()
 })
 console.log(JSON.stringify({trace:true,erd:true,widths:[390,1440],reverse:true}))
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3})}
