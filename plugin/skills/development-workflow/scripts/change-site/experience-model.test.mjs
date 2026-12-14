import {test} from 'node:test'
import assert from 'node:assert/strict'
import {destination,journeys,filteredScreens,screenScope,coverageChecks,captureLabel,screenMetrics} from './experience-model.mjs'
import {featureRouteScope} from './route-scope.mjs'
const light={device:'Mobile',state:'Default',orientation:'portrait',theme:'light',id:'light'}
const dark={...light,theme:'dark',id:'dark'}
const a={id:'a',name:'Katalog',requirement:'AC',platformId:'web',views:[light,dark],actions:[{id:'t',label:'Pinjam',to:'b'}]}
const b={id:'b',name:'Bukti',views:[light,dark],platformId:'web'}
const c={id:'c',name:'Pindai',views:[light],platformId:'android'}
const m={screens:[a,b,c],flows:[{id:'F',startId:'a',actionIds:['t']}],criteria:[{id:'AC'}]}
test('Pinjam carries the theme by attributes to a different view ID; explicit override wins',()=>{
 const source={...dark,id:'dark-source'}
 assert.equal(destination(b,'Mobile','Default',null,source,a).viewId,'dark')
 assert.equal(destination(b,'Mobile','Default','light',source,a).viewId,'light')
 const fallback=destination(c,'Mobile','Default',null,source,a)
 assert.match(fallback.notice,/Target changed.*dark → light/)
 assert.equal(destination(c,'Mobile','Missing',null,source,a).viewId,undefined)
})
test('named journeys, transitions and review candidates are distinct for legacy data and branches',()=>{
 assert.deepEqual(journeys(m).unmapped,[c])
 assert.equal(journeys(m).flows[0].incomplete,false)
 const old=journeys({screens:[a,b]})
 assert.equal(old.transitions.length,1)
 assert.equal(old.flows.length,0)
 assert.equal(journeys({...m,screens:[a,c]}).flows[0].incomplete,true)
})
test('screen selection follows the search, platform and coverage intersection',()=>{
 assert.deepEqual(filteredScreens(m,{q:'Pindai',gap:'unmapped'}),[c])
 assert.deepEqual(filteredScreens(m,{q:'Pindai',target:'web'}),[])
 assert.deepEqual(filteredScreens(m,{q:'AC'}),[a])
 assert.equal(coverageChecks.verified({views:[{actual:'x'}]}),false)
 assert.equal(coverageChecks.prototype({prototypeState:'missing'}),false)
})
test('coverage links and remaining work are exact complements, including old records and combined filters',()=>{
 const ready={...a,designPhase:'Verified',views:[{...dark,actual:'shot.png',design:'ref.png'}],codePrototype:{id:'v1'}}
 const legacy={id:'legacy',name:'Earlier page'}
 const data={...m,screens:[ready,b,c,legacy]}
 for(const {key,gap} of screenMetrics){
  assert.deepEqual(filteredScreens(data,{gap:key}),[ready])
  assert.deepEqual(filteredScreens(data,{gap}),[b,c,legacy])
  assert.deepEqual(filteredScreens(data,{gap,target:'web'}),[b])
 }
 assert.deepEqual(filteredScreens(m,{gap:'unverified'}),m.screens)
 assert.deepEqual(filteredScreens(data,{gap:'no-capture',q:'Katalog'}),[])
 assert.deepEqual(filteredScreens(data,{gap:'unrecognized-filter'}),data.screens)
})
test('an unrecorded view, an empty capture slot and an unavailable file have distinct labels',()=>{
 assert.equal(captureLabel({status:'Done'}),'Unknown')
 assert.equal(captureLabel({views:[]}),'Unknown')
 assert.equal(captureLabel(b),'No capture')
 assert.equal(captureLabel({views:[{captured:'2026-12-13'}]}),'Capture unavailable')
 assert.equal(captureLabel({views:[dark,{...light,actual:'shot.png'}]}),'Captured')
})
test('screen scope includes only cases mapped to a screen, action, binding or criterion',()=>{
 const source={...m,bindings:[{id:'bind',screenId:'a'}],cases:[{id:'first',criterionIds:['AC']},{id:'second',targetId:'t'},{id:'third',targetId:'bind'},{id:'other',targetId:'b'}],content:{findings:[{id:'external',targetId:'b'},{id:'regr',regressionCaseId:'first'}]}}
 const f=featureRouteScope(source,new URLSearchParams('scope=screen&screen=a'))
 assert.deepEqual(f.scope.cases,['first','second','third'])
 assert.deepEqual(f.scope.findings,['regr'])
 assert.deepEqual(screenScope(source,'c').scope.cases,[])
 assert.equal(screenScope(source,'x').missing,true)
 assert.equal(featureRouteScope(source,new URLSearchParams('screen=a')),null)
})

import {screenInventory,inventoryURL,screenConnections,variantsByContext,previewOf,pageSize} from './screen-list.mjs'

test('Screens writes the new row and its own variant to the return URL even after a previous explicit selection',()=>{
 const old='http://localhost/studio.html?view=ScreenMap&screen=a&variant=old&xp_q=book&xp_layout=grid&device=Tablet'
 const selected={...b,views:[{...dark,id:'b-dark'}]}
 const u=inventoryURL(old,selected,{id:'b',viewId:'b-dark'})
 assert.equal(u.searchParams.get('screen'),'b')
 assert.equal(u.searchParams.get('variant'),'b-dark')
 assert.equal(u.searchParams.get('device'),'Mobile')
 assert.equal(u.searchParams.get('xp_layout'),'grid')
 assert.equal(u.searchParams.get('xp_q'),'book')
 const empty=inventoryURL(u,undefined,{id:'b'})
 for(const key of ['screen','variant','state','device'])assert.ok(!empty.searchParams.has(key))
 assert.equal(inventoryURL(u,{id:'c',views:[]},{id:'b'}).searchParams.has('variant'),false)
})
test('Coverage counts use the scope before the gap, and groups do not duplicate screens',()=>{
 const one={...a,featureIds:['f','g'],roles:['dev','user'],views:[{...light,actual:'x'},dark]}
 const two={...b,featureIds:['g','f'],roles:['user','dev']}
 const result=screenInventory({...m,screens:[one,two,c]},{target:'web',group:'feature',gap:'no-capture'})
 assert.equal(result.total,2)
 assert.deepEqual(result.entries.map(x=>x.screen),[two])
 assert.equal(result.gaps.find(x=>x.gap==='no-capture').count,1)
 for(const group of ['role','feature','target']){
  const all=screenInventory({...m,screens:[one,two,c]},{group})
  assert.equal(all.entries.length,3)
  assert.equal(all.entries.find(x=>x.screen===one).group.items.length,2)
 }
 assert.equal(previewOf(one).label,'Capture')
 assert.equal(previewOf(one,dark),null)
 assert.equal(variantsByContext(one)[0][1].length,2)
})
test('Links preserve directed actions and retain unknown targets on old projects',()=>{
 assert.equal(screenConnections(m,b).incoming[0].other,a)
 assert.equal(screenConnections(m,a).outgoing[0].other,b)
 assert.equal(screenConnections({screens:[a]},a).outgoing[0].action.label,'Pinjam')
 assert.equal(screenConnections({screens:[a]},a).outgoing[0].other,undefined)
})
test('Large inventories sort IDs naturally, preserve source order and never inflate totals',()=>{
 const screens=Array.from({length:pageSize*10+1},(_,i)=>({id:'s'+(pageSize*10-i),name:'Demo',criterionIds:['AC-7']}))
 const result=screenInventory({screens},{sort:'id',q:'ac-7'})
 assert.equal(result.entries[0].screen.id,'s0')
 assert.equal(screens[0].id,'s'+pageSize*10)
 assert.equal(result.entries.length,screens.length)
})

import {canvasSelection} from './experience-model.mjs'
test('stale canvas constraints are disclosed and a specific variant owns its context',()=>{
 const link=canvasSelection(m,{id:'a',device:'Desktop',viewId:'dark'},new URLSearchParams('role=gone&flow=absent'),[])
 assert.equal(link.current.device,'Mobile')
 assert.equal(link.current.viewId,'dark')
 assert.match(link.message,/Role unavailable.*Flow unavailable.*Desktop/)
 assert.equal(link.role,'')
 assert.equal(link.flow,'')
 assert.match(canvasSelection(m,{id:'a',viewId:'bad'},new URLSearchParams(),[]).message,/variant unavailable/)
 assert.match(canvasSelection(m,{id:'gone'},new URLSearchParams(),[]).message,/Screen not found/)
})
test('an explicit screen survives incompatible role and flow filters',()=>{
 const model={...m,screens:[a,b,{...c,roles:['Student']}]}
 const link=canvasSelection(model,{id:'c'},new URLSearchParams('role=Teacher&flow=F'),['Teacher','Student'])
 assert.equal(link.role,'')
 assert.equal(link.flow,'')
 assert.equal(link.current.id,'c')
 assert.match(link.message,/adjusted/)
})
