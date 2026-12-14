import {chromium} from 'playwright'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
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
async function check(label,fn){
 try{await fn();results.push({name:label,url:p.url()})}
 catch(e){results.push({name:label,url:p.url(),error:e.message.slice(0,620)});await p.screenshot({path:join(out,name+'-fail-'+results.length+'.png')}).catch(()=>{})}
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
