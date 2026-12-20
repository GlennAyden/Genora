// Integration harness. Only a temporary local project and loopback URLs.
import {execFileSync,spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

export const runCLI=(...args)=>execFileSync(process.execPath,['open.mjs',...args],{cwd:import.meta.dirname,windowsHide:true,encoding:'utf8',timeout:110000,maxBuffer:24*1024*1024}).trim()
export async function visitStudio(room,visit,{readOnly=true}={}){
 const executablePath=process.env.GENORA_TEST_CHROMIUM
 const browser=await chromium.launch(executablePath?{executablePath,headless:true}:{channel:process.env.GENORA_BROWSER||'chrome',headless:true})
 const errors=[]
 const child=spawn(process.execPath,['open.mjs',room,...(readOnly?['--read-only']:[]),'--port','0'],{cwd:import.meta.dirname,stdio:['ignore','pipe','inherit'],windowsHide:true})
 const timer=setTimeout(()=>child.kill(),150000)
 try{
  for await(const line of createInterface({input:child.stdout})){
   if(!line.startsWith('Genora Studio http://127.0.0.1:'))continue
   const url=line.split(' ').at(-1)
   const p=await browser.newPage({viewport:{width:1440,height:930}})
   p.setDefaultTimeout(10000)
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',r=>{
    const u=r.request().url()
    if(!/^https?:/.test(u)||u.startsWith(url))return r.continue()
    errors.push('Unexpected network request')
    return r.abort()
   })
   await visit(p,view=>p.goto(url+'studio.html?view='+view))
   assert.deepEqual(errors,[])
   return
  }
  throw Error('Studio did not start')
 }catch(e){
  if(errors.length)console.error(errors.slice(0,4))
  throw e
 }finally{
  clearTimeout(timer)
  if(child.exitCode===null&&child.signalCode===null){const end=once(child,'exit');child.kill();await end}
  await browser.close()
 }
}
