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
