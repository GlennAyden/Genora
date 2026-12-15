import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync,appendFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runCLI,visitStudio} from './journey-browser.mjs'
import {fence} from './project.mjs'

const root=mkdtempSync(join(tmpdir(),'genora-regression-ui-'))
try{
 const demo=join(root,'demo')
 const room=runCLI('example',demo,'--profile','web')
 const common={targetId:'API-001',criterionIds:['AC-001'],environments:['local','staging'],expected:'Only one loan'}
 writeFileSync(join(room,'validation.md'),'# Validation\n'+fence('data',{
  cases:[{...common,id:'TC-001',kind:'unit',name:'Prevent duplicate loans'},{...common,id:'TC-002',kind:'api',name:'Record a new loan'}],
  findings:[{id:'BUG-001',name:'Repeated submission',state:'Open',severity:'High',priority:'P1',targetId:'API-001',regressionCaseId:'TC-001'}]
 }))
 runCLI('content','update',room)
 const file=join(room,'engineering.md')
 writeFileSync(file,readFileSync(file,'utf8').replace('"/loans"','"/loans-v2"'))
 appendFileSync(join(demo,'src/features/catalog/catalog.tsx'),'\nexport const maxLoans=2\n')
 await visitStudio(room,async(p,go)=>{
  const queue=p.locator('#impact')
  const panel=queue.locator('.rp-plan')
  const summary=label=>panel.locator('summary').filter({hasText:label})
  const review=process.env.GENORA_REVIEW_DIR
  if(review)mkdirSync(review,{recursive:true})
  for(const width of [1440,390]){
   await p.setViewportSize({width,height:940})
   await go('Testing#impact')
   await panel.waitFor()
   const scope=queue.getByLabel('Impact scope')
   await scope.selectOption('~working')
   await panel.locator('summary').filter({hasText:'Changes since the last index'}).waitFor()
   await summary('Changes since the last index').click()
   assert.match(await panel.innerText(),/\/loans-v2/)
   await summary('Changes since the last index').click()
   await scope.selectOption('CHG-001')
   await queue.locator('.tc-scope-name').filter({hasText:'Retest only'}).waitFor()
   assert.equal(await summary('Changes since the last index').count(),0)
   await summary('Impact paths').focus()
   await p.keyboard.press('Enter')
   const search=panel.getByLabel('Search impact paths')
   await search.fill('not-a-real-impact-path')
   await panel.getByText(/No matching paths/).waitFor()
   await search.fill('')
   await panel.locator('.rp-steps li').first().waitFor()
   await summary('Related findings').click()
   assert.match(await panel.innerText(),/BUG-001/)
   const select=queue.getByLabel('Filter retest cases')
   await select.selectOption('regression')
   await queue.locator('[data-case-id="TC-002"]').waitFor({state:'detached'})
   await queue.locator('.rp-targets > summary').first().click()
   await queue.locator('.rp-targets .rp-row').filter({hasText:'staging'}).first().waitFor()
   const overflow=await queue.evaluate(el=>el.scrollWidth-el.clientWidth)
   assert.ok(overflow<=3,JSON.stringify({width,overflow}))
   assert.doesNotMatch(await panel.innerText(),/\b1 steps\b|\b1 required checks\b/)
   if(review){
    await panel.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-200))
    await p.screenshot({path:join(review,'regression-panel-'+width+'.png')})
   }
   await queue.locator('[data-case-id="TC-001"]').click()
   await p.locator('[data-case-detail="TC-001"]').waitFor()
   assert.equal(new URL(p.url()).searchParams.get('tc_impact'),'CHG-001')
   await go('Changes&change=CHG-001&section=validation')
   await panel.waitFor()
   assert.equal(await queue.getByLabel('Impact scope').count(),0)
   await summary('Affected documents').click()
   const doc=panel.getByRole('link',{name:'engineering.md',exact:true})
   const href=new URL(await doc.getAttribute('href'),p.url())
   await doc.click()
   await p.waitForURL(u=>u.pathname===href.pathname)
   await p.locator('article').first().waitFor()
   await go('Testing&feature=FEAT-001&tc_impact=CHG-001')
   await queue.waitFor()
   assert.equal(await queue.getByLabel('Impact scope').count(),0)
   assert.equal(await queue.locator('.tc-scope-name').count(),0)
  }
 })
 console.log(JSON.stringify({regressionPlan:true,widths:[1440,390],paths:true,targets:true,change:true,feature:true,documents:true}))
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3})}
