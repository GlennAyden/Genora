import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectDesign} from './development-data.mjs'

const demo=options=>developmentData(developmentDemo(),{mode:'demo',page:'design',change:'CHG-001',...options}).design
const design=(m,options)=>developmentData(m,{page:'design',change:'job',...options}).design
const group=m=>m.content.changePages.items[0]
function model(views=[]){
 return {id:'local',content:{revision:'now',changePages:{items:[{id:'job',title:'Player',stage:'Design',screenIds:['A']}] }},
  targets:[{id:'web',name:'Web',platform:'web'},{id:'native',name:'Application',platform:'android'}],
  screens:[{id:'A',name:'Player',route:'/player',navigationKind:'route',expectedStates:['Denied'],views}]}
}

test('D07-T01 two screens and seven archive pairs use their own references irrespective of reviewer viewport',()=>{
 const d=demo({viewMode:'list'})
 assert.deepEqual(d.counts,{screens:2,variants:7,missing:0})
 assert.equal(d.variants.filter(v=>v.screenId==='SCR-LP').length,6)
 assert.equal(d.variants.filter(v=>v.screenId==='SCR-CL').length,1)
 assert.deepEqual(d.references.filter(r=>r.kind==='archive').map(r=>r.sourceId),
  ['53:7436','53:7444','53:7448','53:7447','53:7445','53:7446','53:7418'])
 const library=selectDesign(d,{screenId:'SCR-CL'})
 assert.equal(library.selection.screen.route,'/courses')
 assert.equal(library.selection.reference.sourceId,'53:7418')
 assert.equal(library.selection.references.length,1)
 assert.equal(library.inspector.documents[0].id,'53:7777')
 assert.equal(library.active.progress.done,6)
 assert.equal(library.active.attemptId,'02')
})

test('D07-T02 a provisional desktop capture and Archive A do not approve a design',()=>{
 const d=demo()
 assert.equal(d.selection.viewId,'LP-D-DEFAULT')
 assert.equal(d.selection.variant.status,'Awaiting selection')
 assert.equal(d.selection.reference.kind,'archive')
 assert.equal(d.selection.reference.approval,null)
 assert.equal(d.selection.references[1].validity,'provisional')
 assert.equal(d.selection.references[1].sourceId,'163:58020')
 assert.equal(d.references.filter(r=>r.kind==='capture').length,1)
 assert.deepEqual(d.inspector.componentIds,['53:7348','53:7351','53:7353'])
 assert.equal(d.actions.decision.page,'design-decision')
 assert.equal(d.actions.decision.params.viewId,'LP-D-DEFAULT')
})

test('D07-T03 Mobile Error preserves the exact variant through preview, catalog, source and decision',()=>{
 const page=demo({designSelection:{screenId:'SCR-LP',device:'Mobile',state:'Error'}})
 assert.equal(page.selection.reference.sourceId,'53:7447')
 assert.equal(page.selection.references.length,1)
 assert.equal(page.actions.preview.params.tab,'Preview')
 for(const link of [page.actions.design,page.actions.preview,page.actions.catalog,page.actions.source]){
  assert.equal(link.params.item,'SCR-LP')
  assert.equal(link.params.variant,'LP-M-ERROR')
  assert.equal(link.params.device,'Mobile')
  assert.equal(link.params.state,'Error')
 }
 assert.equal(page.actions.decision.params.platformId,'mobile')
 assert.equal(page.actions.decision.params.viewId,'LP-M-ERROR')
 const none=selectDesign(page,{screenId:'SCR-CL',state:'Error',device:'Mobile'})
 assert.equal(none.selection.variant,null)
 assert.equal(none.actions.preview,null)
 assert.equal(none.actions.decision,null)
})

test('D07-T04 missing assets, remote paths and stale comparisons cannot become verified previews',()=>{
 const m=model([{id:'archive',device:'Desktop',state:'Default',before:'assets/archive.png'},
  {id:'missing',device:'Mobile',state:'Error',design:'assets/error.png',designAssetId:'absent'},
  {id:'remote',state:'Loading',device:'Mobile',design:'https://private.invalid/a.png',actual:'data:image/png;base64,hidden'},
  {id:'stale',state:'Default',device:'Mobile',design:'assets/day.png',actual:'assets/capture.png',
   comparison:{state:'stale',verified:true},captureMeta:{revision:'old'}}])
 m.content.assets=[{id:'absent',missing:true,media:'assets/error.png'}]
 const d=design(m,{offline:true})
 assert.equal(d.counts.missing,2)
 assert.equal(d.selection.reference.preview,'assets/archive.png')
 assert.equal(selectDesign(d,{viewId:'missing'}).actions.preview,null)
 assert.equal(selectDesign(d,{viewId:'remote'}).selection.reference.preview,null)
 assert.doesNotMatch(JSON.stringify(d),/private.invalid|base64|assets\/error.png/)
 assert.equal(selectDesign(d,{viewId:'stale'}).selection.references.find(r=>r.kind==='capture').validity,'stale')
 assert.ok(d.inspector.states.includes('Denied'))
 assert.ok(!d.inspector.imagedStates.includes('Denied'))
})

test('D07-T05 excluding and restoring a supporting screen is reversible and never changes the underlying selection or asset',()=>{
 const p=demo({designSelection:{viewId:'LP-M-ERROR'}}),before=structuredClone(p)
 const reduced=selectDesign(p,{excludeLibrary:true})
 assert.equal(reduced.counts.screens,1)
 assert.equal(reduced.counts.variants,6)
 assert.deepEqual(reduced.scopeChange.removed,[{kind:'screen',id:'SCR-CL'}])
 assert.equal(reduced.selection.viewId,'LP-M-ERROR')
 const restored=selectDesign(reduced,{excludeLibrary:false})
 assert.equal(restored.counts.variants,7)
 assert.equal(restored.selection.viewId,'LP-M-ERROR')
 assert.equal(restored.scopeChange,null)
 assert.deepEqual(p,before)
 const library=selectDesign(p,{viewId:'CL-D-DEFAULT'})
 assert.equal(selectDesign(library,{excludeLibrary:true}).selection.variant,null)
 assert.equal(selectDesign(p,{baseRevision:'old'}).selection.reference,null)
 for(const flags of [{offline:true},{readOnly:true},{canEdit:false}])
  assert.equal(selectDesign(demo(flags),{excludeLibrary:true}).counts.variants,7)
})

test('D07-T06 API-only exclusion, pending UI data and an empty catalog have distinct states',()=>{
 const api=demo({change:'CHG-011'})
 assert.equal(api.applicability.applies,false)
 assert.equal(api.actions.planning.page,'planning')
 assert.equal(api.variants.length,0)
 const m=model()
 delete group(m).screenIds
 m.screens=[]
 assert.equal(design(m).applicability.applies,null)
 m.content.hasUI=false
 assert.equal(design(m).applicability.applies,false)
 delete m.content.hasUI
 delete m.screens
 m.studioDetails={screens:'later'}
 assert.equal(design(m).state,'pending')
 assert.equal(design(m).counts.variants,null)
 assert.equal(design(m).actions.planning,null)
 delete m.studioDetails
 m.screens=[{id:'other'}]
 group(m).designScope={applies:false,reason:'API contract only.'}
 assert.equal(design(m).applicability.reason,'API contract only.')
 assert.equal(design(m).actions.planning.params.change,'job')
})

test('D07 device width alone never resolves platform, theme or screen identity',()=>{
 const shape={device:'Phone',state:'Error',orientation:'portrait',width:390,height:844}
 const m=model([{...shape,id:'web',platformId:'web',theme:'light',design:'assets/web.png'},
  {...shape,id:'native',platformId:'native',theme:'light',design:'assets/native.png'},
  {...shape,id:'dark',platformId:'native',theme:'dark',design:'assets/dark.png'}])
 const original=structuredClone(m)
 const d=design(m)
 assert.equal(selectDesign(d,{...shape}).selection.variant,null)
 assert.equal(selectDesign(d,{platformId:'native',theme:'dark'}).selection.reference.preview,'assets/dark.png')
 assert.equal(selectDesign(d,{viewId:'native',platformId:'web'}).selection.reference,null)
 assert.equal(selectDesign(d,{viewId:'web'}).actions.preview.params.platform,'web')
 assert.equal(d.canCorrect,false)
 assert.deepEqual(m,original)
})

test('D07 duplicate screens or view IDs cannot activate a preview on either target',()=>{
 const m=model([{id:'same',device:'Phone',state:'Idle',platformId:'web',design:'assets/web.png'},
  {id:'same',device:'Phone',state:'Idle',platformId:'native',design:'assets/native.png'}])
 const d=design(m)
 assert.ok(d.variants.every(v=>v.ambiguous))
 assert.equal(selectDesign(d,{viewId:'same',platformId:'web'}).actions.preview,null)
 assert.doesNotMatch(JSON.stringify(d),/assets\/(web|native).png/)
 m.screens.push({...m.screens[0]})
 const conflict=design(m)
 assert.equal(conflict.counts.screens,null)
 assert.equal(conflict.actions.decision,null)
 assert.equal(conflict.references.length,0)
})

test('D07 distinguishes an approved choice, a code prototype and implementation evidence from other options',()=>{
 const shape={device:'Desktop',state:'Default',platformId:'web'}
 const m=model([{...shape,id:'home',design:'assets/a.png',actual:'assets/current.png',prototypeImage:'assets/prototype.png',
  comparison:{state:'provisional',verified:true}}])
 Object.assign(m.screens[0],{explorationId:'exp',options:[
  {id:'A',views:[{...shape,design:'assets/a.png'}]},{id:'B',views:[{...shape,design:'assets/b.png'}]}],
  approval:{optionId:'A',explorationId:'exp',at:'2026-12-20T09:00:00Z'},
  codePrototype:{revision:'v1',runtime:'web',approval:{revision:'v1',at:'2026-12-20T10:00:00Z'}},prototypeState:'approved'})
 const d=design(m)
 assert.deepEqual(d.selection.reference.approval,{kind:'option',id:'A'})
 assert.equal(d.references.find(r=>r.optionId==='B').approval,null)
 assert.deepEqual(d.references.find(r=>r.kind==='prototype').approval,{kind:'prototype',id:'v1'})
 assert.notEqual(d.references.find(r=>r.kind==='capture').validity,'verified')
 const denied=design(m,{canReadEvidence:false})
 assert.equal(denied.references.find(r=>r.kind==='capture').preview,null)
})

test('D07 private and restricted media stay outside the projected inventory, including offline',()=>{
 const m=model([{id:'v',device:'Tablet',state:'One',designAssetId:'private',design:'assets/local.png'},
  {id:'z',device:'Phone',state:'Two',private:true,design:'assets/out.png',note:'Sensitive message'}])
 m.content.assets=[{id:'private',private:true,media:'assets/local.png',path:'C:/Users/person/picture.png'}]
 const page=design(m,{offline:true})
 assert.equal(page.counts.missing,2)
 assert.doesNotMatch(JSON.stringify(page),/assets\/local|assets\/out|Sensitive message|Users\/person/)
 assert.equal(page.actions.preview,null)
})

test('D07 native navigation, document and component links remain scoped to explicit project records',()=>{
 const m=model([{id:'view',state:'Default',platformId:'native',device:'Phone',design:'assets/screen.png'}])
 const s=m.screens[0]
 Object.assign(s,{route:null,navigationKind:'action',componentIds:['card','unknown'],docId:'spec',layerIds:['layer']})
 m.docs=[{id:'spec',title:'Source'}]
 m.components=[{id:'card',name:'Card'}]
 m.flows=[{id:'entry',startId:'A'}]
 m.screens.push({id:'unrelated',views:[{id:'do-not-use',design:'assets/other.png'}]})
 const d=design(m)
 assert.equal(d.selection.screen.navigationKind,'action')
 assert.equal(d.selection.screen.route,null)
 assert.deepEqual(d.inspector.componentIds,['card'])
 assert.deepEqual(d.inspector.layerIds,['layer'])
 assert.equal(d.actions.source.page,'Knowledge')
 assert.equal(d.actions.source.params.item,'spec')
 assert.equal(d.selection.screen.flows[0].id,'entry')
 assert.doesNotMatch(JSON.stringify(d),/do-not-use|other.png/)
})
