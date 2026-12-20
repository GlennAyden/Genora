import test from 'node:test'
import assert from 'node:assert/strict'
import {chmodSync,existsSync,linkSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,symlinkSync,truncateSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {cacheStore} from './scan-cache-store.mjs'

function fixture(t){
 const base=realpathSync(mkdtempSync(join(tmpdir(),'genora-scan-cache-')))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const home=join(base,'profile'),root=join(base,'project'),other=join(base,'sibling')
 for(const dir of [root,other,home])mkdirSync(dir,{mode:0o700})
 const dir=join(home,'.genora','scan-cache')
 const store=(scope='web',project=root)=>cacheStore(project,scope,{home})
 const bins=()=>readdirSync(dir).filter(name=>name.endsWith('.bin')).map(name=>join(dir,name))
 return {home,root,other,dir,bins,store}
}

test('module cache is lazy, outside the checkout and preserves maps and sets with fresh nonces',t=>{
 const {root,dir,bins,store}=fixture(t)
 const facts={names:new Map([['sample_function_name',new Set(['entry','dependency'])]])}
 const cache=store()
 assert.deepEqual(cache.load(),{state:'cold'})
 assert.ok(!existsSync(dir))
 assert.ok(cache.save(facts))
 const [file]=bins(),before=readFileSync(file)
 assert.equal(before.includes('sample_function_name'),false)
 assert.deepEqual(store().load(),{state:'ready',value:facts})
 assert.ok(cache.save(facts))
 assert.notDeepEqual(readFileSync(file),before)
 assert.equal(bins().length,1)
 assert.deepEqual(readdirSync(root),[])
 assert.ok(cache.clear())
 assert.ok(cache.clear())
 assert.deepEqual(cache.load(),{state:'cold'})
})

test('authenticated entries reject substitution between product scopes and project roots',t=>{
 const {other,bins,store}=fixture(t)
 const first=store(),second=store('api'),third=store('web',other)
 assert.ok(first.save({count:9}))
 const [file]=bins()
 assert.ok(second.save({count:4}))
 assert.ok(third.save({count:3}))
 for(const path of bins())if(path!==file)writeFileSync(path,readFileSync(file))
 assert.equal(second.load().state,'invalid')
 assert.equal(third.load().state,'invalid')
 assert.equal(bins().length,3)
 assert.ok(second.clear())
 assert.deepEqual(first.load().value,{count:9})
})

test('wrong versions, damaged tags and oversized files fall back without destructive recovery',t=>{
 const {bins,store}=fixture(t)
 const cache=store()
 assert.ok(cache.save({previous:1}))
 const [path]=bins(),saved=readFileSync(path)
 for(const offset of [0,1,15,saved.length-1]){
  const corrupt=Buffer.from(saved)
  corrupt[offset]^=1
  writeFileSync(path,corrupt)
  assert.equal(cache.load().state,'invalid')
  assert.deepEqual(readFileSync(path),corrupt)
 }
 truncateSync(path,24*1024*1024+1)
 assert.equal(cache.load().state,'invalid')
 assert.ok(cache.save({fresh:true}))
 assert.equal(cache.save({fn(){}}),false)
 assert.equal(cache.save({oversize:Buffer.alloc(24*1024*1024)}),false)
 assert.deepEqual(cache.load().value,{fresh:true})
})

test('unsafe links and cache folders inside the scanned root are never used',t=>{
 const {other,home,root,dir,store}=fixture(t)
 const nested=cacheStore(root,'web',{home:root})
 assert.equal(nested.load().state,'unavailable')
 assert.equal(nested.save({}),false)
 assert.equal(existsSync(join(root,'.genora')),false)
 mkdirSync(join(home,'.genora'),{mode:0o700})
 symlinkSync(other,dir,process.platform==='win32'?'junction':'dir')
 const cache=store()
 assert.equal(cache.save({}),false)
 assert.equal(cache.clear(),false)
 assert.equal(cache.load().state,'unavailable')
 assert.deepEqual(readdirSync(other),[])
})

test('hard-linked files, unsafe key permissions and damaged keys are not silently replaced',t=>{
 const {home,dir,bins,store}=fixture(t)
 const cache=store()
 assert.ok(cache.save({n:1}))
 const key=join(dir,'.key')
 if(process.platform!=='win32'){
  assert.equal(lstatSync(key).mode&0o077,0)
  chmodSync(key,0o644)
  assert.equal(cache.load().state,'unavailable')
  chmodSync(key,0o600)
 }
 writeFileSync(key,Buffer.from([1,2]))
 assert.equal(cache.load().state,'unavailable')
 assert.equal(cache.save({n:2}),false)
 assert.equal(lstatSync(key).size,2)
 const [file]=bins()
 linkSync(file,join(home,'other.bin'))
 assert.equal(cache.load().state,'unavailable')
 assert.equal(cache.save({n:3}),false)
 assert.equal(cache.clear(),false)
 assert.ok(existsSync(file))
})

import {spawnSync} from 'node:child_process'
test('competing process sees only complete slots and cannot race publish or clear',t=>{
 const {root,home,store,dir}=fixture(t),slot=store()
 assert.ok(slot.save({generation:'first'}))
 let child
 const saved=slot.save({generation:'second'},{stage:step=>{
  if(step!=='publishing')return
  child=spawnSync(process.execPath,['--input-type=module','-e',[
   "import {cacheStore} from './scan-cache-store.mjs'",
   "const [root,home]=process.argv.slice(1),slot=cacheStore(root,'web',{home})",
   "const observations=Array.from({length:12},()=>slot.load().value.generation)",
   "console.log(JSON.stringify({observations,saved:slot.save({generation:'racer'}),cleared:slot.clear()}))"
  ].join('\n'),root,home],{cwd:import.meta.dirname,encoding:'utf8',timeout:20000})
 }})
 assert.equal(child.status,0,child.stderr)
 assert.deepEqual(JSON.parse(child.stdout),{observations:Array(12).fill('first'),saved:false,cleared:false})
 assert.ok(saved)
 assert.equal(slot.load().value.generation,'second')
 assert.ok(!readdirSync(dir).some(f=>f.endsWith('.lock')))
})
test('a contender becoming active or a changed staging file cancels a delayed commit',t=>{
 const {store,dir}=fixture(t),a=store(),b=store()
 assert.ok(a.save({n:1}))
 assert.equal(a.save({n:2},{stage:step=>{if(step==='verified')b.save({n:3})}}),false)
 assert.equal(a.load().value.n,3)
 assert.equal(a.save({n:4},{stage:step=>{
  if(step==='verified')writeFileSync(join(dir,readdirSync(dir).find(f=>f.endsWith('.tmp'))),'damaged')
 }}),false)
 assert.equal(a.load().value.n,3)
})

test('a generation switch between lookup and opening retries the new complete slot',t=>{
 const {store}=fixture(t),writer=store(),reader=store()
 assert.ok(writer.save({n:1}))
 let attempts=0
 const next=reader.load({stage:(_,attempt)=>{
  attempts++
  if(!attempt)assert.ok(writer.save({n:2}))
 }})
 assert.equal(attempts,2)
 assert.deepEqual(next,{state:'ready',value:{n:2}})
 const churn=reader.load({stage:(_,attempt)=>writer.save({n:3+attempt})})
 assert.equal(churn.state,'unavailable')
 assert.equal(reader.load().value.n,5)
})

import {hostname} from 'node:os'
test('a verified stopped process releases its slot. Live, unknown and competing owners stay untouched',t=>{
 const {store,bins}=fixture(t),cache=store()
 assert.ok(cache.save({n:1}))
 const file=bins()[0]+'.lock'
 const dead=spawnSync(process.execPath,['-e','process.stdout.write(String(process.pid))'],{encoding:'utf8'})
 assert.equal(dead.status,0)
 const token=pid=>JSON.stringify({pid,host:hostname(),id:'1'.repeat(32)})
 const stopped=token(Number(dead.stdout))
 for(const text of [token(process.pid),'partial',stopped.replace(hostname(),'other-host')]){
  writeFileSync(file,text,{mode:0o600})
  assert.ok(!store().save({n:2}))
  for(const reader of [store(),store()])assert.equal(reader.load().value.n,1)
  assert.equal(readFileSync(file,'utf8'),text)
 }
 writeFileSync(file,stopped)
 writeFileSync(file+'.claim','unverified',{mode:0o600})
 assert.ok(!cache.save({n:3}))
 assert.equal(readFileSync(file,'utf8'),stopped)
 rmSync(file+'.claim')
 assert.ok(cache.save({n:4}))
 assert.ok(!existsSync(file)&&!existsSync(file+'.claim'))
 assert.equal(store().load().value.n,4)
})

import {utimesSync} from 'node:fs'
import {checksum} from './checkpoints.mjs'
test('retention only reclaims old authenticated staging files of a stopped local process',t=>{
 const {store,other,dir,bins}=fixture(t),cache=store()
 assert.ok(cache.save({n:1}))
 const [slot]=bins(),data=readFileSync(slot)
 const dead=spawnSync(process.execPath,['-e','process.stdout.write(String(process.pid))'],{encoding:'utf8'})
 assert.equal(dead.status,0)
 const tmp=(id,pid=dead.stdout)=>slot+'.'+checksum(hostname()).slice(0,12)+'.'+pid+'.'+id.repeat(32)+'.tmp'
 const expired=tmp('a'),active=tmp('b',process.pid),fresh=tmp('c'),foreign=tmp('d'),outside=join(other,'user'),linked=tmp('e')
 for(const file of [expired,active,fresh,foreign,outside,join(dir,'user.tmp')]){
  writeFileSync(file,file===foreign?'user':data,{mode:0o600})
  if(file!==fresh)utimesSync(file,1,1)
 }
 linkSync(outside,linked)
 assert.equal(cache.prune(),1)
 assert.ok(!existsSync(expired))
 for(const file of [slot,active,fresh,foreign,outside,linked,join(dir,'user.tmp')])assert.ok(existsSync(file))
 assert.equal(cache.load().value.n,1)
 assert.deepEqual(readFileSync(outside),data)
})
