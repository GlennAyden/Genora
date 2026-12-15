// Reuse the first-use preview harness, its isolated projects and network restrictions.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'

async function openChecks(page,open){
 await open('Health')
 const quality=page.locator('.hc-quality')
 await quality.locator(':scope > summary').press('Enter')
 assert.match(await quality.innerText(),/working-tree changes/)
 const panel=page.locator('details[data-import-checks]')
 const summary=panel.locator(':scope > summary')
 await summary.press('Enter')
 assert.match(await summary.innerText(),/Recorded scope/)
 assert.equal(await panel.locator('[data-import-aspect]').count(),11)
 return panel
}
export async function recordedChecks(page,open){
 const panel=await openChecks(page,open)
 assert.equal(await panel.locator('input[type=file]').count(),0)
 assert.match(await panel.locator('[data-import-aspect="sources"]').innerText(),/not scanned/i)
}
export async function importJourney({tmp,cli,visit}){
 const root=join(tmp,'import')
 const room=cli('example',root,'--profile','web')
 const tests=join(root,'tests')
 mkdirSync(tests,{recursive:true})
 writeFileSync(join(tests,'import.test.mjs'),"test('start',async()=>{await import('../dist/server/start.js')})")
 const report=JSON.parse(cli('content','import',room,'--code',root,'--product','all'))
 const {assessment}=report.importChecks
 assert.equal(assessment.aspects.find(a=>a.key==='build').status,'not verified')
 await visit(room,'import checks',async(page,open)=>{
  const panel=await openChecks(page,open)
  const input=panel.getByLabel('Load a local content import report')
  const load=data=>input.setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await load({...report,revision:'old'})
  await panel.getByText(/Select a current import report/).waitFor()
  await load({...report,importChecks:{assessment:{aspects:[]}}})
  await panel.getByText(/Invalid import assessment/).waitFor()
  await load(report)
  await panel.locator(':scope > summary').filter({hasText:'Local report'}).waitFor()
  for(const aspect of assessment.aspects){
   const status=panel.locator('[data-import-aspect="'+aspect.key+'"] strong')
   assert.equal(await status.textContent(),aspect.status)
  }
  const warnings=panel.locator('[data-import-severity="warning"]')
  await warnings.locator('summary').first().click()
  assert.match(await warnings.innerText(),/Artifact verification required/)
  for(const key of ['migration','completion','inventory']){
   await panel.locator('[data-import-preview="'+key+'"] > summary').click()
  }
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:850})
   assert.equal(await panel.evaluate(el=>el.scrollWidth>el.clientWidth+2),false,'overflow at '+width)
  }
  page.on('dialog',d=>d.accept())
  const close=panel.getByRole('button',{name:'Close report'})
  await close.click()
  await panel.locator(':scope > summary').filter({hasText:'Recorded scope'}).waitFor()
  assert.equal(await panel.locator('[data-import-preview]').count(),0)
  const legacy=structuredClone(report)
  delete legacy.importChecks.assessment
  delete legacy.importPlan.migration
  delete legacy.importPlan.completion
  delete legacy.importPlan.scan.entityInventory
  await load(legacy)
  await close.waitFor()
  assert.equal(await panel.locator('[data-import-aspect]').count(),0)
 },false)
}
