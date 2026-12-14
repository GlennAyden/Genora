import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {repoRevision} from './repo-revision.mjs'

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
