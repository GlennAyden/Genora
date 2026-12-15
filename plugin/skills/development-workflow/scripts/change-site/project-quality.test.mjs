import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,unlinkSync} from 'node:fs'
import {project,fence} from './project.mjs'
import {inventory} from './inventory.mjs'
import {inspectDelta,persist} from './content-index.mjs'
import {derive} from './derive.mjs'
import {documentId} from './document-sources.mjs'
import {projectQuality} from './project-quality.mjs'

function setup(t){
 const root=mkdtempSync(join(tmpdir(),'genora-docs-')),room=join(root,'.room')
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 mkdirSync(room)
 const src=join(root,'login.js')
 const product=join(room,'product.md')
 const docId=documentId('product.md','')
 writeFileSync(src,'export function login(){}')
 writeFileSync(join(room,'INDEX.md'),'# Test\n'+fence('data',{schemaVersion:1,id:'P',capabilities:['web']}))
 writeFileSync(product,'# Access\n\nLogin\n'+fence('data',{features:[{id:'F',name:'Login',docId}]}))
 writeFileSync(join(room,'experience.md'),fence('canvas',[{id:'S',name:'Login',featureIds:['F'],source:'login.js'}]))
 function current(){
  const input=project(room),m=input.render(),inv=inventory(input,m),options=inspectDelta(room,inv)
  derive(m,inv,options.changes)
  return {m,inv,check:extra=>projectQuality(m,inv,{...options,...extra})}
 }
 return {root,room,product,src,current,save:()=>persist(room,current().inv,'P')}
}
const codes=report=>report.issues.map(x=>x.code)

test('quality uses an unchanged baseline and the owner document for documented code changes',t=>{
 const {room,product,src,current,save}=setup(t)
 assert.ok(codes(current().check()).includes('no-baseline'))
 save()
 const index=join(room,'.genora/revisions.json'),before=readFileSync(index)
 assert.equal(current().check({kind:'feature',feature:'F'}).status,'ready')
 writeFileSync(src,'export function login(){return 1}')
 const draft=current()
 assert.equal(draft.check().status,'review')
 assert.ok(codes(draft.check({docs:['.room/INDEX.md']})).includes('documentation-drift'))
 assert.deepEqual(draft.check().files[0].featureIds,['F'])
 assert.equal(draft.check({docs:['.room/product.md']}).status,'review')
 writeFileSync(product,readFileSync(product,'utf8')+'\nSign in once.\n')
 assert.equal(current().check({feature:'F'}).status,'ready')
 assert.deepEqual(readFileSync(index),before)
 unlinkSync(src)
 assert.ok(codes(current().check()).includes('missing-source'))
})
test('new features need a declared, confirmed owner and a mapped behavior',t=>{
 const {current,save}=setup(t)
 save()
 const {m,inv,check}=current()
 assert.equal(check({kind:'feature'}).status,'blocked')
 assert.ok(codes(check({kind:'feature',feature:'DASH'})).includes('unknown-feature'))
 const feature={id:'DASH',name:'Dashboard',reviewStatus:'Pending'}
 const draft={...m,features:[...m.features,feature],content:{}}
 const report=projectQuality(draft,inv,{feature:'DASH',kind:'feature'})
 assert.equal(report.status,'blocked')
 for(const code of ['feature-document','feature-behavior','feature-candidate'])assert.ok(codes(report).includes(code))
 assert.equal(projectQuality(draft,inv,{feature:'F'}).status,'ready')
})
test('stale evidence, a broken index and legacy content cannot silently pass',t=>{
 const {current,save}=setup(t)
 save()
 const {m,inv}=current()
 const stale={...m,content:{...m.content,staleEvidence:['EVID']}}
 assert.ok(codes(projectQuality(stale,inv)).includes('stale-evidence'))
 const damaged=projectQuality(m,{...inv,integrity:{state:'Needs attention',blocked:true}})
 assert.equal(damaged.status,'blocked')
 const legacy=projectQuality({screens:[],content:{}},{})
 assert.equal(legacy.status,'review')
 assert.ok(codes(legacy).includes('legacy'))
})
test('unregistered changes remain visible, with bounded output and no private paths',t=>{
 const {current,save}=setup(t)
 save()
 const {check}=current()
 const reports=check({files:['src/dashboard.js','dist/index.js','credentials.json','.env','../outside.js','C:/data/secrets.txt','.room/.genora/index.json']})
 assert.ok(codes(reports).includes('unmapped-file'))
 assert.deepEqual(reports.files.map(f=>f.path),['src/dashboard.js'])
 assert.equal(reports.status,'review')
 const many=check({files:Array.from({length:200},(_,i)=>'src/page'+i+'.js')})
 assert.equal(many.files.length,120)
 assert.equal(many.truncated,true)
})
