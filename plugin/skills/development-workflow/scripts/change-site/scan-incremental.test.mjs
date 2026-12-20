import test from 'node:test'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,writeFileSync,rmSync,readdirSync,readFileSync} from 'node:fs'
import {scanProject} from './scan-project.mjs'
import {scanSession,forgetScan} from './scan-incremental.mjs'
function fixture(t){
 const folder=mkdtempSync(join(tmpdir(),'genora-rescan-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const root=join(folder,'repo'),home=join(folder,'home')
 mkdirSync(home);mkdirSync(root)
 const write=(name,body)=>{mkdirSync(dirname(join(root,name)),{recursive:true});writeFileSync(join(root,name),body)}
 write('src/main.js',"import {unit} from './unit.js';export function main(){return unit()}")
 write('src/unit.js',"export function unit(){return 1}")
 write('app/page.tsx',"export default function Catalog(){return <div/>}")
 write('app/api/loans/route.ts',"import {unit} from '../../../src/unit';export function GET(){return unit()}")
 write('database/schema.sql','CREATE TABLE loans(id int PRIMARY KEY);')
 write('tests/main.test.mjs',"import {main} from '../src/main.js';test('result',()=>assert.equal(main(),1))")
 write('.env','CREDENTIALS_EXCLUDED')
 const run=(options={})=>{
  const report=scanProject(root,{...options,session:scanSession(root,options,{home})})
  const {incremental,...scan}=report
  assert.deepEqual(scan,scanProject(root,options))
  assert.doesNotMatch(JSON.stringify(incremental),/CREDENTIALS_EXCLUDED|\.env/)
  return incremental
 }
 return {root,write,run,home}
}
test('same-size changes invalidate their module, dependency impacts and schema without changing scan semantics',t=>{
 const {run,write,root,home}=fixture(t)
 const a=run(),b=run()
 assert.equal(a.mode,'full')
 assert.equal(a.stored,true)
 assert.equal(b.mode,'incremental')
 assert.ok(b.metrics.modulesReused>0)
 assert.equal(b.metrics.modulesParsed,0)
 assert.equal(b.metrics.databaseReused,true)
 assert.deepEqual(b.impact.affected,[])
 write('src/unit.js',"export function unit(){return 2}")
 const c=run()
 assert.deepEqual(c.impact.changed,['src/unit.js'])
 assert.ok(c.impact.affected.includes('src/main.js'))
 assert.ok(c.metrics.modulesReused>0)
 assert.ok(c.metrics.modulesParsed>0)
 assert.ok(c.metrics.impactTokens>0)
 write('database/schema.sql','CREATE TABLE books(id int PRIMARY KEY);')
 assert.equal(run().metrics.databaseReused,false)
 assert.equal(forgetScan(root,{},{home}),true)
 assert.equal(run().mode,'full')
 t.diagnostic(JSON.stringify({first:a.metrics,repeated:b.metrics,oneEdit:c.metrics}))
})
test('scope changes, configuration, damaged cache and deleted dependencies force safe full discovery',t=>{
 const {run,write,root,home}=fixture(t)
 run()
 const dir=join(home,'.genora/scan-cache')
 const file=join(dir,readdirSync(dir).find(s=>s.endsWith('.bin')))
 const data=readFileSync(file)
 data[data.length-1]^=1
 writeFileSync(file,data)
 assert.equal(run().mode,'full')
 write('tsconfig.json','{}')
 assert.equal(run().mode,'full')
 write('tsconfig.json','{"compilerOptions":{"baseUrl":"."}}')
 assert.equal(run().mode,'full')
 assert.equal(run({products:['all']}).mode,'full')
 rmSync(join(root,'src/unit.js'))
 const r=run()
 assert.ok(r.impact.removed.includes('src/unit.js'))
 assert.ok(r.impact.affected.includes('src/main.js'))
 assert.equal(r.mode,'full')
})

test('in-place edits to backend, native and project files cannot disappear from the delta',t=>{
 const {run,write}=fixture(t)
 const paths=['api/entry.php','tests/invoice.test.rb','src/main.cpp','src/test.c','src/main.fs','app/Lab.csproj']
 for(const path of paths)write(path,'before')
 run()
 for(const path of paths)write(path,'after!')
 const r=run()
 assert.deepEqual(r.impact.changed,paths.sort())
 assert.equal(r.mode,'full')
})

test('failing to publish a scan never advances the reusable baseline',t=>{
 const {root,write,home}=fixture(t)
 const invoke=name=>spawnSync(process.execPath,[join(import.meta.dirname,'tools.mjs'),'scan',root,join(home,name),'--incremental'],{
  windowsHide:true,encoding:'utf8',env:{...process.env,USERPROFILE:home,HOME:home}})
 const first=invoke('initial.json')
 assert.equal(first.status,0,first.stderr)
 write('src/unit.js','export function unit(){return 9}')
 assert.notEqual(invoke('initial.json').status,0)
 const second=invoke('second.json')
 assert.equal(second.status,0,second.stderr)
 assert.deepEqual(JSON.parse(readFileSync(join(home,'second.json'))).incremental.impact.changed,['src/unit.js'])
})

import {scanEngineDigest} from './scan-incremental.mjs'
test('bundled parser, lock and resolver versions affect cache identity',t=>{
 const {root,write}=fixture(t)
 for(const name of ['tree-sitter-kotlin.wasm','package-lock.json','scanner-distribution.json','resolver.mjs']){
  write(name,'a')
  const hash=scanEngineDigest(root)
  write(name,'b')
  assert.notEqual(scanEngineDigest(root),hash)
 }
})
test('cache and full scan agree across multi-language reuse, moves, deletes and aborted writes',t=>{
 const {root,write,run,home}=fixture(t)
 write('cart.py','from pricing import cost\ndef checkout(): return cost()')
 write('pricing.py','def cost(): return 10')
 run()
 assert.equal(run().metrics.languageReused,2)
 write('pricing.py','def cost(): return 20')
 assert.equal(run().metrics.languageReused,0)
 rmSync(join(root,'pricing.py'))
 write('other.py','def cost(): return 20')
 assert.equal(run().metrics.languageReused,0)
 const session=scanSession(root,{deferCache:true},{home})
 const delayed=scanProject(root,{session})
 write('cart.py','from other import cost\ndef checkout(): return cost()')
 assert.equal(session.commit(),false)
 assert.equal(delayed.incremental.reason,'source changed')
 assert.ok(delayed.incremental.retryRequired)
 assert.ok(delayed.incremental.limits.some(s=>s.includes('Retry a full scan')))
 assert.ok(run().impact.changed.includes('cart.py'))
 const held=scanSession(root,{deferCache:true},{home})
 const report=scanProject(root,{session:held})
 write('new.js','export const unrelated=1')
 assert.equal(held.commit(),false)
 assert.equal(report.incremental.retryRequired,true)
 rmSync(join(root,'other.py'))
 assert.equal(run().metrics.languageReused,0)
})

import {cacheStore} from './scan-cache-store.mjs'
import {createHash} from 'node:crypto'
import {realpathSync} from 'node:fs'
test('different engine revisions never feed prior edges into impact or symbol deltas',t=>{
 const {run,root,home}=fixture(t)
 run()
 const key=createHash('sha256').update(JSON.stringify([[],'','SCR-',[],''])).digest('hex')
 const store=cacheStore(realpathSync(root),key,{home})
 const {value}=store.load()
 value.engine='previous'
 assert.ok(store.save(value))
 const r=run()
 assert.equal(r.mode,'full')
 assert.equal(r.reason,'engine changed')
 assert.ok(r.limits.some(s=>s.includes('No comparable baseline')))
 assert.equal(r.metrics.modulesReused,0)
})

test('warm baseline identity follows resolved parser binaries outside the project',t=>{
 const {root,home,write}=fixture(t)
 const digest=()=>scanEngineDigest(home,name=>join(root,name.replaceAll('/','_')))
 for(const rel of ['web-tree-sitter','web-tree-sitter_tree-sitter.wasm','typescript']){
  write(rel,'working')
  const before=digest()
  write(rel,'corrupt')
  assert.notEqual(digest(),before)
  rmSync(join(root,rel))
  assert.notEqual(digest(),before)
 }
})

test('one process reuses its loaded scanner but invalidates damaged, removed and replaced parser payloads',t=>{
 const {root,write}=fixture(t)
 const memo={files:new Map()},resolve=()=>join(root,'runtime.js')
 const digest=()=>scanEngineDigest(root,resolve,memo)
 write('runtime.js','live')
 write('tree-sitter-kotlin.wasm','123')
 const a=digest()
 assert.equal(a,digest())
 write('tree-sitter-kotlin.wasm','4567')
 const b=digest()
 assert.notEqual(b,a)
 rmSync(join(root,'runtime.js'))
 assert.notEqual(b,digest())
 write('runtime.js','live')
 assert.equal(digest(),b)
 assert.ok(memo.files.size<=8)
})
