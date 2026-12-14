import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

test('local summary and scoped compaction preserve history, current edits, backups and other projects',t=>{
 const home=mkdtempSync(join(tmpdir(),'genora-store-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const script=`
 import {storageSummary,storageCommand} from './local-retention.mjs'
 import {hash,store,load,meta} from './context-lib.mjs'
 import {vault} from './checkpoints.mjs'
 import assert from 'node:assert/strict'
 import {writeFileSync,readFileSync,utimesSync,mkdirSync,realpathSync} from 'node:fs'
 import {homedir} from 'node:os'
 import {join} from 'node:path'
 const dir=realpathSync(homedir()),task='sample-private',key='task-'+hash(task),args=['--task',task,'--older-than-days','5']
 const a=join(dir,'a'),b=join(dir,'b')
 const old=new Date(Date.now()-10*86400000)
 const row={task,date:old.toISOString(),files:[{name:'notes.md'}],signature:'old',measurements:[{selected:1}]}
 for(const root of [a,b]){
  mkdirSync(root);store(root,key,row)
  assert.throws(()=>storageCommand(root,args),/newer/)
  utimesSync(join(meta(root),key+'.json'),old,old)
 }
 const slot=join(vault(a),'1');mkdirSync(slot)
 const blob=join(slot,hash('backup')+'.blob');writeFileSync(blob,'backup')
 const report=storageSummary(a)
 assert.equal(report.cache.count,1)
 assert.equal(report.recovery.bytes,6)
 assert.doesNotMatch(JSON.stringify(report),/sample-private|notes.md/)
 const preview=storageCommand(a,args),confirm=[...args,'--confirm',preview.confirm]
 assert.throws(()=>storageCommand(b,confirm),/changed/)
 assert.deepEqual(load(a,key),row)
 store(a,key,{...row,signature:'updated'})
 const file=join(meta(a),key+'.json')
 utimesSync(file,old,old)
 assert.throws(()=>storageCommand(a,confirm),/changed/)
 const approval=storageCommand(a,args)
 const backup=file+'.damaged-1';writeFileSync(backup,'keep')
 assert.ok(storageCommand(a,[...args,'--confirm',approval.confirm]).applied)
 assert.deepEqual(load(a,key).measurements,row.measurements)
 assert.equal(load(a,key).files.length,0)
 assert.deepEqual(load(b,key),row)
 assert.equal(readFileSync(blob,'utf8'),'backup')
 assert.equal(readFileSync(backup,'utf8'),'keep')
 writeFileSync(join(meta(b),key+'.json.lock'),'other')
 assert.throws(()=>storageCommand(b,args),/busy/)
 `
 const result=spawnSync(process.execPath,['--input-type=module','-e',script],{cwd:fileURLToPath(new URL('.',import.meta.url)),env:{...process.env,HOME:home,USERPROFILE:home},encoding:'utf8'})
 assert.equal(result.status,0,result.stderr)
})
