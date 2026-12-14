// Run against a static test host with original-order, inserted-page, old-fences and bad-review fixtures.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const host=process.argv[2],browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({reducedMotion:'reduce'})
 p.setDefaultTimeout(10000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const visit=url=>p.goto(host+'/'+url)
 const note=p.locator('textarea[aria-label="Evidence E07-01"]').first()
 await visit('bad-review/studio.html?view=Review')
 await p.getByText(/Could not verify review.json/).first().waitFor()
 await visit('old-fences/studio.html?view=Review')
 await p.locator('#review-title').waitFor()
 await p.evaluate(()=>{
  const m=JSON.parse(document.querySelector('#data').textContent).review
  for(const [project,revision] of [[m.legacyId,'1234567890abcdef'],['other','1234567890abcdef']]){
   localStorage.setItem('gw-review:'+project+':'+revision,JSON.stringify({schema:1,project,revision,checks:{'E07-01':{state:'Lulus',note:'prior synthetic evidence'}}}))
  }
 })
 await visit('old-fences/review.html?domain=Engineering&rv_q=E07-01#review-list')
 assert.equal(await note.inputValue(),'')
 await p.locator('summary').filter({hasText:'Saved drafts'}).click()
 const pick=p.getByRole('button',{name:'Compare draft 2'})
 assert.equal(await p.getByRole('button',{name:/Compare draft/}).count(),2)
 await pick.click()
 await p.getByRole('dialog').getByText(/prior synthetic evidence/).waitFor()
 await p.getByRole('button',{name:'Cancel',exact:true}).click()
 assert.equal(await note.inputValue(),'')
 await pick.click()
 await p.getByRole('button',{name:'Replace draft'}).click()
 await p.getByText(/Draft saved in this browser/).first().waitFor()
 await p.reload()
 assert.equal(await note.inputValue(),'prior synthetic evidence')
 assert.match(await p.locator('#rv-E07-01').first().evaluate(n=>n.closest('article').innerText),/recheck|needs review/i)
 assert.match(p.url(),/domain=Engineering/)
 const legacy='doc-1.html?doc_focus=DOC-848e6cdc440da711&doc_y=0#experience'
 await visit('original-order/'+legacy)
 const stable=await p.locator('body').getAttribute('data-document')
 await visit('inserted-page/'+legacy)
 const option=p.getByRole('complementary',{name:'Legacy document link'}).getByText('Experience')
 await option.click()
 assert.ok(p.url().includes(stable+'?doc_focus=')&&p.url().endsWith('#experience'))
 await p.reload()
 assert.equal(await p.locator('article h1').first().textContent(),'Experience')
 await p.goBack()
 await option.waitFor()
 assert.deepEqual(errors,[])
 console.log('Recovery, stale status, cancel, identity, alias selection, hash, Back and Reload passed')
}finally{await browser.close()}
