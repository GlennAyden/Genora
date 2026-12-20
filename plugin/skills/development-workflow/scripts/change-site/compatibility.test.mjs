import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {project} from './project.mjs'
import {bytes} from './goal-fixture.mjs'
import {inventory} from './inventory.mjs'
import {discover} from './document-sources.mjs'

function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'genora-compat-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const root=join(base,'.room')
 function write(name,value='# Test'){
  const file=join(root,name)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,value)
 }
 const inspect=()=>{const input=project(root);return inventory(input,input.render())}
 return {root,write,inspect}
}
test('nested legacy system contributes to revision and domain mapping, without sensitive files',t=>{
 const {root,write,inspect}=fixture(t)
 for(const file of ['INDEX.md','system/09-api.md','system/11-content.md','system/unknown.md','changes/item/01-brief.md','.genora/private.md','system/credentials/password.md'])write(file)
 const before=inspect()
 assert.equal(before.docs.length,5)
 const rows=discover(root).rows
 assert.equal(rows.find(x=>x.path==='system/09-api.md').domain,'engineering')
 assert.equal(rows.find(x=>x.path==='system/11-content.md').domain,'experience')
 assert.equal(rows.find(x=>x.path==='system/unknown.md').domain,'system')
 write('system/09-api.md','# New API')
 assert.notEqual(inspect().revision,before.revision)
})
test('incomplete and mixed packages retain auxiliary documents and explain omissions',t=>{
 const {root,write,inspect}=fixture(t)
 for(const file of ['01-brief.md','02-requirements.md','04-other.md','INDEX.md','product.md','notes.md'])write(file)
 assert.equal(discover(root).standalone,false)
 const inv=inspect()
 assert.equal(inv.docs.length,6)
 assert.equal(discover(root).rows.find(row=>row.name==='notes.md').packageRole,'reference')
 assert.ok(inv.warnings.some(x=>x.includes('04-design.md')))
})

import {revisionOf} from './inventory.mjs'
test('canonical revision preserves arrays, language and changes to source text',t=>{
 assert.equal(revisionOf({a:{z:2,b:1},b:3}),revisionOf({b:3,a:{b:1,z:2}}))
 assert.notEqual(revisionOf([1,2]),revisionOf([2,1]))
 const {root,write,inspect}=fixture(t)
 write('INDEX.md','---\nlang: en-gb\n---\n# Sample')
 assert.equal(project(root).language,'en-GB')
 write('studio.json','{"title":"Title","description":"Description"}')
 const rev=inspect().revision
 write('studio.json','{"description":"Description","title":"Title"}')
 assert.equal(rev,inspect().revision)
 write('INDEX.md','---\nlang: id\n---\n# Sample')
 assert.notEqual(rev,inspect().revision)
})

import {documentRoutes,emitAliases} from './document-routes.mjs'
test('previous map preserves bookmark identity across insertions and removal',t=>{
 const {root,write,inspect}=fixture(t)
 write('INDEX.md');write('experience.md')
 const pages=()=>discover(root).rows.map((d,i)=>({...d,url:i?'doc-'+i+'.html':'index.html'}))
 const before=pages(),prev=join(root,'export')
 const map=documentRoutes(before,inspect(),root,null)
 write('export/assets/document-routes.json',JSON.stringify(map))
 write('product.md')
 const after=pages().filter(x=>!x.path.startsWith('export/'))
 const next=documentRoutes(after,inspect(),root,null,prev,true)
 assert.equal(next.aliases['doc-1.html'],before[1].documentId)
 assert.equal(after[2].url,before[1].url)
 const out=join(root,'result')
 mkdirSync(join(out,'assets'),{recursive:true})
 for(const page of after)write('result/'+page.url,page.path)
 emitAliases(out,next,after.slice(0,2))
 assert.match(readFileSync(join(out,'doc-1.html'),'utf8'),/Document unavailable/)
})

import {initialReview,storageKey,pendingReview,reviewState} from './review-state.mjs'
import {reviewSession} from './review-draft.mjs'
test('folder draft is selectable beside saved review, cancel preserves both and old checks need review',async t=>{
 const old='0123456789abcdef',ids=new Set(['A'])
 const data=(project,note)=>({schema:1,project,revision:old,checks:{A:{state:'Lulus',note}}})
 const model={id:'app',legacyId:'dir',revision:'fedcba9876543210',saved:data('app','from file')}
 const local=storageKey('dir',old),original=JSON.stringify(data('dir','legacy'))
 const store={[local]:original,[storageKey('other',old)]:JSON.stringify(data('other','foreign')),getItem(k){return this[k]??null},setItem(k,v){this[k]=v}}
 Object.defineProperty(globalThis,'localStorage',{value:store,configurable:true})
 t.after(()=>{delete globalThis.localStorage})
 const session=reviewSession(model,ids)
 const options=session.snapshot().recovery
 assert.deepEqual(options.map(x=>x.source),['review.json','Browser'])
 assert.equal(session.snapshot().checks.A.note,'from file')
 session.recover(options[1])
 session.cancel()
 assert.equal(store[storageKey(model.id,model.revision)],undefined)
 session.recover(options[1])
 session.confirm()
 for(let i=0;i<150&&session.snapshot().writing;i++)await new Promise(done=>setTimeout(done,5))
 assert.equal(session.snapshot().writing,false)
 assert.equal(session.snapshot().failed,false)
 const saved=initialReview(model,ids)
 assert.equal(saved.checks.A.note,'legacy')
 assert.equal(reviewState(saved.checks.A,model.revision),pendingReview)
 assert.equal(store[local],original)
 assert.equal(model.saved.checks.A.note,'from file')
})

import {publishSources} from './studio-runtime.mjs'
import {createHash} from 'node:crypto'
import {readdirSync} from 'node:fs'
test('publishing a failed preview snapshot leaves no partial runtime or damage to earlier versions',t=>{
 const {root,write}=fixture(t)
 const dir=join(root,'tool'),guides=join(dir,'Guidelines')
 const key=createHash('sha256').update('{}').digest('hex').slice(0,12)
 write('tool/package-lock.json','{}')
 write('tool/Guidelines/testing.md','one')
 write(key+'/.ready','ready')
 const before=publishSources(join(root,key),dir,guides)
 assert.equal(publishSources(join(root,key),dir,guides,()=>assert.fail('active copy rewritten')),before)
 write('tool/Guidelines/testing.md','two')
 assert.throws(()=>publishSources(join(root,key),dir,guides,()=>{throw Error('EBUSY')}),/EBUSY/)
 assert.equal(readdirSync(dirname(before)).length,1)
 const after=publishSources(join(root,key),dir,guides)
 assert.notEqual(before,after)
 assert.deepEqual([before,after].map(x=>readFileSync(join(x,'Guidelines/testing.md'),'utf8')),['one','two'])
})

test('recognizes the complete 12-file profile at the project root',t=>{
 const {root,write,inspect}=fixture(t)
 for(const [i,key] of 'brief research scope requirements flows ui content architecture data security api testing'.split(' ').entries()){
  write(String(i+1).padStart(2,'0')+'-'+key+'.md')
 }
 assert.deepEqual(discover(root).warnings,[])
 assert.equal(inspect().docs.length,12)
 assert.equal(discover(root).standalone,false)
})

test('35-24 legacy JSON and both canvas fences preserve stable IDs, links, assets and task order',t=>{
 const screens=[{id:'signin',name:'Masuk',route:'/enter',actions:[],views:[
  {id:'phone',device:'Mobile',state:'Default',design:'assets/first.png'}],options:[{id:'A',image:'alternatives/A/a.png'}]}]
 const tasks=[{id:'T01',name:'First',status:'To do'},{id:'T02',name:'Second',status:'To do',depends:['T01']}]
 for(const mode of ['studio.json','genora','gramework']){
  const {root,write,inspect}=fixture(t)
  write('INDEX.md')
  if(mode==='studio.json')write(mode,JSON.stringify({screens,tasks}))
  else{
   write('experience.md','~~~'+mode+'-canvas\n'+JSON.stringify(screens)+'\n~~~')
   write('delivery.md','~~~'+mode+'-data\n'+JSON.stringify({tasks})+'\n~~~')
  }
  const snapshot=bytes(root)
  const first=inspect(),second=inspect()
  assert.equal(first.revision,second.revision)
  const model=project(root).model
  assert.deepEqual(model.screens,screens)
  assert.deepEqual(model.tasks,tasks)
  assert.deepEqual(bytes(root),snapshot)
  const assetPaths=['assets/first.png','alternatives/A/a.png']
  for(const path of assetPaths){
   assert.ok(first.warnings.some(x=>x.includes('aset tidak ditemukan')&&x.endsWith(path)))
   write(path,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'))
  }
  const withAssets=bytes(root),present=inspect()
  assert.deepEqual(bytes(root),withAssets)
  assert.ok(!present.warnings.some(x=>x.includes('aset tidak ditemukan')))
  assert.ok(present.links.some(x=>x.from==='T02'&&x.field==='depends'&&x.to==='T01'))
  for(const path of assetPaths){
   const asset=present.assets.find(x=>x.path===path)
   assert.ok(asset.hash)
   assert.ok(present.links.some(x=>x.from==='signin'&&x.to===asset.id))
  }
 }
})
