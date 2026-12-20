import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readdirSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {managedRoot,locate,installation} from './runtime-check.mjs'
import {installGeneration,publishSources} from './studio-runtime.mjs'
function temp(t){
 const root=mkdtempSync(join(tmpdir(),'genora-recovery-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 return root
}
test('platform paths separate targets and refuse a marker without modules',t=>{
 const spec=installation(import.meta.dirname,temp(t))
 const target=managedRoot(spec)
 assert.notEqual(target,managedRoot({...spec,target:'other-abi'}))
 const path=join(target,'release-1000000000000-01')
 mkdirSync(path,{recursive:true})
 writeFileSync(join(path,'.ready'),'{}')
 assert.equal(locate(spec).state,'invalid')
 assert.throws(()=>installGeneration(spec,()=>{}),/not activated/)
 assert.deepEqual(readdirSync(target),['release-1000000000000-01'])
})
test('a damaged source copy recovers into a new path, retained and reused',t=>{
 const root=temp(t),folder=join(root,'source')
 mkdirSync(folder)
 writeFileSync(join(folder,'a.mjs'),'export default true')
 const a=publishSources(root,folder,folder)
 writeFileSync(join(a,'a.mjs'),'broken')
 const b=publishSources(root,folder,folder)
 assert.notEqual(a,b)
 assert.equal(readFileSync(join(a,'a.mjs'),'utf8'),'broken')
 assert.equal(publishSources(root,folder,folder),b)
})

import {sha} from './runtime-check.mjs'
import {pathToFileURL} from 'node:url'
test('35-21 published sources preserve nested paths and exclude undeclared documents and demos',async t=>{
 const root=temp(t),prefix='skills/development-workflow/scripts/change-site/',folder=join(root,prefix)
 const pkg=join(root,'source-snapshot.json'),items=[]
 function save(name,body,tracked=true){
  const file=join(folder,name)
  mkdirSync(join(file,'..'),{recursive:true})
  writeFileSync(file,body)
  if(tracked)items.push({target:prefix+name,sha256:sha(body)})
 }
 const snapshot=()=>writeFileSync(pkg,JSON.stringify({genora_release:{packaged_files:items}}))
 save('entry.mjs',"import a from './a/data.mjs';import b from './b/data.mjs';export default a+b")
 save('a/data.mjs','export default 1')
 save('b/data.mjs','export default 2')
 save('demo/private.json','{}')
 save('user/notes.json','{}',false)
 snapshot()
 const output=publishSources(root,folder,folder)
 assert.equal((await import(pathToFileURL(join(output,'entry.mjs')).href)).default,3)
 assert.deepEqual(readdirSync(output).sort(),['.ready','a','b','entry.mjs'])
 assert.equal(publishSources(root,folder,folder),output)
 items.push({...items[0],target:prefix+'../outside.mjs'})
 snapshot()
 assert.throws(()=>publishSources(root,folder,folder),/Invalid runtime source/)
 items.pop()
 snapshot()
 save('b/data.mjs','export default 3',false)
 assert.throws(()=>publishSources(root,folder,folder),/mismatch/)
})

test('35-21 guides and standards come only from the manifest and cache repair preserves extras',t=>{
 const root=temp(t),base='skills/development-workflow/',code=base+'scripts/change-site/',guide=base+'references/Guidelines/'
 const folder=join(root,code),guides=join(root,guide),items=[]
 for(const [dir,name] of [[code,'entry.mjs'],[guide,'guide.md'],['standards/01-example/','standard.md']]){
  mkdirSync(join(root,dir),{recursive:true})
  writeFileSync(join(root,dir,name),'tracked')
  items.push({target:dir+name,sha256:sha('tracked')})
  if(dir!==code)writeFileSync(join(root,dir,'local.md'),'private')
 }
 writeFileSync(join(root,'source-snapshot.json'),JSON.stringify({genora_release:{packaged_files:items}}))
 const before=publishSources(root,folder,guides)
 for(const name of ['Guidelines','standards/01-example'])assert.equal(readdirSync(join(before,name)).length,1)
 writeFileSync(join(before,'extra.txt'),'untouched')
 const after=publishSources(root,folder,guides)
 assert.notEqual(after,before)
 assert.equal(readFileSync(join(before,'extra.txt'),'utf8'),'untouched')
 assert.equal(readdirSync(after).includes('extra.txt'),false)
 assert.equal(publishSources(root,folder,guides),after)
 writeFileSync(join(guides,'guide.md'),'changed')
 assert.throws(()=>publishSources(root,folder,guides),/mismatch/)
})

import {spawnSync} from 'node:child_process'
test('35-22 read-only discovery does not need an installed runtime, npm or network access',t=>{
 const root=temp(t),work=join(root,'project'),home=join(root,'profile')
 const guard=join(root,'offline.mjs')
 writeFileSync(join(root,'guard.mjs'),`export async function resolve(id,ctx,next){
  if(!['node:','file:','./','../'].some(prefix=>id.startsWith(prefix)))throw Error('Unexpected package '+id)
  return next(id,ctx)
 }`)
 writeFileSync(guard,`import {register} from 'node:module'
import {Socket} from 'node:net'
Socket.prototype.connect=function(){throw Error('Unexpected network request')}
register('./guard.mjs',import.meta.url)`)
 mkdirSync(work)
 mkdirSync(home)
 for(const mode of ['detect','route']){
  const args=['--import',pathToFileURL(guard).href,join(import.meta.dirname,'open.mjs'),'project',mode,work]
  if(mode==='route')args.push('--task','audit')
  const env={...process.env,HOME:home,USERPROFILE:home,PATH:'',npm_config_offline:'true'}
  const res=spawnSync(process.execPath,args,{env,cwd:root,timeout:15000,encoding:'utf8',windowsHide:true})
  assert.equal(res.status,0,res.stderr)
  const {project,route}=JSON.parse(res.stdout)
  assert.equal(project.kind,'new')
  assert.equal(route.readOnly,true)
  if(mode==='route')assert.equal(route.workflow,'audit')
  assert.deepEqual(readdirSync(work),[])
  assert.deepEqual(readdirSync(home),[])
 }
})
