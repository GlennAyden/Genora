import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,copyFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {livePreview} from './live.mjs'

const digest=body=>createHash('sha256').update(body).digest('hex').slice(0,16)
function state(view){
 let output
 view.handle('/_gw/state',{setHeader(){},end:body=>{output=body}})
 return JSON.parse(output)
}
async function until(view,condition){
 const end=Date.now()+15000
 do{
  const value=state(view)
  if(!value.refreshing&&condition(value))return value
  await delay(40)
 }while(Date.now()<end)
 assert.fail('Expected refresh did not complete. '+JSON.stringify(state(view)))
}

test('read-only live preview keeps last successful source revision through failure and recovers',async t=>{
 const base=mkdtempSync(join(tmpdir(),'genora-refresh-')),src=join(base,'.room'),bin=join(base,'bin')
 let view
 t.after(()=>{view?.close();rmSync(base,{recursive:true,force:true,maxRetries:3})})
 for(const dir of [src,bin,join(src,'.genora')])mkdirSync(dir)
 const old=join(src,'.genora','index.json'),file=join(src,'product.md')
 writeFileSync(old,'baseline')
 writeFileSync(file,'draft')
 writeFileSync(join(bin,'cli-errors.mjs'),'')
 copyFileSync(join(import.meta.dirname,'live-client.js'),join(bin,'live-client.js'))
 // Exercise the real watcher, IPC and publication lifecycle without rebuilding
 // the entire front end for every save. Send revision *before* simulated failure.
 writeFileSync(join(bin,'build.mjs'),`
  import {readFileSync,writeFileSync} from 'node:fs'
  import {join} from 'node:path'
  import {createHash} from 'node:crypto'
  const [,,flag,root,outFlag,out]=process.argv
  const body=readFileSync(join(root,'product.md'),'utf8')
  const sourceRevision=createHash('sha256').update(body).digest('hex').slice(0,16)
  process.send({paths:[],sourceRevision})
  if(process.env.GENORA_READ_ONLY!=='1'||body==='invalid')process.exitCode=1
  else{
   writeFileSync(join(out,'live-map.json'),'{}')
   writeFileSync(join(out,'index.html'),body)
  }
 `)
 await assert.rejects(livePreview({base,src,bin,readOnly:true,rest:['--sync']}),/--read-only/)
 view=await livePreview({base,src,bin,readOnly:true,rest:[]})
 assert.equal(state(view).sourceRevision,digest('draft'))
 assert.equal(view.editRevision(),false)
 const initial=view.snapshot()
 for(const value of ['decision','roadmap','task','phase']){
  writeFileSync(file,value)
  await until(view,row=>row.sourceRevision===digest(value))
  assert.equal(readFileSync(join(view.current(),'index.html'),'utf8'),value)
 }
 assert.ok(view.inject(Buffer.from('draft'),'index.html',initial).toString().includes(digest('draft')))
 const working=state(view)
 writeFileSync(file,'invalid')
 const stale=await until(view,row=>row.failed)
 assert.equal(stale.revision,working.revision)
 assert.equal(stale.sourceRevision,digest('phase'))
 assert.equal(readFileSync(join(view.current(),'index.html'),'utf8'),'phase')
 writeFileSync(file,'final')
 const final=await until(view,row=>row.sourceRevision===digest('final'))
 assert.equal(final.failed,false)
 assert.notEqual(final.revision,working.revision)
 assert.equal(readFileSync(old,'utf8'),'baseline')
})

test('stale notice identifies the loaded revision and never reloads a failed build',async()=>{
 let notice,visibility,reloads=0
 const data={revision:'active',sourceRevision:digest('current')}
 const response={revision:'active',failed:true}
 const document={currentScript:{dataset:data},addEventListener(k,f){visibility=f},
  createElement(){return {setAttribute(){},style:{},remove(){notice=null}}},
  body:{append(el){notice=el}}}
 runInNewContext(readFileSync(join(import.meta.dirname,'live-client.js'),'utf8'),{
  document,window:{addEventListener(){}},location:{reload(){reloads++}},
  fetch:async()=>({json:async()=>response}),clearTimeout(){},setTimeout(){}
 })
 await delay(0)
 assert.match(notice.textContent,/Update failed/)
 assert.ok(notice.textContent.includes(data.sourceRevision))
 assert.equal(reloads,0)
 response.failed=false
 response.indexUpdated=true
 await visibility()
 assert.match(notice.textContent,/newer project scan/)
 assert.ok(notice.textContent.includes(data.sourceRevision))
 assert.equal(reloads,0)
 response.revision='recovered'
 await visibility()
 assert.equal(reloads,1)
})
