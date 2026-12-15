import test from 'node:test'
import assert from 'node:assert/strict'
import childProcess,{execFileSync} from 'node:child_process'
import {appendFileSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {persist} from './content-index.mjs'
import {documentId} from './document-sources.mjs'
import {fence} from './project.mjs'
import {loadProject,projectCommand} from './project-workflow.mjs'

function fixture(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'genora document drift '))),room=join(root,'.room')
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^GIT_/i.test(key)))
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'})
 const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
  '-c','core.hooksPath=.no-hooks','-c','commit.gpgsign=false',...args],{cwd:root,env,windowsHide:true})
 const commit=(...files)=>{
  git('add','--',...files)
  git('commit','-qm','fixture')
 }
 git('init','-q','--template=')
 mkdirSync(room)
 const data=(name,record)=>writeFileSync(join(room,name+'.md'),'# '+name+'\n'+fence('data',record))
 const docId=documentId('product.md','')
 const product=text=>data('product',{features:[{id:'F',name:'Login',docId},{id:'DASH',name:'Dashboard',docId}],
  requirements:[{id:'REQ',text,featureId:'DASH'}]})
 const endpoint=path=>data('engineering',{endpoints:[
  {id:'API',name:'Login',kind:'api',featureIds:['F'],method:'POST',path,source:'login.js'}
 ]})
 const source=path=>writeFileSync(join(root,'login.js'),"export function login(){return fetch('"+path+"',{method:'POST'})}\n")
 const sync=()=>{
  const {inv,m}=loadProject(room)
  return persist(room,inv,m.id)
 }
 const check=(...args)=>projectCommand(['check',root,'--feature','F',...args]).quality
 data('INDEX',{schemaVersion:1,id:'P',capabilities:['web','api']})
 product('Show dashboard')
 writeFileSync(join(room,'experience.md'),fence('canvas',[{id:'S',name:'Login',featureIds:['F'],route:'/login',source:'login.js'}]))
 endpoint('/api/login')
 source('/api/login')
 commit('login.js','.room/INDEX.md','.room/product.md','.room/experience.md','.room/engineering.md')
 sync()
 return {root,room,commit,sync,source,endpoint,product,check}
}

function expectIssue(quality,code,path){
 assert.notEqual(quality.status,'ready')
 assert.ok(quality.issues.some(item=>item.code===code),JSON.stringify(quality.issues))
 const file=quality.files.find(item=>item.path===path)
 assert.ok(file,path)
 assert.equal(file.status,code==='unmapped-file'?'unmapped':'review')
 if(code==='documentation-drift')assert.deepEqual(file.featureIds,['F'])
}

test('a CLI hint, unrelated requirement in the same document and whitespace cannot cover a changed login endpoint',t=>{
 const {room,source,product,endpoint,check}=fixture(t)
 const index=join(room,'.genora/revisions.json'),before=readFileSync(index)
 assert.equal(check().status,'ready')
 source('/api/session')
 expectIssue(check(),'documentation-drift','login.js')
 expectIssue(check('--doc','.room/engineering.md'),'documentation-drift','login.js')
 product('Show dashboard in English')
 expectIssue(check(),'documentation-drift','login.js')
 product('Show dashboard')
 appendFileSync(join(room,'engineering.md'),'\n')
 expectIssue(check(),'documentation-drift','login.js')
 endpoint('/api/session')
 assert.equal(check().status,'ready')
 assert.deepEqual(readFileSync(index),before)
})

test('a code-only commit and index updates retain drift until its contract changes, then detect a later regression',t=>{
 const {source,endpoint,commit,sync,check}=fixture(t)
 source('/api/session')
 commit('login.js')
 expectIssue(check(),'documentation-drift','login.js')
 sync()
 expectIssue(check(),'documentation-drift','login.js')
 endpoint('/api/session')
 assert.equal(check().status,'ready')
 commit('.room/engineering.md')
 sync()
 assert.equal(check().status,'ready')
 source('/api/session/v2')
 expectIssue(check(),'documentation-drift','login.js')
})

test('an unmapped module remains visible in a feature check after commit and index sync',t=>{
 const {root,commit,sync,check}=fixture(t)
 writeFileSync(join(root,'unknown.js'),'export function orders(){}\n')
 expectIssue(check(),'unmapped-file','unknown.js')
 commit('unknown.js')
 expectIssue(check(),'unmapped-file','unknown.js')
 sync()
 expectIssue(check(),'unmapped-file','unknown.js')
})

test('an accepted documentation exception binds to the owner and exact source bytes, with history after sync',t=>{
 const {check,source,room,sync}=fixture(t)
 source('/api/login?mode=full')
 expectIssue(check(),'documentation-drift','login.js')
 sync()
 const next=check()
 assert.ok(next.history.some(x=>x.path==='login.js'&&x.status==='review'))
 const value=next.files[0].sourceHash
 const decision={id:'DEC-001',name:'No user-facing change',status:'Accepted',at:'2026-01-01T00:00:00Z',
  key:'documentation-neutral:login.js',value,affectedIds:['F'],rationale:'Preserves the existing default mode.'}
 const owner=join(room,'product.md'),original=readFileSync(owner,'utf8')
 const update=d=>writeFileSync(owner,original+'\n'+fence('data',{decisions:[d]}))
 update({...decision,status:'Proposed'})
 expectIssue(check(),'documentation-drift','login.js')
 update({...decision,affectedIds:['DASH']})
 expectIssue(check(),'documentation-drift','login.js')
 update(decision)
 assert.equal(check().files[0].status,'exempt')
 sync()
 assert.ok(check().history.some(x=>x.status==='exempt'&&x.decision==='DEC-001'))
 source('/api/other')
 expectIssue(check(),'documentation-drift','login.js')
})

test('removal survives repeated index updates and a restored record closes it',t=>{
 const {room,sync,check}=fixture(t)
 const file=join(room,'engineering.md'),original=readFileSync(file)
 writeFileSync(file,'# Engineering\n')
 for(let i=0;i<2;i++){
  const q=check()
  assert.ok(q.issues.some(x=>x.code==='removed-record'&&x.ids.includes('API')))
  assert.ok(q.removed.find(r=>r.id==='API').previousHash)
  sync()
 }
 writeFileSync(file,original)
 assert.equal(check().status,'ready')
})

test('a committed move with the same mapped identities can be reconciled',t=>{
 const {room,root,check,commit,sync}=fixture(t)
 const file=join(root,'login.js')
 writeFileSync(join(root,'access.js'),readFileSync(file))
 rmSync(file)
 commit('login.js','access.js')
 assert.notEqual(check().status,'ready')
 for(const doc of ['experience.md','engineering.md']){
  const path=join(room,doc)
  writeFileSync(path,readFileSync(path,'utf8').replace('login.js','access.js'))
 }
 assert.equal(check().status,'ready')
 sync()
 assert.equal(check().status,'ready')
})

test('project check and Studio snapshot share Git scope and do not erase unresolved findings during recovery',async t=>{
 const {room,root,sync,check,source}=fixture(t)
 const {assessDocuments}=await import('./project-quality.mjs')
 const {recover}=await import('./recovery.mjs')
 source('/api/unverified')
 sync()
 const file=join(room,'.genora/revisions.json')
 const data=JSON.parse(readFileSync(file))
 data.documentation.pending=[]
 writeFileSync(file,JSON.stringify(data))
 assert.ok(recover(room).canRecover)
 recover(room,recover(room).token)
 expectIssue(check(),'documentation-drift','login.js')
 writeFileSync(join(root,'new.js'),'export const newApi=1')
 const {inv,m,changes}=loadProject(room)
 const studio=assessDocuments(m,inv,{changes}).quality
 expectIssue(studio,'unmapped-file','new.js')
 assert.deepEqual(studio,projectCommand(['check',root]).quality)
})

test('removing a ledger from a published revision cannot erase drift or pass as a pre-ledger index',async t=>{
 const {room,commit,source,sync,check}=fixture(t)
 const {recover}=await import('./recovery.mjs')
 const {vault}=await import('./checkpoints.mjs')
 source('/api/session')
 commit('login.js')
 sync()
 const file=join(room,'.genora/revisions.json'),proof=join(vault(room,false),'last-index.proof')
 const original=readFileSync(file),receipt=readFileSync(proof)
 const state=JSON.parse(original)
 delete state.documentation
 writeFileSync(file,JSON.stringify(state))
 const changed=readFileSync(file)
 assert.equal(check().status,'blocked')
 assert.throws(sync,/Documentation ledger/)
 assert.deepEqual(readFileSync(file),changed)
 const preview=recover(room)
 assert.ok(preview.canRecover)
 const invalid=JSON.parse(receipt)
 invalid.documentation.pending=[]
 writeFileSync(proof,JSON.stringify(invalid))
 assert.equal(recover(room).canRecover,false)
 assert.throws(()=>recover(room,preview.token),/preview changed/)
 writeFileSync(proof,receipt)
 recover(room,recover(room).token)
 assert.deepEqual(readFileSync(file),original)
 expectIssue(check(),'documentation-drift','login.js')
 assert.equal(sync(),0)
})

test('a genuine old index without a documentation ledger remains readable and untouched',async t=>{
 const {room,check}=fixture(t)
 const {vault,checksum}=await import('./checkpoints.mjs')
 const file=join(room,'.genora/revisions.json'),proof=join(vault(room,false),'last-index.proof')
 const state=JSON.parse(readFileSync(file)),receipt=JSON.parse(readFileSync(proof))
 delete state.documentation
 delete receipt.documentation
 const old=JSON.stringify(state,null,2)+'\n'
 writeFileSync(file,old)
 receipt.sha256=checksum(old)
 writeFileSync(proof,JSON.stringify(receipt))
 assert.equal(check().status,'ready')
 assert.equal(readFileSync(file,'utf8'),old)
})

test('withdrawn, re-owned and superseded documentation waivers reopen and survive repeat sync',t=>{
 const {room,check,source,sync}=fixture(t)
 source('/api/login?mode=full')
 const value=check().files.find(x=>x.path==='login.js').sourceHash
 const d={id:'DEC',name:'Refactor',status:'Accepted',at:'2026-01-01T00:00:00Z',
  key:'documentation-neutral:login.js',value,affectedIds:['F'],rationale:'Same default mode.'}
 const path=join(room,'product.md'),before=readFileSync(path,'utf8')
 const update=decisions=>writeFileSync(path,before+'\n'+fence('data',{decisions}))
 for(const decisions of [[{...d,status:'Rejected'}],[{...d,affectedIds:['DASH']}],
   [d,{...d,id:'NEW',supersedes:d.id,key:'mode',value:'confirm'}]]){
  update([d])
  sync()
  const accepted=check()
  assert.equal(accepted.status,'ready',JSON.stringify(accepted.issues))
  assert.equal(sync(),0)
  update(decisions)
  expectIssue(check(),'documentation-drift','login.js')
  sync()
  expectIssue(check(),'documentation-drift','login.js')
  assert.equal(sync(),0)
 }
 assert.deepEqual(check().history.filter(h=>h.path==='login.js').map(h=>h.status),
  ['exempt','review','exempt','review','exempt','review'])
})

test('expanding code ownership does not inherit the previous single-owner waiver',t=>{
 const {room,check,source,sync}=fixture(t)
 source('/api/login?mode=full')
 const value=check().files.find(x=>x.path==='login.js').sourceHash
 appendFileSync(join(room,'product.md'),'\n'+fence('data',{decisions:[{
  id:'DEC',name:'Refactor',status:'Accepted',at:'2026-01-01T00:00:00Z',key:'documentation-neutral:login.js',
  value,affectedIds:['F'],rationale:'Same default mode.'
 }]}))
 sync()
 const file=join(room,'engineering.md')
 writeFileSync(file,readFileSync(file,'utf8').replace('"featureIds": [','"featureIds": ["DASH",'))
 for(let i=0;i<2;i++){
  const q=check()
  assert.ok(q.issues.some(x=>x.code==='documentation-drift'&&x.ids.includes('DASH')))
  assert.equal(q.files.find(x=>x.path==='login.js').status,'review')
  sync()
 }
})

test('deleting an unmapped addition closes only that path, including an untracked revert',t=>{
 const {root,check,sync,commit}=fixture(t)
 const file=join(root,'temporary.js')
 writeFileSync(file,'export function temporary(){}')
 writeFileSync(join(root,'keep.js'),'export function keep(){}')
 sync()
 expectIssue(check(),'unmapped-file','temporary.js')
 rmSync(file)
 assert.deepEqual(check().files.map(x=>x.path),['keep.js'])
 sync()
 assert.equal(sync(),0)
 writeFileSync(file,'export function temporary(){}')
 commit('temporary.js')
 sync()
 expectIssue(check(),'unmapped-file','temporary.js')
 rmSync(file)
 commit('temporary.js')
 sync()
 const q=check()
 assert.deepEqual(q.files.map(x=>x.path),['keep.js'])
 assert.deepEqual(q.history.filter(x=>x.path==='temporary.js').map(x=>x.status),['unmapped','resolved','unmapped','resolved'])
 assert.equal(sync(),0)
})

test('a legacy Reviewed feature needs acceptance but is not an unreviewed candidate',t=>{
 const {room,check}=fixture(t)
 const path=join(room,'product.md'),before=readFileSync(path,'utf8')
 const set=reviewStatus=>writeFileSync(path,before.replace('"name": "Login"', '"name": "Login", "reviewStatus": "'+reviewStatus+'"'))
 set('Reviewed')
 const q=check()
 assert.equal(q.status,'review')
 assert.ok(q.issues.some(i=>i.code==='feature-reviewed'&&i.level==='review'))
 assert.ok(!q.issues.some(i=>i.code==='feature-candidate'))
 set('Pending')
 assert.equal(check().status,'blocked')
 set('Approved')
 assert.equal(check().status,'ready')
})

test('a repeated worktree timeout keeps the documentation gate under review and explains why',t=>{
 const {check,room}=fixture(t)
 const file=join(room,'.genora/revisions.json'),before=readFileSync(file)
 const original=childProcess.spawnSync
 t.mock.method(childProcess,'spawnSync',(cmd,args,opts)=>cmd==='git'&&args.includes('status')?
  {error:{code:'ETIMEDOUT'},stdout:'? PRIVATE_INCOMPLETE\0'}:original(cmd,args,opts))
 const result=check()
 assert.equal(result.status,'review',JSON.stringify(result.issues))
 assert.ok(result.issues.some(row=>row.code==='scope-unavailable'&&JSON.stringify(row).includes('timed out twice')))
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_INCOMPLETE/)
 assert.deepEqual(readFileSync(file),before)
})
