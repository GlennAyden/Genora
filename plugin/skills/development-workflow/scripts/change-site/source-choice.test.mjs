import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {checkSource} from './source-choice.mjs'
test('nested project cannot pass as an empty legacy audit or redirect a write',t=>{
 const path=mkdtempSync(join(tmpdir(),'room check '))
 t.after(()=>rmSync(path,{recursive:true,force:true}))
 const room=join(path,'.room');mkdirSync(room)
 for(const args of [[path],['content','audit',path],['content','update',path],['export',path],['context','route',path,'login']])
  assert.throws(()=>checkSource(args),/nested Studio source.*\.room/)
 assert.doesNotThrow(()=>checkSource(['content','audit',room]))
 assert.doesNotThrow(()=>checkSource(['init',room]))
 writeFileSync(join(path,'product.md'),'# Older project')
 assert.doesNotThrow(()=>checkSource(['content','audit',path]))
 assert.ok(!existsSync(join(room,'.genora')))
})
test('cold help and wrong root never install dependencies',t=>{
 const home=mkdtempSync(join(tmpdir(),'help-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 mkdirSync(join(home,'.room'))
 for(const [args,status] of [[['--help'],0],[['content','--help'],0],[['content','audit',home],1]]){
  const r=spawnSync(process.execPath,['open.mjs',...args],{cwd:import.meta.dirname,env:{...process.env,HOME:home,USERPROFILE:home,PATH:home},encoding:'utf8'})
  assert.equal(r.status,status,r.stderr)
  assert.match(r.stdout+r.stderr,/node open\.mjs/)
  assert.doesNotMatch(r.stderr,/\n +at /)
 }
 assert.ok(!existsSync(join(home,'.genora')))
})
