import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {planPrototype,commitPrototype,registerPrototype} from './prototype.mjs'
import {inventory} from './inventory.mjs'
import {PNG} from 'pngjs'
import {init,editable,project} from './project.mjs'
import {planSelection,commitSelection} from './selection.mjs'

const payload=(opts='ABC')=>({reason:'Pilihan pemilik',choices:[...opts].map((optionId,i)=>({screenId:'SCR-00'+(i+1),optionId}))})
function fixture(t,old=false){
 const dir=mkdtempSync(join(tmpdir(),'genora-choose-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const room=join(dir,'.room')
 if(old)mkdirSync(room)
 else init(room,'Contoh',['web'])
 const screens=['Masuk','Beranda','Profil','Lain'].map((name,i)=>{
  const id='SCR-00'+(i+1),explorationId=i===3?'EXP-002':'EXP-001'
  const options=[...'ABC'].map((key,j)=>{
   const image=(old?'alternatives/'+key:'assets/explorations/'+explorationId+'/'+key+'/'+id+'/desktop')+'/'+id+'.png'
   const png=new PNG({width:2,height:2})
   png.data.fill(32+i*30+j)
   mkdirSync(dirname(join(room,image)),{recursive:true})
   writeFileSync(join(room,image),PNG.sync.write(png))
   return {id:key,image,managed:true}
  })
  return {name,id,...(old?{}:{explorationId}),options,views:[{id:'VIEW-00'+(i+1),device:'Desktop',state:'Default'}]}
 })
 const file=join(room,old?'studio.json':'experience.md')
 if(old)writeFileSync(file,JSON.stringify({title:'Before',screens}))
 else{
  const input=editable(room)
  input.model.screens=screens
  input.saveScreens()
 }
 return {room,screens,file,original:readFileSync(file,'utf8')}
}
test('mixed choices update only requested screens and protect a referenced file',t=>{
 const {room,screens,file,original}=fixture(t)
 const preserved=screens[0].options[1].image
 writeFileSync(join(room,'changes','memo.md'),'![Riwayat](../'+preserved+')')
 const p=payload(),plan=planSelection(room,p)
 assert.equal(readFileSync(file,'utf8'),original)
 assert.ok(!existsSync(join(room,'assets','designs')))
 assert.ok(plan.preview.protected.includes(preserved))
 assert.equal(plan.preview.promotions.length,3)
 assert.equal(plan.preview.remove.length,5)
 assert.deepEqual(commitSelection(room,p,plan.signature).skipped,[])
 const fresh=project(room).model.screens
 for(const [i,a] of fresh.slice(0,3).entries()){
  assert.equal(a.approval.optionId,'ABC'[i])
  assert.equal(a.designStatus,'Approved')
  assert.equal(a.options,undefined)
  const v=a.views[0]
  assert.ok(v.designAssetId&&v.designRevision)
  assert.deepEqual(readFileSync(join(room,v.design)),readFileSync(join(room,screens[i].options[i].image)))
 }
 assert.deepEqual(fresh[3],screens[3])
 assert.ok(existsSync(join(room,preserved)))
 assert.ok(existsSync(join(room,'.genora')))
 for(const path of plan.preview.remove)assert.ok(!existsSync(join(room,path)))
})
test('reject mixed explorations, stale content, stale choices and duplicate screens',t=>{
 const {room,file,original}=fixture(t)
 assert.throws(()=>planSelection(room,payload('ABCA')),/eksplorasi/)
 const p=payload('B'),plan=planSelection(room,p)
 assert.throws(()=>planSelection(room,{...p,choices:[...p.choices,...p.choices]}),/ganda/)
 assert.throws(()=>commitSelection(room,payload('A'),plan.signature),/Pratinjau/)
 writeFileSync(file,original+'\nCatatan baru\n')
 assert.throws(()=>commitSelection(room,p,plan.signature),/Pratinjau/)
 assert.equal(readFileSync(file,'utf8'),original+'\nCatatan baru\n')
})
test('failed index update rolls back active assets and canvas before cleanup',t=>{
 const {room,screens,file,original}=fixture(t)
 mkdirSync(join(room,'.genora'),{recursive:true})
 writeFileSync(join(room,'.genora','update.lock'),'other process')
 const p=payload('A'),plan=planSelection(room,p)
 assert.throws(()=>commitSelection(room,p,plan.signature),/EEXIST|lock/)
 assert.equal(readFileSync(file,'utf8'),original)
 for(const o of screens[0].options)assert.ok(existsSync(join(room,o.image)))
 for(const x of plan.preview.promotions)assert.ok(!existsSync(join(room,x.to)))
})
test('legacy JSON CLI does not default to every screen, preview preserves original',t=>{
 const {room,file,original,screens}=fixture(t,true)
 const cli=(...args)=>execFileSync(process.execPath,[fileURLToPath(new URL('choose.mjs',import.meta.url)),file,'B',...args],{encoding:'utf8',stdio:'pipe'})
 assert.throws(()=>cli(),/--screen/)
 const args=['--screen','SCR-001'],{ticket}=JSON.parse(cli(...args))
 assert.equal(readFileSync(file,'utf8'),original)
 cli(...args,'--ticket',ticket,'--confirm')
 const result=JSON.parse(readFileSync(file,'utf8'))
 assert.equal(result.screens[0].approval.optionId,'B')
 assert.deepEqual(result.screens.slice(1),screens.slice(1))
 assert.equal(result.title,'Before')
 assert.ok(!existsSync(join(room,'.genora')))
})
test('old Markdown fence and text survive focused approval, unmanaged alternatives stay',t=>{
 const {room,file,original,screens}=fixture(t)
 writeFileSync(file,original.replace('genora-canvas','gramework-canvas').replaceAll('"managed": true','"managed": false')+'\nArsip lama\n')
 const p=payload('C')
 commitSelection(room,p,planSelection(room,p).signature)
 assert.match(readFileSync(file,'utf8'),/~~~gramework-canvas[\s\S]*Arsip lama/)
 for(const x of screens[0].options)assert.ok(existsSync(join(room,x.image)))
})
function hybridSetup(t){
 const {room}=fixture(t)
 const p=payload('A')
 const opts={screenId:'SCR-001',revision:'proto-1',source:'preview.html',files:['theme.css'],url:'http://127.0.0.1:3210/login',views:[{viewId:'VIEW-001',image:'assets/captures/prototypes/report.png'}]}
 const code=join(dirname(room),opts.source)
 const css=join(dirname(room),'theme.css')
 const shot=join(room,opts.views[0].image)
 mkdirSync(dirname(shot),{recursive:true})
 const png=new PNG({width:2,height:2})
 png.data.fill(195)
 writeFileSync(shot,PNG.sync.write(png))
 writeFileSync(code,'<h1>Demo</h1>')
 writeFileSync(css,'body{color:navy}')
 assert.throws(()=>registerPrototype(room,opts),/desain aktif/)
 commitSelection(room,p,planSelection(room,p).signature)
 const info=()=>{const input=project(room);return inventory(input,input.render()).prototypes.get('SCR-001')}
 const screen=()=>project(room).model.screens[0]
 assert.equal(info().prototypeState,'missing')
 return {room,opts,shot,code,css,info,screen,approval:{screenId:'SCR-001',reason:'Sudah mencoba simulasi'}}
}

test('approval binds a visual selection, declared dependencies, revision and immutable PNG',t=>{
 const {room,opts,shot,css,info,screen,approval}=hybridSetup(t)
 registerPrototype(room,opts)
 assert.equal(info().prototypeState,'review')
 const snap=join(room,screen().codePrototype.views[0].image)
 const original=readFileSync(shot)
 writeFileSync(shot,'changed input')
 assert.deepEqual(readFileSync(snap),original)
 const preview=planPrototype(room,approval)
 assert.throws(()=>commitPrototype(room,{...approval,reason:'Other'},preview.signature),/berubah/)
 writeFileSync(css,'body{color:red}')
 assert.equal(info().prototypeState,'stale')
 assert.throws(()=>commitPrototype(room,approval,preview.signature))
 writeFileSync(css,'body{color:navy}')
 commitPrototype(room,approval,planPrototype(room,approval).signature)
 assert.equal(info().prototypeState,'approved')
 assert.equal(screen().designStatus,'Approved')
 assert.notEqual(screen().status,'Done')
 assert.throws(()=>commitPrototype(room,approval,preview.signature))
 writeFileSync(css,'body{color:blue}')
 assert.equal(info().prototypeState,'stale')
 assert.throws(()=>registerPrototype(room,opts),/revisi kode baru/)
 writeFileSync(shot,original)
 registerPrototype(room,{...opts,revision:'proto-2'})
 assert.equal(info().prototypeState,'review')
 assert.deepEqual(readFileSync(snap),original)
 assert.equal(screen().prototypeHistory[0].approval.reason,approval.reason)
 assert.equal(screen().prototypeHistory[0].revision,'proto-1')
})
test('reject invalid addresses, missing coverage and unauthorized code paths before writing',t=>{
 const {room,opts,screen}=hybridSetup(t)
 for(const url of ['https://example.org','http://localhost:9999/login?secret=1','http://foo@127.0.0.1','javascript:alert(1)'])
  assert.throws(()=>registerPrototype(room,{...opts,url}),/lokal/)
 assert.throws(()=>registerPrototype(room,{...opts,source:'../example.html'}))
 assert.throws(()=>registerPrototype(room,{...opts,views:[]}))
 assert.throws(()=>registerPrototype(room,{...opts,native:'emulator'}))
 assert.equal(screen().codePrototype,undefined)
 assert.ok(!existsSync(join(room,'assets','prototypes')))
})
test('prototype CLI previews separately and never modifies code during approval',t=>{
 const {room,opts,code,screen,info}=hybridSetup(t)
 const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('prototype-cli.mjs',import.meta.url)),room,'--screen',opts.screenId,...args],{encoding:'utf8',stdio:'pipe'}))
 cli('--source',opts.source,'--revision',opts.revision,'--url',opts.url,'--view','VIEW-001='+opts.views[0].image)
 const args=['--approve','--reason','Diperiksa']
 const {ticket}=cli(...args)
 assert.equal(screen().codePrototype.approval,undefined)
 cli(...args,'--confirm','--ticket',ticket)
 assert.equal(info().prototypeState,'approved')
 assert.equal(readFileSync(code,'utf8'),'<h1>Demo</h1>')
})
test('native runtime instructions stay separate from browser evidence',t=>{
 const {room,opts,screen,info}=hybridSetup(t)
 const input=editable(room)
 for(const a of input.model.screens){
  a.platformId='TGT-ANDROID'
  a.navigationKind='screen'
 }
 input.saveScreens()
 const index=join(room,'INDEX.md')
 writeFileSync(index,readFileSync(index,'utf8').replace('"schemaVersion": 1','"targets": [{"id":"TGT-ANDROID","name":"Android","platform":"android","technology":"Kotlin"}], "schemaVersion": 1'))
 assert.throws(()=>registerPrototype(room,opts),/native/)
 const {url,...native}=opts
 registerPrototype(room,{...native,native:'Gunakan emulator Android'})
 assert.equal(screen().codePrototype.views[0].captureKind,'native')
 assert.equal(screen().codePrototype.url,undefined)
 assert.equal(info().prototypeState,'review')
})
