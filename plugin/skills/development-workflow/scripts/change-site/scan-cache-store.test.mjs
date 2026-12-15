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
