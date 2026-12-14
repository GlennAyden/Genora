import test from 'node:test'
import assert from 'node:assert/strict'
import {lifecycle} from './lifecycle.mjs'
test('an unrelated path cannot be used as the rollback destination',()=>{
 assert.throws(()=>lifecycle(['restore','../cache']),/Invalid checkpoint/)
 assert.throws(()=>lifecycle(['plan','.', '--force']),/lifecycle plan/)
})

import {cacheVersions} from './lifecycle.mjs'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
test('partial cache leftovers are visible but never counted as installed plugins',t=>{
 const dir=mkdtempSync(join(tmpdir(),'genora-cache-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 mkdirSync(join(dir,'4.0.1','skills'),{recursive:true})
 for(const v of ['4.1.0','4.2.0']){
  mkdirSync(join(dir,v,'.codex-plugin'),{recursive:true})
  writeFileSync(join(dir,v,'.codex-plugin','plugin.json'),'{}')
  assert.deepEqual(cacheVersions(dir),{installed:v==='4.1.0'?['4.1.0']:['4.1.0','4.2.0'],incomplete:['4.0.1']})
 }
})
