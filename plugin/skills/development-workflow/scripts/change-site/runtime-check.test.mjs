import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {installation,locate,supported,expectsCompiler} from './runtime-check.mjs'
test('minimum Node and incomplete cache detection',t=>{
 assert.equal(supported('v22.11.0'),false)
 assert.ok(supported('22.12.0')&&supported('24.0.1'))
 const root=mkdtempSync(join(tmpdir(),'doctor-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const spec=installation(import.meta.dirname,root)
 mkdirSync(spec.root);writeFileSync(join(spec.root,'.ready'),'ready')
 assert.equal(locate(spec).state,'invalid')
})
test('doctor and metadata do not bootstrap dependencies in an empty profile',t=>{
 const home=mkdtempSync(join(tmpdir(),'doctor no npm-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const env={...process.env,HOME:home,USERPROFILE:home,npm_config_offline:'true'}
 for(const k of Object.keys(env))if(k.toLowerCase()==='path')env[k]=home
 for(const arg of ['doctor','supply','standard','guide']){
  const r=spawnSync(process.execPath,[join(import.meta.dirname,'open.mjs'),arg,'list'].slice(0,['guide','standard'].includes(arg)?3:2),{env,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  if(arg==='doctor'){
   const d=JSON.parse(r.stdout)
   assert.equal(d.runtime.state,'missing')
   assert.equal(d.npm,null)
   assert.equal(d.offlineReady,false)
  }
  if(arg==='supply')assert.ok(JSON.parse(r.stdout).total>0)
 }
 assert.ok(!existsSync(join(home,'.genora')))
})

test('module checks for an older checkpoint do not require the new analysis compiler',()=>{
 const candidate=installation(import.meta.dirname)
 assert.equal(expectsCompiler(candidate),true)
 const {typescript,...dependencies}=candidate.pkg.dependencies
 assert.ok(typescript)
 assert.equal(expectsCompiler({pkg:{dependencies}}),false)
})
