import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {linkSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir,hostname} from 'node:os'
import {join} from 'node:path'
import {baselineHashes,project,replace} from './project.mjs'
import {checksum} from './checkpoints.mjs'

function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'genora-source-')))
 const root=join(home,'.room'),file=join(root,'validation.md')
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 mkdirSync(root)
 const original='# Validation\r\n'
 writeFileSync(file,original)
 writeFileSync(join(root,'product.md'),'Plan')
 writeFileSync(join(root,'engineering.md'),'Code')
 const cli=(...args)=>{
  const result=spawnSync(process.execPath,[join(import.meta.dirname,'tools.mjs'),'baseline',root,...args],{
   encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}
  })
  if(result.status!==0)throw Error(result.stderr)
  return result.stdout
 }
 return {root,home,file,original,cli}
}

test('baseline CLI previews omitted keys, requires explicit replacement and rejects empty input',t=>{
 const {home,root,file,cli}=fixture(t)
 cli('--apply','product.md')
 cli('--apply','product.md','engineering.md')
 const before=readFileSync(file)
 assert.doesNotMatch(before.toString(),/(?<!\r)\n/)
 assert.deepEqual(project(root).model.baseline,{'product.md':checksum('Plan'),'engineering.md':checksum('Code')})
 writeFileSync(join(root,'product.md'),'Revised')
 const listing=()=>readdirSync(home,{recursive:true}).sort()
 const files=listing()
 const report=JSON.parse(cli('--apply','product.md','--dry-run'))
 assert.deepEqual(report,{dryRun:true,removed:['engineering.md'],requiresReplace:true,added:[],changed:['product.md'],unchanged:[]})
 assert.throws(()=>cli('--apply','product.md'),/--replace/)
 assert.throws(()=>cli('--apply','--replace'),/setidaknya satu/)
 assert.throws(()=>cli('--apply','validation.md'),/sirkular/)
 assert.deepEqual(readFileSync(file),before)
 assert.deepEqual(listing(),files)
 cli('--apply','--replace','product.md')
 assert.deepEqual(project(root).model.baseline,{'product.md':checksum('Revised')})
 const output=join(home,'saved.json')
 cli(output,'engineering.md')
 assert.deepEqual(JSON.parse(readFileSync(output)),{'engineering.md':checksum('Code')})
})

test('stale hashes, simultaneous edits and same-size substitutions cannot weaken a legacy baseline',t=>{
 const {root,file}=fixture(t)
 const original='~~~gramework-baseline\n{"product.md":"old"}\n~~~\n'
 writeFileSync(file,original)
 const input=project(root)
 const proposal=baselineHashes(root,['engineering.md'])
 assert.throws(()=>input.saveBaseline(proposal),/--replace/)
 writeFileSync(join(root,'engineering.md'),'New code')
 assert.throws(()=>input.saveBaseline(proposal,{replace:true}),/baseline berubah/)
 assert.equal(readFileSync(file,'utf8'),original)
 writeFileSync(file,'External change')
 assert.throws(()=>input.saveBaseline(baselineHashes(root,['product.md'])),/Sumber berubah/)
 assert.equal(readFileSync(file,'utf8'),'External change')
})

test('link aliases and another writer lock cannot be overwritten, and a no-op never stages',t=>{
 const {root,home,file,original}=fixture(t)
 replace(file,original,original)
 assert.deepEqual(readdirSync(home),['.room'])
 const lock=file+'.genora.lock'
 writeFileSync(lock,'Another process')
 assert.throws(()=>replace(file,original,'new'),/EEXIST/)
 assert.equal(readFileSync(lock,'utf8'),'Another process')
 const alias=join(home,'alias')
 symlinkSync(root,alias,process.platform==='win32'?'junction':'dir')
 assert.throws(()=>replace(join(alias,'validation.md'),original,'new'),/tidak aman/)
 linkSync(file,join(home,'shared.md'))
 assert.throws(()=>replace(file,original,'new'),/bersama/)
 assert.equal(readFileSync(file,'utf8'),original)
})

test('external edit during staging wins, preserving the staged bytes, checkpoint and lock owner identity',t=>{
 const {home,root,file,original}=fixture(t)
 const key=process.platform==='win32'?'USERPROFILE':'HOME',prior=process.env[key]
 process.env[key]=home
 try{
  const lock=file+'.genora.lock'
  assert.throws(()=>replace(file,original,'new',()=>{
   const owner=JSON.parse(readFileSync(lock))
   assert.equal(owner.pid,process.pid)
   assert.equal(owner.host,hostname())
   assert.ok(owner.id&&Number.isFinite(Date.parse(owner.created)))
   writeFileSync(file,'External edit')
  }),/Sumber berubah.*Salinan/)
  assert.equal(readFileSync(file,'utf8'),'External edit')
  assert.ok(!readdirSync(root).includes('validation.md.genora.lock'))
  const tmp=readdirSync(root).find(name=>name.endsWith('.tmp'))
  assert.equal(readFileSync(join(root,tmp),'utf8'),'new')
  const copy=readdirSync(home,{recursive:true}).find(name=>name.endsWith('.source'))
  assert.equal(readFileSync(join(home,copy),'utf8'),original)
 }finally{if(prior===undefined)delete process.env[key];else process.env[key]=prior}
})
