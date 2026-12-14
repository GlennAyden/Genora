import test from 'node:test'
import assert from 'node:assert/strict'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {schema} from './validate.mjs'
import {inspectArchitecture} from './architecture.mjs'
import {platformProfiles} from './platform-profiles.mjs'

const web={id:'TGT-WEB',name:'Portal',platform:'web',technology:'Next.js'}
const android={id:'TGT-ANDROID',name:'Android',platform:'android',technology:'Flutter'}
const ios={id:'TGT-IOS',name:'iPhone',platform:'ios',technology:'Flutter'}
function analyze(t,targets,entries=[],screens=[]){
 const base=mkdtempSync(join(tmpdir(),'genora-platform-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const files=entries.map(([platformId,path,body],i)=>{
  if(body!==undefined){
   const file=join(base,path)
   mkdirSync(dirname(file),{recursive:true})
   writeFileSync(file,body)
  }
  return {platformId,path,found:body!==undefined,targetId:'IMPL-'+i}
 })
 const m={id:'PRJ-1',architectureVersion:1,capabilities:['web','mobile','api'],targets,screens}
 return inspectArchitecture(m,{nodes:new Map(),rules:schema['x-genora']},base,files)
}

test('technology guides follow target scope and directory overrides require rationale',()=>{
 const technologies=['Next.js','Flutter','React Native','Kotlin/Compose','Swift/SwiftUI','Electron','Tauri','.NET','Python']
 const profiles=platformProfiles({targets:technologies.map((technology,i)=>({...web,id:'TGT-'+i,technology}))})
 assert.equal(new Set(profiles.map(p=>p.guide)).size,technologies.length)
 assert.equal(platformProfiles({targets:[{...web,root:'apps/portal',reason:'Monorepo'}]})[0].root,'apps/portal')
 assert.throws(()=>platformProfiles({targets:[{...web,root:'apps/portal'}]}),/reason/)
 assert.throws(()=>platformProfiles({targets:[{...web,publicPaths:['apps/other/api.ts']}]}),/publicPaths/)
 assert.equal(platformProfiles({targets:[{...android,technology:'Custom',platform:'embedded'}]})[0].root,'firmware/src')
})
test('legacy scope unchanged and identical routes only conflict on the same target',t=>{
 const route=(id,platformId)=>({id,platformId,route:'/books/:key'})
 const a=route('SCR-001',web.id),b=route('SCR-002',ios.id)
 const legacy=analyze(t,undefined,[],[a,b])
 assert.ok(!('platforms' in legacy))
 assert.equal(legacy.issues.length,1)
 const current=analyze(t,[web,ios],[],[a,b,route('SCR-003',ios.id)])
 assert.deepEqual(current.issues.map(x=>x.targetId),['SCR-003'])
})
test('one Flutter root may serve multiple platforms with one distinct static Dart inspection',t=>{
 const data=analyze(t,[android,ios,web],[
  [android.id,'lib/main.dart','void main() {}'],[ios.id,'lib/main.dart','void main() {}'],
  [web.id,'src/app/catalog.ts',"import 'react'"],[web.id,'src/app/later.ts']
 ])
 assert.equal(data.importsChecked,2)
 assert.deepEqual(data.skipped,[])
 assert.equal(data.languages.find(x=>x.language==='Dart').checked,1)
 const [a,b,c]=data.platforms
 for(const row of [a,b]){
  assert.equal(row.checked,1)
  assert.deepEqual(row.checkedPaths,['lib/main.dart'])
  assert.equal(row.skipped,0)
  assert.deepEqual(row.gaps,[])
 }
 assert.equal(c.nonRelative,1)
 assert.equal(c.checked,1)
 assert.equal(c.missing,1)
 assert.deepEqual(data.issues.map(x=>x.kind),['missing'])
})
test('shared and sibling JS code can only reach explicitly public target files',t=>{
 const host={...web,publicPaths:['src/app/bridge/index.ts']}
 const sibling={...ios,technology:'React Native',root:'packages/client',reason:'Workspace'}
 const data=analyze(t,[host,sibling],[
  [web.id,'src/app/bridge/index.ts','export const title=1'],
  [web.id,'src/app/bridge/private.ts','export const x=1'],
  [null,'src/shared/catalog.ts',"import '../app/bridge'; import '../app/bridge/private'"],
  [ios.id,'packages/client/catalog.ts',"import '../../src/app/bridge/index'; import '../../src/app/bridge/private'"]
 ])
 assert.equal(data.importsChecked,4)
 assert.equal(data.issues.length,2)
 assert.ok(data.issues.every(x=>x.kind==='platform-boundary'&&x.message.includes('private')))
})
test('two native targets sharing one source directory keep private files separate',t=>{
 const targets=[android,ios].map(x=>({...x,technology:'React Native'}))
 const data=analyze(t,targets,[
  [android.id,'src/pay.android.ts',"import './pay.ios'"],
  [ios.id,'src/pay.ios.ts','export const pay=1']
 ])
 assert.equal(data.issues.length,1)
 assert.equal(data.issues[0].kind,'platform-boundary')
})
