import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readdirSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {init} from './project.mjs'
import {projectDestination} from './project-destination.mjs'

const blocked=/outside the Genora repository/
function fixture(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'Genora example ü ')))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const repo=join(root,'checkout'),plugin=join(repo,'plugin')
 const cwd=join(plugin,'skills/development-workflow/scripts/change-site')
 mkdirSync(cwd,{recursive:true})
 mkdirSync(join(plugin,'.codex-plugin'))
 writeFileSync(join(plugin,'.codex-plugin/plugin.json'),'{"name":"genora"}')
 mkdirSync(join(repo,'.agents/plugins'),{recursive:true})
 writeFileSync(join(repo,'.agents/plugins/marketplace.json'),'{"name":"genora-local"}')
 return {root,repo,plugin,cwd}
}

test('the former README command is refused before runtime setup or temporary files',t=>{
 const {root,cwd,repo}=fixture(t)
 const home=join(root,'home')
 mkdirSync(home)
 const env={...process.env,HOME:home,USERPROFILE:home,CODEX_HOME:join(home,'.codex')}
 for(const args of [['example','./pinjaman'],['init','./.room'],['example',join(repo,'nested/new')],['init',join(env.CODEX_HOME,'plugins/cache/genora-local/genora/next/.room')]]){
  const child=spawnSync(process.execPath,[join(import.meta.dirname,'open.mjs'),...args],{cwd,env,encoding:'utf8'})
  assert.notEqual(child.status,0)
  assert.match(child.stderr,blocked)
 }
 assert.deepEqual(readdirSync(cwd),[])
 assert.equal(existsSync(join(home,'.genora')),false)
})

test('direct generator commands reject an alias to a separate installed plugin, even below a missing directory',t=>{
 const {root}=fixture(t)
 const pkg=join(root,'installation'),alias=join(root,'alias')
 mkdirSync(join(pkg,'.codex-plugin'),{recursive:true})
 writeFileSync(join(pkg,'.codex-plugin/plugin.json'),'{"name":"genora"}')
 symlinkSync(pkg,alias,'junction')
 assert.throws(()=>init(join(alias,'.room'),'Test'),blocked)
 assert.throws(()=>projectDestination(join(alias,'missing/child')),blocked)
 const result=spawnSync(process.execPath,['book-example.mjs','unused.md',join(alias,'pinjaman')],{cwd:import.meta.dirname,encoding:'utf8'})
 assert.notEqual(result.status,0)
 assert.match(result.stderr,blocked)
 assert.deepEqual(readdirSync(pkg),['.codex-plugin'])
})

test('a similarly named external folder and an alias to it remain usable without overwriting data',t=>{
 const {root,repo}=fixture(t)
 const sibling=repo+'-books',alias=join(root,'books')
 mkdirSync(sibling)
 mkdirSync(join(sibling,'.agents/plugins'),{recursive:true})
 writeFileSync(join(sibling,'.agents/plugins/marketplace.json'),'{"name":"genora-local"}')
 symlinkSync(sibling,alias,'junction')
 init(join(alias,'.room'),'Books',[],()=>{})
 assert.ok(existsSync(join(sibling,'.room/INDEX.md')))
 assert.throws(()=>init(join(alias,'.room'),'Replacement'),/baru/)
})
