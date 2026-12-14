import test from 'node:test'
import assert from 'node:assert/strict'
import {homedir,tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,symlinkSync,realpathSync,linkSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {checkpoint} from './checkpoint-cli.mjs'
import {checksum,vault} from './checkpoints.mjs'
import {project,replace} from './project.mjs'

function setup(t,name='.room'){
 const temp=realpathSync(mkdtempSync(join(tmpdir(),'genora-restore-')))
 const root=join(temp,name),run=(...args)=>checkpoint(root,args)
 const home=process.platform==='win32'?'USERPROFILE':'HOME',old=process.env[home]
 process.env[home]=temp
 t.after(()=>{
  if(old===undefined)delete process.env[home]
  else process.env[home]=old
  rmSync(temp,{force:true,recursive:true})
 })
 assert.equal(realpathSync(homedir()),temp)
 const put=(path,content)=>{
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,content)
  return file
 }
 put('INDEX.md','# Example')
 return {temp,root,run,put}
}
test('checkpoint restores mapped .room evidence, design and review bytes without replacing current sources',t=>{
 const {temp,root,run,put}=setup(t)
 put('experience.md','~~~genora-canvas\n[{"id":"SCR-1","views":[{"design":"assets/a.png"}]}]\n~~~')
 put('validation.md','~~~genora-data\n{"evidence":[{"ref":"proof/result.log#L1"},{"ref":"../other"},{"ref":"https://example.org"}]}\n~~~')
 put('review.json','{}')
 put('proof/result.log','ok')
 put('assets/a.png',Buffer.from([0,255]))
 put('assets/unmapped.png','skip')
 put('credentials/passwords.md','skip')
 put('private/a.md','skip')
 put('.env','skip')
 const {id,files,excluded}=run('create')
 assert.deepEqual(files.map(x=>x.path).sort(),['INDEX.md','assets/a.png','experience.md','proof/result.log','review.json','validation.md'])
 assert.ok(excluded.privateOrExternal>=3)
 put('experience.md','~~~genora-canvas\n{\n~~~')
 rmSync(join(root,'assets/a.png'))
 const result=spawnSync(process.execPath,[join(import.meta.dirname,'content.mjs'),'checkpoint',root,'preview',id],{encoding:'utf8'})
 assert.equal(result.status,0,result.stderr)
 const rows=JSON.parse(result.stdout).files
 assert.equal(rows.find(r=>r.path==='experience.md').current,'changed')
 assert.equal(rows.find(r=>r.path==='assets/a.png').current,'missing')
 assert.throws(()=>run('restore',id,root),/new directory/)
 assert.throws(()=>run('restore',id,join(root,'copy')),/new directory/)
 const dest=join(temp,'restored')
 run('restore',id,dest)
 assert.equal(project(dest).model.screens[0].id,'SCR-1')
 for(const row of files)assert.equal(checksum(readFileSync(join(dest,row.path))),row.sha256)
 assert.throws(()=>run('restore',id,dest),/new directory/)
 assert.ok(!existsSync(join(root,'assets/a.png')))
})
test('automatic checkpoints survive deletion and reject tampering before creating output',t=>{
 const {temp,run,put}=setup(t)
 const file=put('product.md','one'),scope=['--file','product.md']
 replace(file,'one','two')
 rmSync(file)
 const [{id}]=run('list',...scope).snapshots
 assert.equal(id,checksum('one'))
 assert.equal(run('preview',id,...scope).files[0].current,'missing')
 const dest=join(temp,'old')
 run('restore',id,dest,...scope)
 assert.equal(readFileSync(join(dest,'product.md'),'utf8'),'one')
 writeFileSync(join(vault(file),id+'.source'),'tampered')
 const invalid=join(temp,'invalid')
 assert.throws(()=>run('restore',id,invalid,...scope),/hash mismatch/)
 assert.ok(!existsSync(invalid))
 for(const path of ['../product.md','private/file','C:/other','.env','..\\file','file:stream'])
  assert.throws(()=>run('list','--file',path))
})
test('damaged blobs or manifests cannot be restored, unrelated checkpoints remain available',t=>{
 const {temp,root,run,put}=setup(t,'legacy')
 put('studio.json','{"screens":[{"id":"s","views":[{"design":"legacy.png"}]}]}')
 put('legacy.png','outside .room')
 const {id,files}=run('create')
 assert.deepEqual(files.map(x=>x.path),['studio.json','INDEX.md'])
 put('INDEX.md','# Changed')
 const next=run('create')
 const slot=join(vault(root),'1')
 writeFileSync(join(slot,files[1].sha256+'.blob'),'damaged')
 const dest=join(temp,'output')
 assert.throws(()=>run('restore',id,dest),/hash mismatch/)
 assert.ok(!existsSync(dest))
 writeFileSync(join(slot,id+'.json'),'{}')
 assert.deepEqual(run('list').unavailable,[1])
 assert.throws(()=>run('preview',id),/corrupt/)
 run('restore',next.id,dest)
 assert.equal(project(dest).model.screens[0].id,'s')
})
test('linked assets and restoration via linked directories are excluded',t=>{
 const {temp,root,put,run}=setup(t)
 const external=join(temp,'outside')
 mkdirSync(external)
 writeFileSync(join(external,'a.png'),'skip')
 symlinkSync(external,join(root,'linked'),'junction')
 linkSync(join(external,'a.png'),join(root,'other.png'))
 put('studio.json','{"resources":{"entries":[{"path":"linked/a.png"},{"path":"other.png"},{"path":"credentials.json"}]}}')
 put('credentials.json','skip')
 const snapshot=run('create')
 assert.equal(snapshot.excluded.unavailable,2)
 assert.equal(snapshot.excluded.privateOrExternal,1)
 assert.equal(snapshot.files.length,2)
 symlinkSync(external,join(temp,'linked'),'junction')
 assert.throws(()=>run('restore',snapshot.id,join(temp,'linked','new')))
 assert.ok(!existsSync(join(external,'new')))
})
test('retention refuses the next snapshot without discarding any prior one',t=>{
 const {run,put}=setup(t)
 const {limit}=run('list')
 const first=run('create')
 for(let i=1;i<limit;i++){
  put('INDEX.md','# '+i)
  run('create')
 }
 assert.throws(()=>run('create'),/retention limit/)
 assert.equal(run('list').snapshots.length,limit)
 assert.equal(run('preview',first.id).files[0].current,'changed')
})
