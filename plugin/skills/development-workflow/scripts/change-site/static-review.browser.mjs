// Serve only the generated artifact. The source and implementation are
// outside the web root and unavailable for the entire browser rehearsal.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join,extname} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {within} from './source-policy.mjs'
import {runCLI} from './journey-browser.mjs'

const root=mkdtempSync(join(tmpdir(),'genora-review-export-'))
const out=join(root,'out')
const types={'.css':'text/css','.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}
let browser
const errors=[]
const server=createServer((req,res)=>{
 try{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
  const file=join(out,name),type=types[extname(file)]
  if(!type||!within(out,file)||req.method!=='GET')throw Error('Unexpected file')
  const bytes=readFileSync(file)
  res.writeHead(200,{'Content-Type':type})
  res.end(bytes)
 }catch{
  if(req.url!=='/favicon.ico')errors.push('File unavailable '+req.url)
  res.writeHead(404);res.end()
 }
})
try{
 const room=runCLI('example',join(root,'book'),'--profile','web')
 runCLI('content','update',room)
 runCLI('export',room,'--out',out)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch({channel:process.env.GENORA_BROWSER||'chrome',headless:true})
 const page=await browser.newPage({viewport:{width:1280,height:860}})
 page.setDefaultTimeout(14000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===origin||['blob:','data:'].includes(u.protocol))return r.continue()
  errors.push('Unexpected external request')
  return r.abort()
 })
 const go=view=>page.goto(origin+'/studio.html?view='+view)
 await go('Health#workflow')
 await page.locator('#workflow[open] [data-workflow-check]').first().waitFor()
 await go('Health#contracts')
 await page.locator('#contracts[open] .ct-scope').waitFor()
 await go('Integration&eng_tab=architecture&eng_id=API-001&eng_step=6')
 await page.locator('[data-step-inspection]').first().waitFor()
 await go('Testing&tc_impact=CHG-001')
 await page.locator('#impact .rp-plan').waitFor()
 await go('Changes&change=CHG-001&section=validation')
 await page.locator('.ch-page #impact .rp-plan').waitFor()
 assert.equal(await page.locator('meta[name="genora-selection"]').count(),0)
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({profile:'internal',static:true,workflow:true,contracts:true,architecture:true,testing:true,changes:true,errors}))
}finally{
 await browser?.close()
 server.close()
 rmSync(root,{recursive:true,force:true,maxRetries:3})
}
