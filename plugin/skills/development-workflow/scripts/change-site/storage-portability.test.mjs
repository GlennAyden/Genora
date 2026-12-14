import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

test('history relink requires matching documents, explicit fresh approval and no competing task',t=>{
 const home=mkdtempSync(join(tmpdir(),'genora-history-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const script=`
 import {storageCommand} from './local-retention.mjs'
 import {hash,store,load,meta} from './context-lib.mjs'
 import {vault} from './checkpoints.mjs'
 import assert from 'node:assert/strict'
 import {writeFileSync,readFileSync,mkdirSync,renameSync,realpathSync,existsSync,unlinkSync} from 'node:fs'
 import {homedir} from 'node:os'
 import {join} from 'node:path'
 const dir=realpathSync(homedir()),task='sample-private',key='task-'+hash(task)
 const a=join(dir,'old ü'),b=join(dir,'new ü'),c=join(dir,'moved')
 const body='one',file=name=>join(name,'index.md')
 for(const path of [a,b]){mkdirSync(path);writeFileSync(file(path),body)}
 const date=new Date().toISOString()
 const row={task,date,files:[{name:'index.md',sha:hash(body)}],signature:'old',dependencies:{ignore:true},
  measurements:[{kind:'initial',at:date,selected:1,total:10,private:'omit'}]}
 store(a,key,row)
 const origin=join(meta(a),key+'.json'),lock=origin+'.lock'
 const args=['--relink-from',a,'--task',task]
 const preview=storageCommand(b,args),approve=[...args,'--confirm',preview.confirm]
 assert.equal(preview.applied,false)
 assert.equal(existsSync(meta(b)),false)
 writeFileSync(lock,'writer')
 assert.throws(()=>storageCommand(b,approve),/busy/)
 assert.equal(readFileSync(lock,'utf8'),'writer');unlinkSync(lock)
 writeFileSync(file(b),'different')
 assert.throws(()=>storageCommand(b,approve),/differ/)
 writeFileSync(file(b),body)
 store(a,key,{...row,signature:'changed'})
 assert.throws(()=>storageCommand(b,approve),/changed/)
 const ok=storageCommand(b,args)
 assert.ok(storageCommand(b,[...args,'--confirm',ok.confirm]).applied)
 assert.deepEqual(load(b,key),{task,date,files:[],measurements:[{kind:'initial',at:date,selected:1,total:10}]})
 assert.throws(()=>storageCommand(b,args),/already exists/)
 const original=readFileSync(origin,'utf8')
 renameSync(a,c)
 writeFileSync(file(c),'stale')
 assert.throws(()=>storageCommand(c,args),/cannot be verified/)
 writeFileSync(file(c),body)
 const moved=storageCommand(c,args)
 assert.equal(moved.matchedBy,'cached Markdown')
 assert.ok(storageCommand(c,[...args,'--confirm',moved.confirm]).applied)
 assert.equal(readFileSync(origin,'utf8'),original)
 assert.equal(load(c,key).measurements.length,1)
 const recovery=join(vault(c),'keep.source')
 writeFileSync(recovery,'keep')
 const cache=join(dir,'.genora','4.1.0','0123456789ab')
 mkdirSync(cache,{recursive:true});writeFileSync(join(cache,'.ready'),'ready')
 const info=storageCommand(c,['--uninstall-preview'])
 assert.equal(info.retained.history.files,3)
 assert.equal(info.retained.runtime.bytes,5)
 assert.equal(info.retained.recovery.bytes,4)
 assert.equal(info.applied,false)
 assert.doesNotMatch(JSON.stringify(info),/sample-private|index.md/)
 assert.equal(readFileSync(recovery,'utf8'),'keep')
 assert.throws(()=>storageCommand(c,['--uninstall-preview','--confirm','unsafe']),/separately/)
 `
 const result=spawnSync(process.execPath,['--input-type=module','-e',script],{cwd:fileURLToPath(new URL('.',import.meta.url)),env:{...process.env,HOME:home,USERPROFILE:home},encoding:'utf8'})
 assert.equal(result.status,0,result.stderr)
})
