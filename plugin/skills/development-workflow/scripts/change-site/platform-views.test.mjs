import test from 'node:test'
import assert from 'node:assert/strict'
import {captureViews,validatePlatformViews,variantKey} from './platform-views.mjs'
import {variants,variantLabel,photo} from './canvas-model.mjs'
import {checkVisual} from './standard-visual.mjs'
import {schema} from './validate.mjs'

const rules=schema['x-genora']
const viewports=rules.viewports
function example(){
 const targets=[{id:'TGT-W',platform:'web'},{id:'TGT-A',platform:'android'}]
 const view={id:'VIEW-001',device:'Mobile',state:'Default',orientation:'portrait',theme:'light'}
 const web={id:'SCR-W',platformId:'TGT-W',navigationKind:'route',route:'/loans',
  views:[view,{...view,id:'VIEW-002',theme:'dark'},{...view,id:'VIEW-003',orientation:'landscape'}]}
 const app={id:'SCR-A',platformId:'TGT-A',navigationKind:'screen',views:[{...view,id:'VIEW-004'}]}
 return {schemaVersion:1,targets,screens:[web,app]}
}
test('one web route supports three phone variants without merging selectors, captures or directories',()=>{
 const m=example(),a=m.screens[0]
 validatePlatformViews(m)
 const choices=variants(a,'Mobile','Default')
 assert.equal(new Set(choices.map(variantKey)).size,3)
 assert.equal(variantLabel(photo(a,'Mobile','Default','VIEW-002')),'portrait · dark')
 assert.equal(photo(a,'Mobile','Default',choices[2]).orientation,'landscape')
 const shots=captureViews(m,a,viewports)
 assert.equal(new Set(shots.map(x=>x.parts.join('/'))).size,3)
 assert.deepEqual(shots[2].viewport,{width:viewports.Mobile[1],height:viewports.Mobile[0]})
 assert.equal(shots[1].colorScheme,'dark')
 assert.equal(shots[1].parts.join('/'),'assets/captures/TGT-W/SCR-W/mobile/VIEW-002')
 const warnings=[]
 for(const {view,viewport} of shots)Object.assign(view,viewport)
 checkVisual(m,warnings,rules)
 assert.deepEqual(warnings,[])
})
test('selected native screen and web deep link cannot be used as a browser capture target',()=>{
 const m=example()
 for(const a of [m.screens[1],{...m.screens[0],navigationKind:'deep-link'}]){
  const before=structuredClone(a)
  assert.throws(()=>captureViews(m,a,viewports),/rute web/)
  assert.deepEqual(a,before)
 }
})
test('targeted views reject mixed asset paths, IDs and cross-platform screenshot evidence',()=>{
 const m=example(),v=m.screens[0].views[0],native=m.screens[1].views[0]
 v.actual='assets/captures/web.png'
 native.design='assets\\captures\\Web.png'
 assert.throws(()=>validatePlatformViews(m),/bertumpuk/)
 native.design='assets/designs/native.png'
 native.designAssetId=v.actualAssetId='AST-33'
 assert.throws(()=>validatePlatformViews(m),/bertumpuk/)
 delete v.actualAssetId
 m.evidence=[{id:'EVD-01',platformId:'TGT-A',device:'Mobile',ref:v.actual}]
 assert.throws(()=>validatePlatformViews(m),/platform berbeda/)
 m.evidence[0].platformId='TGT-W'
 validatePlatformViews(m)
})
test('same-device duplicates, inverted dimensions and invalid hierarchy are detected independently',()=>{
 const m=example(),a=m.screens[0],v=a.views[0]
 a.views.push({...v,id:'VIEW-DUP'})
 assert.throws(()=>validatePlatformViews(m),/variasi ganda/)
 a.views.pop()
 Object.assign(v,{width:600,height:400})
 assert.throws(()=>validatePlatformViews(m),/orientasi/)
 v.width=300
 a.parent='SCR-A'
 assert.throws(()=>validatePlatformViews(m),/induk layar/)
 delete a.parent
 delete a.platformId
 assert.throws(()=>validatePlatformViews(m),/platformId/)
})
test('legacy capture keeps its original directories, default selection and user-defined theme',()=>{
 const {screens:[a]}=example(),m={screens:[a],schemaVersion:1}
 delete a.platformId
 a.views.splice(1)
 a.views[0].theme='custom'
 validatePlatformViews(m)
 const shots=captureViews(m,a,viewports)
 assert.equal(shots.length,Object.keys(viewports).length)
 assert.equal(shots.find(x=>x.view.device==='Mobile').parts.join('/'),'assets/captures/SCR-W/mobile')
 assert.equal(photo(a,'Mobile','Default').theme,'custom')
})
