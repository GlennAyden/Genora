import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,readdirSync,existsSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {project,init} from './project.mjs'
import {inventory} from './inventory.mjs'
import {inspectIndex,persist,keys} from './content-index.mjs'
function fixture(t){
 const parent=mkdtempSync(join(tmpdir(),'genora-integrity-')),root=join(parent,'.room')
 t.after(()=>rmSync(parent,{recursive:true,force:true}))
 init(root,'Recovery',['web'])
 const load=()=>{const p=project(root);return inventory(p,p.render())}
 const first=load(),dir=join(root,'.genora')
 const write=(key,text)=>writeFileSync(join(dir,key+'.json'),text)
 const read=key=>readFileSync(join(dir,key+'.json'),'utf8')
 const sync=(v=load(),opts)=>persist(root,v,v.project,opts)
 const check=()=>inspectIndex(root,load()).report
 assert.equal(check().state,'Not created')
 sync()
 assert.equal(check().state,'Healthy')
 return {root,parent,dir,write,read,first,load,check,sync}
}
for(const key of keys)test('read-only integrity detects damaged '+key,t=>{
 const {write,read,check,sync}=fixture(t)
 const initial=JSON.parse(read(key))
 for(const [state,text] of [['Corrupted','{'],['Unsupported','{"generatedBy":"genora-content-v2"}'],['Foreign',JSON.stringify({...initial,project:'other'})],['Invalid',JSON.stringify({generatedBy:initial.generatedBy})]]){
  write(key,text)
  const report=check()
  assert.equal(report.files.find(f=>f.name===key+'.json').state,state)
  assert.throws(()=>sync())
  assert.equal(read(key),text)
 }
})
test('distinguish missing, mixed, outdated and tampered records',t=>{
 const {dir,root,write,read,check}=fixture(t)
 const raw=read('index'),first=JSON.parse(raw)
 write('index',JSON.stringify({...first,entries:[]}))
 assert.equal(check().files[0].state,'Inconsistent')
 write('index',JSON.stringify({...first,revision:'older'}))
 assert.equal(check().state,'Mixed revisions')
 write('index',raw)
 writeFileSync(join(root,'product.md'),'# Changed')
 assert.equal(check().state,'Outdated')
 renameSync(join(dir,'index.json'),join(dir,'saved'))
 assert.equal(check().files[0].state,'Missing')
})

test('abort if the source changes before commit or after a newer writer',t=>{
 const {root,sync,load,check,read}=fixture(t)
 const path=join(root,'delivery.md')
 writeFileSync(path,'# First')
 const old=load(),before=read('index')
 assert.throws(()=>sync(old,{beforeWrite:()=>writeFileSync(path,'# Second')}),/Source changed/)
 assert.equal(read('index'),before)
 sync()
 const newer=read('index')
 assert.throws(()=>sync(old),/Source changed/)
 assert.equal(read('index'),newer)
 assert.equal(check().state,'Healthy')
})
test('a concurrent lock blocks writes and a changed index is not overwritten',t=>{
 const {root,dir,sync,load,write,read,check}=fixture(t)
 writeFileSync(join(root,'product.md'),'# New')
 const ext=read('index')+'\n'
 assert.throws(()=>sync(load(),{beforeWrite:()=>write('index',ext)}),/proses lain/)
 assert.equal(read('index'),ext)
 writeFileSync(join(dir,'update.lock'),'active')
 assert.throws(()=>sync(),/lock/)
 assert.equal(check().state,'Locked')
})

import {spawnSync} from 'node:child_process'
function interrupt(root,step,mode='crash'){
 const program=`
 import fs from 'node:fs'
 import {syncBuiltinESMExports} from 'node:module'
 const write=fs.writeFileSync
 fs.writeFileSync=(file,...args)=>{
  if('${step}'==='5'&&String(file).endsWith('committed'))process.exit(73)
  return write(file,...args)
 }
 const orig=fs.renameSync
 let i=0,denied
 fs.renameSync=(from,to)=>{
  if(denied===to)throw Object.assign(Error('persistent permission denied'),{code:'EACCES'})
  if(to.endsWith('.json')&&++i===${step}){
   if('${mode}'==='deny'){
    denied=to
    throw Object.assign(Error('persistent permission denied'),{code:'EACCES'})
   }
   if('${mode}'==='crash')process.exit(73)
   throw Error('injected write error')
  }
  return orig(from,to)
 }
 syncBuiltinESMExports()
 const {project}=await import('./project.mjs')
 const {inventory}=await import('./inventory.mjs')
 const {persist}=await import('./content-index.mjs')
 const p=project(process.argv[1]),v=inventory(p,p.render())
 persist(p.root,v,v.project)
 `
 return spawnSync(process.execPath,['--input-type=module','-e',program,root],{cwd:import.meta.dirname,encoding:'utf8'})
}
test('caught failure restores all prior bytes and releases the writer lock',t=>{
 const {root,read,dir}=fixture(t)
 const before=keys.map(read)
 writeFileSync(join(root,'product.md'),'# Changed')
 const child=interrupt(root,3,'throw')
 assert.match(child.stderr,/injected write error/)
 assert.deepEqual(keys.map(read),before)
 assert.equal(existsSync(join(dir,'update.lock')),false)
})

import {recover} from './recovery.mjs'
test('quarantine a malformed index, reject stale confirmation and verify a clean second update',t=>{
 const {root,read,write,check,sync}=fixture(t)
 write('index','{')
 const plan=recover(root)
 assert.ok(plan.token)
 assert.equal(read('index'),'{')
 write('index','{bad')
 assert.throws(()=>recover(root,plan.token),/preview changed/)
 const r=recover(root,recover(root).token)
 assert.equal(readFileSync(join(r.quarantine,'index.json'),'utf8'),'{bad')
 assert.equal(check().state,'Healthy')
 assert.equal(sync(),0)
 assert.equal(recover(root).token,null)
})
test('never take over an unknown writer or foreign project',t=>{
 const {root,dir,write,read}=fixture(t)
 writeFileSync(join(dir,'update.lock'),'old lock')
 assert.equal(recover(root).canRecover,false)
 const other=fixture(t)
 other.write('relations',JSON.stringify({...JSON.parse(other.read('relations')),project:'unrelated'}))
 assert.equal(recover(other.root).token,null)
})
for(const step of [1,2,3,4,5])test('restore ID and byte parity after interrupted publication at boundary '+step,t=>{
 const {root,dir,sync,load,read,first}=fixture(t)
 const source=join(root,'delivery.md'),originalSource=readFileSync(source,'utf8')
 writeFileSync(source,'# Updated')
 const expected=load()
 sync(expected)
 const hashes=keys.map(read)
 assert.equal(JSON.parse(read('revisions')).previousRevision,first.revision)
 // Rewind the fixture through normal sync, then recreate the exact change.
 writeFileSync(source,originalSource)
 sync()
 writeFileSync(source,'# Updated')
 const result=interrupt(root,step)
 assert.equal(result.status,73,result.stderr)
 const plan=recover(root)
 assert.equal(plan.owner,'Stopped')
 assert.equal(recover(root,plan.token).integrity.state,'Healthy')
 assert.deepEqual(keys.map(read),hashes)
 assert.deepEqual(JSON.parse(read('index')).entries.map(x=>x.id),expected.entries.map(x=>x.id))
 assert.equal(readFileSync(source,'utf8'),'# Updated')
 assert.equal(existsSync(join(dir,'update.lock')),false)
 assert.equal(sync(),0)
})
test('bad default cache is isolated from resume and does not erase the damaged entry',t=>{
 const {root,parent}=fixture(t)
 const call=(...args)=>spawnSync(process.execPath,['context.mjs',...args],{cwd:import.meta.dirname,encoding:'utf8',env:{...process.env,USERPROFILE:parent,HOME:parent}})
 assert.equal(call('route',root,'product','--remember').status,0)
 const base=join(parent,'.genora','context-v1'),folder=join(base,readdirSync(base)[0]),file=join(folder,readdirSync(folder)[0])
 writeFileSync(file,'{oops')
 const result=call('index',root)
 assert.equal(result.status,0,result.stderr)
 assert.match(result.stderr,/cache/)
 assert.equal(readFileSync(file,'utf8'),'{oops')
 assert.equal(call('route',root,'product','--remember').status,0)
 assert.ok(readdirSync(folder).some(f=>f.includes('.damaged-')))
})

import {strictJSON} from './strict-json.mjs'
import {docReview} from './health.mjs'
import {previewIdentity} from './identity-preview.mjs'
test('detect repeated keys by object scope and report original Markdown line',t=>{
 assert.deepEqual(strictJSON('[{"a":1},{"a":2,"v":"{} \\" :","n":{"a":4}}]')[1].n,{a:4})
 assert.throws(()=>strictJSON('{"a":1,"\\u0061":2}'),/Duplicate key/)
 const {root,load,read,write,check}=fixture(t)
 const source=join(root,'product.md')
 const body='# Test\n~~~genora-data\n{"features":[],\n"features":[]}\n~~~'
 writeFileSync(source,body)
 assert.throws(load,/product\.md.*Duplicate key.*features.*line 4.*first at 3/)
 assert.equal(readFileSync(source,'utf8'),body)
 writeFileSync(source,'# Example')
 write('assets','{"assets":[], '+read('assets').slice(1))
 assert.match(check().issues.join(' '),/assets.json.*Duplicate key/)
 writeFileSync(join(root,'studio.json'),'{"a":1,"a":2}')
 assert.throws(load,/studio.json.*Duplicate key/)
})
test('preview moves with package, links and stable IDs without guessing or rewriting',t=>{
 const {root,load,check,sync}=fixture(t)
 const path=n=>join(root,'changes',n+'.md')
 const body='# Scope\n\nA statement'
 writeFileSync(path('old'),body)
 writeFileSync(path('reference'),'# Ref\n\n[scope](old.md#top)')
 sync()
 const id=load().docs.find(x=>x.path==='changes/old.md').id
 renameSync(path('old'),path('new'))
 const [m]=check().moves
 assert.equal(m.suggestedGenoraId,id)
 assert.deepEqual(m.references,['changes/reference.md'])
 assert.equal(m.candidates[0].path,'changes/new.md')
 writeFileSync(path('copy'),body)
 assert.equal(check().moves[0].state,'Ambiguous')
 assert.equal(check().moves[0].suggestedGenoraId,undefined)
 assert.equal(readFileSync(path('new'),'utf8'),body)
 const pinned='---\ngenoraId: '+id+'\n---\n'+body
 writeFileSync(path('new'),pinned)
 assert.equal(check().moves[0].state,'Stable ID')
 writeFileSync(path('copy'),pinned)
 assert.throws(load,/ganda.*copy.md.*new.md/)
})
test('removed historical records and links remain traceable after a confirmed sync',t=>{
 const {root,sync,load,check}=fixture(t)
 const path=join(root,'changes','notes.md')
 writeFileSync(path,'# History\n~~~genora-data\n{"history":["one","two"]}\n~~~')
 sync()
 writeFileSync(path,'# History\n~~~genora-data\n{"history":["two"]}\n~~~')
 const v=load(),removed=check().removals
 assert.equal(removed.length,1)
 assert.equal(removed[0].type,'history')
 sync(v,{preview:true})
 assert.equal(v.historyReceipt,undefined)
 sync(v)
 const row=JSON.parse(readFileSync(v.historyReceipt,'utf8'))
 assert.ok(existsSync(v.historyReceipt+'.committed'))
 assert.equal(row.revision,v.revision)
 assert.deepEqual(row.changes,removed)
 assert.equal(sync(),0)
 const sample=previewIdentity(v,{index:{entries:['decisions','events','evidence','runs'].map(type=>({id:type,type}))},relations:{links:[{from:'A',to:'B',field:'evidenceIds'}]}})
 assert.equal(sample.removals.length,5)
})
test('review each unchanged linked document once, even with multiple impacted owners',()=>{
 const links=['document','docId'].map(field=>({field,from:'feature',to:'DOC'}))
 const rows=docReview({links},{changed:[],impacted:['feature']})
 assert.equal(rows.length,1)
 assert.match(rows[0].message,/may be affected/)
 assert.deepEqual(docReview({links},{changed:['DOC'],impacted:['feature']}),[])
})

import {vault} from './checkpoints.mjs'
test('recover the exact prior revision only from a matching full-file proof',t=>{
 const {root,read,write,first,sync}=fixture(t)
 writeFileSync(join(root,'delivery.md'),'# Changed')
 sync()
 const original=read('revisions')
 write('revisions','{')
 const plan=recover(root)
 assert.ok(plan.history.includes(first.revision))
 recover(root,plan.token)
 assert.equal(read('revisions'),original)
 assert.equal(sync(),0)
 write('revisions','{')
 const token=recover(root).token
 const file=join(vault(root),'last-index.proof')
 const proof=JSON.parse(readFileSync(file,'utf8'))
 writeFileSync(file,JSON.stringify({...proof,previousRevision:'unrelated'}))
 assert.throws(()=>recover(root,token),/preview changed/)
 const fallback=recover(root)
 assert.match(fallback.history,/unavailable/)
 recover(root,fallback.token)
 assert.equal(JSON.parse(read('revisions')).previousRevision,undefined)
})

test('overlapping and independent edits keep both working copies available after a stale publication attempt',t=>{
 for(const name of ['product','engineering']){
  const {parent,root,sync,load,read,check}=fixture(t)
  const a=join(root,'product.md'),b=join(root,name+'.md')
  const before=read('index')
  const proposal='# Proposed product'
  writeFileSync(a,proposal)
  const first=load()
  const draft=join(parent,'first.md')
  writeFileSync(draft,readFileSync(a))
  const other='# Accepted '+name
  assert.throws(()=>sync(first,{beforeWrite:()=>writeFileSync(b,other)}),/Source changed/)
  assert.equal(read('index'),before)
  assert.equal(readFileSync(draft,'utf8'),proposal)
  assert.equal(readFileSync(b,'utf8'),other)
  if(a!==b)assert.equal(readFileSync(a,'utf8'),proposal)
  sync()
  const newer=read('index')
  assert.throws(()=>sync(first),/Source changed/)
  assert.equal(read('index'),newer)
  assert.equal(check().state,'Healthy')
 }
})

test('persistent permission denial on a later index file restores the original set',t=>{
 const {root,read,dir,sync,check}=fixture(t)
 const before=keys.map(read),files=readdirSync(dir).sort()
 const source=join(root,'product.md')
 writeFileSync(source,'# Keep newer content')
 const child=interrupt(root,3,'deny')
 assert.notEqual(child.status,0)
 assert.match(child.stderr,/persistent permission denied/)
 assert.deepEqual(keys.map(read),before)
 assert.deepEqual(readdirSync(dir).sort(),files)
 assert.equal(readFileSync(source,'utf8'),'# Keep newer content')
 sync()
 assert.equal(check().state,'Healthy')
})
