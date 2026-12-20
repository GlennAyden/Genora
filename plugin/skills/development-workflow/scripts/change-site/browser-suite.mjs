import {chromium} from 'playwright'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
// Count regular links once and inspect each page of the Overview queue.
export async function overviewLinks(p,selector){
 const links=await p.locator(selector+':not(.ov-alert)').evaluateAll(nodes=>nodes.map(n=>n.href))
 const next=p.getByRole('button',{name:'Next attention page'})
 do{
  links.push(...await p.locator(selector+'.ov-alert').evaluateAll(nodes=>nodes.map(n=>n.href)))
  if(!await next.count()||await next.isDisabled())break
  const status=p.locator('.ov-alert-summary [role=status]'),before=await status.innerText()
  await next.click()
  assert.notEqual(await status.innerText(),before)
 }while(true)
 return links
}
export async function runBrowserSuite(name,run,{touch=false,preview}={}){
const [base,out,step='5']=process.argv.slice(2)
const origin=new URL(base)
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname))
const allowed=new Set([origin.origin])
if(preview){const u=new URL(preview);assert.equal(u.hostname,"127.0.0.1");allowed.add(u.origin)}
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({isMobile:touch,hasTouch:touch,viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'})
await ctx.route('**/*',r=>allowed.has(new URL(r.request().url()).origin)&&r.request().method()==='GET'?r.continue():r.abort())
const results=[]
ctx.setDefaultTimeout(10000)
ctx.on('weberror',e=>results.push({error:e.error().message,url:e.page()?.url()}))
const p=await ctx.newPage()
const params=()=>new URL(p.url()).searchParams
const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
const go=async(view,folder='full')=>{
 await p.goto(base+'/'+folder+'/studio.html?view='+view)
 await p.locator('#studio-content').waitFor()
 await tick()
}
async function check(label,fn,active=p){
 try{await fn();results.push({name:label,url:active.url()})}
 catch(e){results.push({name:label,url:active.url(),error:e.message.slice(0,620)});await active.screenshot({path:join(out,name+'-fail-'+results.length+'.png')}).catch(()=>{})}
}
const l=s=>p.locator(s)
const click=async selector=>{await l(selector).first().click();await tick()}
try{
 await run({p,ctx,step,base,params,tick,go,check,l,click})
}finally{
 await browser.close()
 writeFileSync(join(out,name+'.json'),JSON.stringify(results,null,2))
 const failures=results.filter(r=>r.error)
 console.log(results.length,'checks',failures)
 if(failures.length)process.exitCode=1
}
}
