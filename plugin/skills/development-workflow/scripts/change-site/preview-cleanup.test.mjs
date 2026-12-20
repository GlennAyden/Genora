import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,utimesSync,existsSync,readFileSync,rmSync,realpathSync,symlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {prunePreviews} from './preview-cleanup.mjs'
import {registerPreview} from './local-privacy.mjs'

const old=new Date(Date.now()-7200000)
const departed=spawnSync(process.execPath,['-e','process.exit(0)'],{windowsHide:true}).pid
function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'studio-prune-')))
 t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:3}))
 const base=join(home,'.genora','4.4.0')
 mkdirSync(base,{recursive:true})
 function preview(key,changes={}){
  const name='preview-'+key,dir=join(base,name),assets=join(dir,'assets'),ticket=join(base,'.'+name+'.owner.json')
  mkdirSync(assets,{recursive:true})
  registerPreview(base,dir,home)
  const data=JSON.parse(readFileSync(ticket,'utf8'))
  assert.equal(data.cleanupVersion,1)
  writeFileSync(ticket,JSON.stringify({...data,pid:departed,started:+old,...changes}))
  const map=join(dir,'live-map.json'),js=join(assets,'studio.js')
  writeFileSync(js,'generated')
  writeFileSync(map,'{}')
  for(const path of [ticket,map,js,assets,dir])utimesSync(path,old,old)
  return {dir,ticket,assets,map,js}
 }
 return {home,base,preview}
}
test('remove only expired, opted-in, abandoned output under the current managed version',async t=>{
 const {home,base,preview}=fixture(t)
 const stale=preview('ABC123')
 const keep=[preview('DEF234',{pid:process.pid}),preview('GHI345',{started:Date.now()}),
  preview('JKL456',{cleanupVersion:undefined}),preview('MNO567',{pid:0}),preview('PQR678',{project:'invalid'}),preview('VWX901',{host:'not-this-host.invalid'})]
 const unknown=preview('STU789')
 rmSync(unknown.ticket)
 const recovery=join(home,'.genora','recovery-v1')
 mkdirSync(recovery)
 const runtime=join(base,'abc123456789')
 mkdirSync(runtime)
 assert.equal(await prunePreviews(base,home),1)
 for(const file of [stale.dir,stale.ticket])assert.ok(!existsSync(file))
 for(const p of keep)assert.ok(existsSync(p.dir)&&existsSync(p.ticket))
 for(const file of [unknown.dir,recovery,runtime])assert.ok(existsSync(file))
 assert.equal(await prunePreviews(base,home),0)
})
test('refuse unexpected contents, recently modified files, malformed records and directory links',async t=>{
 const {home,base,preview}=fixture(t)
 const a=preview('AAA111'),b=preview('BBB222'),c=preview('CCC333'),d=preview('DDD444')
 writeFileSync(join(a.dir,'notes.md'),'not generated')
 utimesSync(a.dir,old,old)
 writeFileSync(b.js,'recent')
 writeFileSync(c.ticket,'{')
 utimesSync(c.ticket,old,old)
 const external=join(home,'source')
 mkdirSync(external)
 writeFileSync(join(external,'keep.txt'),'preserve')
 symlinkSync(external,join(d.assets,'attachments'),process.platform==='win32'?'junction':'dir')
 utimesSync(d.assets,old,old)
 assert.equal(await prunePreviews(base,home),0)
 for(const row of [a,b,c,d])assert.ok(existsSync(row.js)&&existsSync(row.ticket))
 assert.equal(readFileSync(join(external,'keep.txt'),'utf8'),'preserve')
})
test('opt-out and an untrusted location leave the cache untouched',async t=>{
 const {home,base,preview}=fixture(t)
 const row=preview('FFF666')
 const prior=process.env.GENORA_PREVIEW_CLEANUP
 try{
  process.env.GENORA_PREVIEW_CLEANUP='off'
  assert.equal(await prunePreviews(base,home),0)
 }finally{
  if(prior===undefined)delete process.env.GENORA_PREVIEW_CLEANUP
  else process.env.GENORA_PREVIEW_CLEANUP=prior
 }
 assert.equal(await prunePreviews(base,join(home,'other')),0)
 assert.ok(existsSync(row.js)&&existsSync(row.ticket))
})
