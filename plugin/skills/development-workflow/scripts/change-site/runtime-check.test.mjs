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

import {scannerIssues} from './runtime-check.mjs'
test('incomplete language payloads explain which part to restore, older installations stay valid',()=>{
 const spec=installation(import.meta.dirname)
 assert.deepEqual(scannerIssues(spec),[])
 assert.deepEqual(scannerIssues({...spec,pkg:{}}),[])
 assert.match(scannerIssues({...spec,dir:join(import.meta.dirname,'missing')})[0],/Reinstall/)
 assert.ok(scannerIssues(spec,join(import.meta.dirname,'missing')).some(i=>i.includes('tree-sitter.wasm')&&i.includes('offline kit')))
})

import {ensure} from './studio-runtime.mjs'
test('invalid grammar metadata fails before any attempt to bootstrap npm',t=>{
 const dir=mkdtempSync(join(tmpdir(),'genora metadata '))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 writeFileSync(join(dir,'scanner-distribution.json'),'null')
 const spec={...installation(import.meta.dirname),dir}
 assert.match(scannerIssues(spec)[0],/Scanner inventory/)
 assert.throws(()=>ensure(spec),/Reinstall/)
})

import {scannerNodeArgs} from './runtime-check.mjs'
test('CLI scanner child can load a Kotlin sample without optimizing the large generated parser',()=>{
 const code=`import {parseLanguages} from './language-pass.mjs'
 const r=parseLanguages(new Map([['Lib.kt','fun fetchNumber() = 2\\nfun checkout() = fetchNumber()\\n']]),new Map())
 if(r.calls.length!==1)throw Error('No call resolved')
 await new Promise(done=>setTimeout(done,650))
 console.log(process.resourceUsage().maxRSS)`
 const r=spawnSync(process.execPath,[...scannerNodeArgs,'--input-type=module','-e',code],
  {cwd:import.meta.dirname,encoding:'utf8',timeout:15000})
 assert.equal(r.status,0,r.stderr)
 assert.ok(Number(r.stdout)>0&&Number(r.stdout)<384*1024,'Kotlin peak exceeds 384 MiB')
})

import {readFileSync,copyFileSync} from 'node:fs'
test('a verified two-parser checkpoint can roll back without weakening the current seven-parser kit',t=>{
 const dir=mkdtempSync(join(tmpdir(),'previous-grammars-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const spec={...installation(import.meta.dirname),dir}
 const metadata=JSON.parse(readFileSync(join(import.meta.dirname,'scanner-distribution.json'),'utf8'))
 const names=['tree-sitter-python.wasm','tree-sitter-kotlin.wasm']
 const former={notice:'f6e3dcd3242886ad1fd5c1e0402f25311a3f1d79a95ebd1108a829a3d72a45a4',
  grammars:Object.fromEntries(names.map(n=>[n,metadata.grammars[n]])),runtime:metadata.runtime}
 const write=meta=>writeFileSync(join(dir,'scanner-distribution.json'),JSON.stringify(meta,null,2)+'\n')
 write(former)
 for(const n of names)copyFileSync(join(import.meta.dirname,n),join(dir,n))
 assert.deepEqual(scannerIssues(spec),[])
 write({...former,notice:metadata.notice})
 assert.ok(scannerIssues(spec).some(x=>x.includes('tree-sitter-go.wasm')))
 write(former)
 writeFileSync(join(dir,'grammar-inventory.mjs'),'')
 assert.ok(scannerIssues(spec).some(x=>x.includes('tree-sitter-go.wasm')))
 write(metadata)
 assert.ok(scannerIssues(spec).some(x=>x.includes('tree-sitter-go.wasm')))
 writeFileSync(join(dir,'tree-sitter-python.wasm'),'damaged')
 assert.ok(scannerIssues(spec).some(x=>x.includes('tree-sitter-python.wasm')))
})
