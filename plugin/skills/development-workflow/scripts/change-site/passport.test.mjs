import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {init,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
test('07–12 dependencies, lifecycle, ownership, missing and duplicate assets',t=>{
 const dir=mkdtempSync(join(tmpdir(),'passport-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'.room')
 init(root,'Passport',['web'])
 mkdirSync(join(root,'assets'))
 for(const name of ['book.woff2','copy.woff2','sound.mp3','intro.mp4','icon.svg'])writeFileSync(join(root,'assets',name),name.endsWith('.woff2')?'same':name)
 const p=project(root),m=p.render()
 m.features=[{id:'F1',name:'A',dependsOn:['F2']},{id:'F2',name:'B'}]
 m.screens=[{id:'SCR',name:'Book',featureIds:['F1'],componentIds:['CMP'],views:[{id:'V1',device:'Mobile',state:'Default',design:'assets/missing.png'}]}]
 m.components=[{id:'CMP',name:'Heading'}]
 m.resources={entries:[{path:'assets/book.woff2',license:'OFL',usedBy:['CMP']}]}
 m.events=[{id:'CHG-1',name:'Book',affectedIds:['F1'],at:'2026-12-13T00:00:00Z'}]
 const inv=inventory(p,m)
 const {assets,passports}=derive(m,inv).content
 assert.deepEqual(passports.F2.consumers,['F1'])
 assert.deepEqual(passports.F1.events,['CHG-1'])
 assert.equal(assets.find(x=>x.kind==='image').missing,true)
 assert.equal(assets.length,6)
 const font=assets.find(x=>x.license)
 assert.equal(font.duplicates.length,1)
 assert.deepEqual(font.featureIds,['F1'])
 assert.ok(passports.F1.assetIds.includes(font.id))
 assert.ok(assets.find(x=>x.kind==='audio').candidate)
 assert.ok(assets.some(x=>x.kind==='video')&&assets.some(x=>x.kind==='icon'))
 assert.throws(()=>inventory(p,{...m,features:[{id:'F1',name:'A',dependsOn:['F3']}]}),/dependensi fitur/)
})

import {recordedPhase} from './goal-outcome-fixture.mjs'
import {loadProject} from './project-workflow.mjs'
import {changeProjection} from './workflow-change.mjs'
import {owners} from './project.mjs'
import {readFileSync,readdirSync} from 'node:fs'
test('35-11 product owns the criterion once across changes, passport and validation',t=>{
 const f=recordedPhase(t,{complete:true})
 const fields=Object.values(owners).flat()
 assert.equal(fields.length,new Set(fields).size)
 const source=join(f.room,'product.md')
 const snapshot=()=>readdirSync(f.room,{recursive:true}).filter(k=>k.endsWith('.md')&&k!=='product.md')
  .map(k=>[k,readFileSync(join(f.room,k),'utf8')])
 const before=snapshot()
 const first=loadProject(f.room)
 const text='Find by exact account code'
 writeFileSync(source,readFileSync(source,'utf8').replace('Returns matching records',text))
 const {m,inv}=loadProject(f.room)
 assert.notEqual(first.inv.revision,inv.revision)
 assert.equal(inv.nodes.get('AC-001').item.text,text)
 const change=changeProjection(m,inv).groups.find(x=>x.id===f.id)
 for(const ids of [m.content.features[0].criteria,change.scope.criteria,m.content.passports[f.feature].scope.criteria,
  m.tasks[0].criterionIds,m.cases[0].criterionIds])assert.deepEqual(ids,['AC-001'])
 assert.ok(m.content.testing.caseInfo['CASE-001'].featureIds.includes(f.feature))
 assert.deepEqual(snapshot(),before)
})

import {attachGroupLinks} from './passport.mjs'
import {scanProject} from './scan-project.mjs'
import {codeIndex} from './code-index.mjs'
import {attachCode} from './code-view.mjs'
test('passport references both platform implementations, shared module consumers and real declaration IDs',t=>{
 const dir=mkdtempSync(join(tmpdir(),'group-passport-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const implementations=['web','android'].map(platformId=>({featureId:'F',platformId,source:platformId+'.ts'}))
 for(const x of implementations)writeFileSync(join(dir,x.source),"import {shared} from './shared';export function consume(){return shared()}")
 writeFileSync(join(dir,'shared.ts'),'export function shared(){return 1}')
 const model={implementations,content:{passports:{F:{scope:{code:['web.ts:12','./android.ts#main','shared.ts']}},G:{scope:{code:['unknown.ts']}}}}}
 const scan=scanProject(dir),index=codeIndex(scan)
 attachGroupLinks(model,attachCode(scan.flow,index))
 const {F,G}=model.content.passports
 assert.equal(G.modules,undefined)
 assert.deepEqual(F.modules.flatMap(m=>m.targets),['web','android'])
 assert.equal(F.modules[2].refs.filter(r=>r.side==='Used by'&&r.kind==='call').length,2)
 for(const item of F.modules){
  assert.ok(index.nodes.some(n=>n.id===item.id&&n.groupId===item.group))
  assert.ok(item.refs.every(r=>index.nodes.some(n=>n.id===r.peer)))
 }
})
