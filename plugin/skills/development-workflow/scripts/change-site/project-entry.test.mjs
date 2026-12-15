import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {linkSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {detectProject,installInstructions} from './project-entry.mjs'
import {init} from './project.mjs'

function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'genora-entry-'))
 const root=join(base,'project')
 mkdirSync(root)
 const home=join(base,'profile')
 mkdirSync(home)
 const variable=process.platform==='win32'?'USERPROFILE':'HOME',previous=process.env[variable]
 process.env[variable]=home
 t.after(()=>{
  if(previous===undefined)delete process.env[variable]
  else process.env[variable]=previous
  rmSync(base,{recursive:true,force:true,maxRetries:3})
 })
 return {base,root,file:join(root,'AGENTS.md'),room:join(root,'.room')}
}

test('setup, existing code and registered project detection leave the project unchanged',t=>{
 const {root,file,room}=fixture(t)
 writeFileSync(file,'Keep this rule.')
 writeFileSync(join(root,'README.md'),'# App')
 assert.equal(detectProject(root).kind,'new')
 mkdirSync(join(root,'src'))
 assert.equal(detectProject(root).kind,'existing')
 init(room,'Landing page',['web'],()=>{})
 const before=readdirSync(root,{recursive:true}).sort()
 const result=detectProject(root)
 assert.equal(result.kind,'genora')
 assert.equal(result.source,room)
 assert.deepEqual(detectProject(room),result)
 assert.deepEqual(readdirSync(root,{recursive:true}).sort(),before)
 assert.equal(readFileSync(file,'utf8'),'Keep this rule.')
})
test('legacy models and overlapping sources require a deliberate source choice',t=>{
 const {root,room}=fixture(t)
 const docs=join(root,'docs')
 mkdirSync(docs)
 writeFileSync(join(docs,'studio.json'),'{}')
 assert.equal(detectProject(root).kind,'legacy')
 assert.equal(detectProject(root).source,docs)
 init(room,'Example',[],()=>{})
 const result=detectProject(root)
 assert.equal(result.kind,'ambiguous')
 assert.equal(result.source,null)
 assert.equal(result.candidates.length,2)
})
test('an empty or linked source is never an instruction to initialize',t=>{
 const {base,root,room}=fixture(t)
 mkdirSync(room)
 assert.equal(detectProject(root).kind,'ambiguous')
 const other=join(base,'other')
 mkdirSync(other)
 symlinkSync(room,join(other,'.room'),'junction')
 assert.equal(detectProject(other).kind,'ambiguous')
 assert.throws(()=>installInstructions(join(other,'.room')),/directory/)
})
test('instructions can bootstrap a new session with only portable project paths',t=>{
 const {root,file}=fixture(t)
 const preview=installInstructions(root,{preview:true})
 assert.equal(preview.previous,null)
 assert.equal(preview.status,'created')
 assert.deepEqual(readdirSync(root),[])
 const first=installInstructions(root,{expectedDigest:null})
 assert.equal(first.digest,preview.digest)
 const text=readFileSync(file,'utf8')
 assert.ok(text.includes('.room/INDEX.md')&&text.includes('project check')&&text.includes('read-only'))
 assert.equal(text.includes(root),false)
 assert.equal(installInstructions(root).status,'unchanged')
 assert.equal(readFileSync(file,'utf8'),text)
 assert.throws(()=>installInstructions(root,{expectedDigest:null}),/changed/)
})
test('preserve prior instructions, original bytes, links, checkpoint, and later user edits',t=>{
 const {root,file}=fixture(t)
 const old='\uFEFF# Team\r\n\r\n[Guidance](docs/rules.md)'
 writeFileSync(file,old)
 const before=installInstructions(root,{preview:true})
 writeFileSync(file,old+'!')
 assert.throws(()=>installInstructions(root,{expectedDigest:before.previous}),/changed/)
 assert.equal(readFileSync(file,'utf8'),old+'!')
 const result=installInstructions(root)
 assert.equal(result.status,'appended')
 assert.equal(readFileSync(result.backup,'utf8'),old+'!')
 const text=readFileSync(file,'utf8')
 assert.ok(text.startsWith(old+'!\r\n\r\n'))
 assert.doesNotMatch(text,/(?<!\r)\n/)
 writeFileSync(file,text+'Later notes\r\n')
 assert.equal(installInstructions(root).status,'unchanged')
 const edited=text.replace('Genora project','My custom project')
 writeFileSync(file,edited)
 assert.throws(()=>installInstructions(root),/block changed/)
 assert.equal(readFileSync(file,'utf8'),edited)
})
test('hardlinks, invalid text and incomplete markers keep the original instructions',t=>{
 const {base,root,file}=fixture(t)
 for(const content of ['<!-- genora:workflow -->',Buffer.from([255,0,33])]){
  writeFileSync(file,content)
  assert.throws(()=>installInstructions(root),/block changed|UTF-8/)
  assert.deepEqual(readFileSync(file),Buffer.from(content))
 }
 writeFileSync(file,'shared')
 linkSync(file,join(base,'second'))
 assert.throws(()=>installInstructions(root),/unshared/)
 assert.equal(readFileSync(file,'utf8'),'shared')
})
