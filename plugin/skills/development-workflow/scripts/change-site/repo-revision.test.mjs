import test from 'node:test'
import assert from 'node:assert/strict'
import childProcess,{execFileSync,spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {repoRevision,currentEdits} from './repo-revision.mjs'

const noGit=spawnSync('git',['--version'],{windowsHide:true}).status!==0
const unavailable={state:'unavailable',head:null,untracked:0,deleted:0,modified:0}
function fixture(t){
 const cwd=mkdtempSync(join(tmpdir(),'genora revision '))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const room=join(cwd,'.room'),docs=join(cwd,'docs')
 mkdirSync(room)
 mkdirSync(docs)
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^GIT_/i.test(key)))
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'})
 const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
  '-c','core.hooksPath=.no-hooks',...args],{cwd,env,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim()
 return {cwd,room,docs,git}
}
test('legacy sources are inapplicable and orphan rooms never report clean status',t=>{
 const {room,docs,cwd}=fixture(t)
 assert.deepEqual(repoRevision(docs),{...unavailable,state:'not-applicable'})
 assert.deepEqual(repoRevision('.room'),{...unavailable,state:'not-applicable'})
 assert.deepEqual(repoRevision(room),unavailable)
 writeFileSync(join(cwd,'.git'),'invalid metadata')
 assert.deepEqual(repoRevision(room),unavailable)
})
test('status is scoped, anonymous and does not update the index',{skip:noGit},t=>{
 const {room,docs,cwd,git}=fixture(t)
 git('init','-q')
 writeFileSync(join(room,'private title.md'),'private')
 writeFileSync(join(room,'studio.json'),'{}')
 writeFileSync(join(docs,'legacy.md'),'old')
 writeFileSync(join(cwd,'outside.md'),'outside')
 writeFileSync(join(cwd,'.gitignore'),'*.ignored\n')
 assert.deepEqual(repoRevision(room),{...unavailable,state:'available',untracked:2})
 git('add','.')
 git('commit','-qm','seed')
 const head=git('rev-parse','HEAD')
 assert.deepEqual(repoRevision(room),{...unavailable,state:'available',head})
 git('rm','-q','docs/legacy.md')
 rmSync(join(room,'private title.md'))
 rmSync(join(cwd,'outside.md'))
 writeFileSync(join(room,'studio.json'),'{"changed":true}')
 mkdirSync(join(room,'assets'))
 writeFileSync(join(room,'assets','secret file.jpg'),'private bytes')
 writeFileSync(join(room,'second.md'),'private note')
 writeFileSync(join(room,'excluded.ignored'),'ignored')
 mkdirSync(docs,{recursive:true})
 writeFileSync(join(docs,'new.md'),'outside untracked scope')
 const index=join(cwd,'.git','index'),before=readFileSync(index)
 assert.deepEqual(repoRevision(room),{state:'available',head,untracked:2,deleted:2,modified:1})
 assert.deepEqual(readFileSync(index),before)
 assert.equal(readFileSync(join(room,'studio.json'),'utf8'),'{"changed":true}')
})
test('parent repository and locally configured content filters are never used',{skip:noGit},t=>{
 const {room,docs,git}=fixture(t)
 git('init','-q')
 const inner=join(docs,'.room')
 mkdirSync(inner)
 assert.deepEqual(repoRevision(inner),unavailable)
 git('config','filter.example.clean','unused')
 assert.deepEqual(repoRevision(room),unavailable)
})

test('working, unborn and committed inventories keep distinct scopes and preserve the Git index',{skip:noGit},t=>{
 const {cwd,room,git}=fixture(t)
 git('init','-q','-b','main')
 writeFileSync(join(cwd,'login.js'),'login\n')
 writeFileSync(join(room,'product.md'),'feature\n')
 const initial=currentEdits(cwd,{base:null})
 assert.equal(initial.head,null)
 assert.equal(initial.branch,'main')
 assert.equal(initial.comparison,'same')
 assert.deepEqual(initial.files,['login.js'])
 git('add','.')
 git('commit','-qm','first')
 const base=git('rev-parse','HEAD')
 assert.equal(currentEdits(cwd).comparison,'working')
 assert.deepEqual(currentEdits(cwd).files,[])
 const first=currentEdits(cwd,{base:null})
 assert.equal(first.comparison,'advanced')
 assert.deepEqual(first.files,['login.js'])
 assert.deepEqual(first.docs,['.room/product.md'])
 assert.deepEqual(currentEdits(cwd,{base}).changes,[])
 writeFileSync(join(cwd,'new module.js'),'added\n')
 writeFileSync(join(cwd,'login.js'),'session\n')
 writeFileSync(join(room,'product.md'),'feature revised\n')
 git('add','.')
 git('commit','-qm','implemented')
 writeFileSync(join(cwd,'new module.js'),'more edits\n')
 writeFileSync(join(cwd,'draft.js'),'draft\n')
 const index=join(cwd,'.git','index'),before=readFileSync(index)
 const report=currentEdits(cwd,{base})
 assert.equal(report.comparison,'advanced')
 assert.equal(report.head,git('rev-parse','HEAD'))
 assert.deepEqual(report.limits,[])
 assert.deepEqual(report.files.sort(),['draft.js','login.js','new module.js'])
 assert.deepEqual(report.docs,['.room/product.md'])
 assert.deepEqual(Object.fromEntries(report.changes.map(c=>[c.path,c.state])),
  {'new module.js':'added','draft.js':'added','login.js':'modified','.room/product.md':'modified'})
 assert.deepEqual(readFileSync(index),before)
})

test('a branch switch compares the two trees and reports additions and removals',{skip:noGit},t=>{
 const {cwd,git}=fixture(t)
 git('init','-q')
 writeFileSync(join(cwd,'seed.js'),'common\n')
 git('add','.')
 git('commit','-qm','first')
 const seed=git('rev-parse','HEAD')
 writeFileSync(join(cwd,'previous.js'),'previous branch\n')
 git('add','.')
 git('commit','-qm','previous')
 const base=git('rev-parse','HEAD')
 git('checkout','-q','-b','feature/current',seed)
 writeFileSync(join(cwd,'current.js'),'new branch\n')
 git('add','.')
 git('commit','-qm','current')
 const report=currentEdits(cwd,{base})
 assert.equal(report.branch,'feature/current')
 assert.equal(report.comparison,'diverged')
 assert.deepEqual(report.files.sort(),['current.js','previous.js'])
 assert.deepEqual(report.changes.find(c=>c.path==='previous.js'),{path:'previous.js',state:'deleted'})
 git('checkout','-q','--detach',base)
 const detached=currentEdits(cwd,{base})
 assert.equal(detached.branch,null)
 assert.equal(detached.comparison,'same')
 assert.deepEqual(detached.files,[])
})

test('staged and committed moves expose both permitted paths and suppress private origins',{skip:noGit},t=>{
 const {cwd,git}=fixture(t)
 git('init','-q')
 for(const path of ['old name.js','private-key.js','will-hide.js'])writeFileSync(join(cwd,path),path+'\n')
 git('add','.')
 git('commit','-qm','seed')
 const base=git('rev-parse','HEAD')
 git('mv','old name.js','new name.js')
 git('mv','private-key.js','visible.js')
 git('mv','will-hide.js','credentials.js')
 function checkMove(){
  const report=currentEdits(cwd,{base})
  assert.deepEqual(report.files.sort(),['new name.js','old name.js','visible.js','will-hide.js'])
  assert.deepEqual(report.changes.find(c=>c.path==='new name.js'),{path:'new name.js',state:'renamed',previousPath:'old name.js'})
  assert.deepEqual(report.changes.find(c=>c.path==='visible.js'),{path:'visible.js',state:'added'})
  assert.deepEqual(report.changes.find(c=>c.path==='will-hide.js'),{path:'will-hide.js',state:'deleted'})
  assert.doesNotMatch(JSON.stringify(report),/private-key|credentials/)
 }
 checkMove()
 git('commit','-qm','move')
 writeFileSync(join(cwd,'new name.js'),'edited after moving\n')
 checkMove()
})

test('missing or invalid revisions cannot clear findings and local filters disable Git inspection',{skip:noGit},t=>{
 const {cwd,git}=fixture(t)
 git('init','-q')
 writeFileSync(join(cwd,'first.js'),'one\n')
 git('add','.')
 git('commit','-qm','seed')
 writeFileSync(join(cwd,'next.js'),'pending\n')
 for(const base of ['f'.repeat(40),'--help','HEAD~1','',false,git('rev-parse','HEAD:first.js')]){
  const report=currentEdits(cwd,{base})
  assert.equal(report.state,'available')
  assert.equal(report.comparison,'unavailable')
  assert.ok(report.limits.length)
  assert.deepEqual(report.files,['next.js'])
 }
 git('config','filter.local.process','disabled')
 const unsafe=currentEdits(cwd,{base:null})
 assert.equal(unsafe.state,'unavailable')
 assert.equal(unsafe.comparison,'unavailable')
 assert.deepEqual(unsafe.files,[])
})

test('cold Git reads retry one timeout with a new filter check and discard partial status',t=>{
 const {cwd,room}=fixture(t)
 mkdirSync(join(cwd,'.git'))
 const ok={status:1},slow={error:{code:'ETIMEDOUT'},stdout:'? old.ts\0'}
 const done={status:0,stdout:'# branch.oid (initial)\0# branch.head main\0? new.ts\0'}
 const calls=[]
 let answers=[]
 t.mock.method(childProcess,'spawnSync',(_cmd,args,opt)=>{
  calls.push([args.includes('config')?'config':'status',opt.timeout])
  return answers.shift()
 })
 answers=[ok,slow,ok,done]
 const result=currentEdits(cwd)
 assert.equal(result.state,'available')
 assert.deepEqual(result.files,['new.ts'])
 assert.deepEqual(calls,[['config',2000],['status',2000],['config',4000],['status',4000]])
 calls.length=0
 answers=[slow,ok,done]
 assert.equal(repoRevision(room).state,'available')
 assert.deepEqual(calls,[['config',2000],['config',4000],['status',4000]])
})

test('a new filter blocks a timed-out read and ordinary Git failures do not retry',t=>{
 const {cwd}=fixture(t)
 mkdirSync(join(cwd,'.git'))
 const ok={status:1},slow={error:{code:'ETIMEDOUT'}},filter={status:0,stdout:'filter.untrusted.process\n'}
 let answers=[],calls
 t.mock.method(childProcess,'spawnSync',(_cmd,args)=>{
  calls.push(args.includes('config')?'config':'status')
  return answers.shift()
 })
 for(const [sequence,expected]of [
  [[ok,slow,filter],['config','status','config']],
  [[ok,{status:128}],['config','status']],
  [[ok,{error:{code:'ENOBUFS'}}],['config','status']],
  [[{error:{code:'ENOENT'}}],['config']],
  [[filter],['config']]
 ]){
  calls=[]
  answers=sequence
  const state=currentEdits(cwd)
  assert.equal(state.state,'unavailable')
  assert.equal(state.comparison,'unavailable')
  assert.deepEqual(calls,expected)
  assert.deepEqual(state.files,[])
 }
})
