// Read-only local rehearsal. No production projects, accounts or network.
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {loadProject,projectCommand} from './project-workflow.mjs'
import {persist} from './content-index.mjs'
import {fence} from './project.mjs'
import {documentId} from './document-sources.mjs'
import {visitStudio} from './journey-browser.mjs'
const root=mkdtempSync(join(tmpdir(),'genora-health-lab-')),room=join(root,'.room')
const output=process.env.GENORA_REVIEW_DIR
const writes=(name,data)=>writeFileSync(join(room,name+'.md'),'# '+name+'\n'+fence('data',data))
const picture=(p,name)=>output?p.screenshot({path:join(output,name+'.png')}):null
const widths=[1440,820,390]
try{
 mkdirSync(room)
 execFileSync('git',['init','--template=','-q'],{cwd:root,windowsHide:true})
 writes('INDEX',{schemaVersion:1,id:'P',capabilities:['api','web'],title:'Orders'})
 writes('product',{features:[{id:'FEAT-001',name:'Pesanan',docId:documentId('product.md','')}],
  requirements:[{id:'REQ-001',text:'Tampilkan pesanan',featureId:'FEAT-001'}]})
 const contract=request=>writes('engineering',{endpoints:[{id:'API-001',name:'Posting pesanan',featureIds:['FEAT-001'],
  source:'orders.ts',path:'/orders',method:'POST',kind:'api',request}]})
 contract('count: string')
 const app=join(root,'orders.ts')
 writeFileSync(app,"export function order(){return fetch('/orders',{method:'POST',body:JSON.stringify({count:'1'})})}")
 const baseline=loadProject(room)
 persist(room,baseline.inv,'P')
 const before=readFileSync(join(room,'.genora/revisions.json'))
 writeFileSync(app,"export function submit(){return fetch('/orders',{method:'POST',body:JSON.stringify({count:'1'})})}")
 writeFileSync(join(root,'report-'+('very-long-'.repeat(11))+'module.ts'),'export const price=1')
 contract('count: number')
 const check=projectCommand(['check',root])
 assert.equal(check.quality.status,'blocked')
 assert.equal(check.contracts.counts.conflicts,1)
 await visitStudio(room,async(p,go)=>{
  await go('Health#workflow')
  const flow=p.locator('#workflow'),docs=p.locator('.hc-quality'),contracts=p.locator('.hc-contracts')
  await flow.locator('[data-workflow-check="acceptance-criteria"]').waitFor()
  assert.match(await flow.locator('summary').first().innerText(),new RegExp(check.workflow.status,'i'))
  const all=flow.getByRole('button',{name:'Show all',exact:false})
  assert.doesNotMatch(await p.locator('.hc-intro').innerText(),/0 blocking/)
  assert.match(await flow.locator('[data-workflow-check="test-evidence"]').innerText(),/Unknown/)
  await all.click()
  assert.equal(await flow.locator('[data-workflow-check]').count(),check.workflow.checks.length)
  await flow.getByRole('button',{name:'Show outstanding'}).click()
  await picture(p,'workflow')
  await flow.locator('a[href="#documentation"]').first().click()
  await docs.locator('[data-doc-source]').first().waitFor()
  await p.getByLabel('Change mapping',{exact:true}).selectOption('unmapped')
  assert.equal(await docs.locator('[data-doc-source]').count(),1)
  await p.getByLabel('Search changed sources').fill('no-such-name')
  assert.equal(await docs.locator('[data-doc-source]').count(),0)
  await docs.getByRole('button',{name:'Clear'}).click()
  assert.equal(await docs.locator('[data-doc-source]').count(),2)
  await docs.locator('a[href="#mapping-changes"]').click()
  const diff=p.locator('.hr-diff')
  await diff.getByRole('searchbox').fill('request')
  assert.equal(await diff.locator('.hc-change').count(),1)
  assert.match(await diff.innerText(),/count: string/)
  assert.match(await diff.innerText(),/count: number/)
  await diff.getByRole('button',{name:'Clear'}).click()
  await p.goBack()
  await p.waitForURL(/#documentation$/)
  await go('Health#contracts')
  const mismatch=contracts.locator('[data-contract-finding="request-type"]')
  await mismatch.waitFor()
  assert.doesNotMatch(await contracts.innerText(),/\b1 scripts inspected|1 of 1 findings/)
  const selector=contracts.getByLabel('Contract severity')
  await selector.selectOption('review')
  assert.equal(await mismatch.count(),0)
  await selector.selectOption('conflict')
  await contracts.getByLabel('Search contract findings').fill('count')
  await mismatch.waitFor()
  await contracts.getByLabel('Reset contract filters').click()
  await contracts.locator('[data-contract-detail="scope"] > summary').press('Enter')
  for(const width of widths){
   await p.setViewportSize({width,height:880})
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
   const over=await p.locator('.hc-readiness').evaluate(el=>[el,...el.querySelectorAll('input,select,summary,button,code,a')].filter(x=>x.offsetWidth&&
    (x.getBoundingClientRect().right>innerWidth+2||x.scrollWidth>x.clientWidth+3&&x.clientWidth>0&&!x.matches('input'))).map(x=>x.tagName+'.'+x.className))
   assert.deepEqual(over,[],JSON.stringify({width,over}))
   await contracts.evaluate(el=>el.scrollIntoView({block:'start'}))
   await picture(p,'contracts-'+width)
  }
  await contracts.locator(':scope > summary').press('Escape')
  assert.equal(await contracts.getAttribute('open'),null)
  await contracts.locator(':scope > summary').press('Enter')
  await mismatch.locator('a[href*="eng_id=API-001"]').first().click()
  await p.waitForURL(/view=Integration.*eng_id=API-001/)
  await p.locator('[data-eng-id="API-001"]').first().waitFor()
  await p.goBack()
  await mismatch.waitFor()
 })
 assert.deepEqual(readFileSync(join(room,'.genora/revisions.json')),before)
 console.log(JSON.stringify({widths,workflow:check.workflow.status,contract:check.contracts.status,readOnly:true,history:true}))
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3})}
