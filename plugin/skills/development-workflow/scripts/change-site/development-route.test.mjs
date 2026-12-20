import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceTaskURL,designFromWorkspace} from './development-route.mjs'
test('Workspace task references keep the exact ID without carrying a demo or change',()=>{
 assert.equal(workspaceTaskURL(null),null)
 assert.equal(workspaceTaskURL(' '),null)
 const key='task & item/01?demo=1'
 assert.deepEqual(readDevelopment(workspaceTaskURL(key)),{page:'task-detail',task:key,demo:false,invalid:false})
})
test('Workspace specification carries only a verified change, screen and variant to D07',()=>{
 const s={id:'a/b',changeId:'one',name:'Private heading'},v={id:'a + b',note:'Do not send'}
 const url=designFromWorkspace(s,v)
 assert.deepEqual(readDevelopment(url),{page:'design',change:'one',invalid:false,demo:false,designSelection:{screenId:'a/b',viewId:'a + b'}})
 for(const extra of ['&demo=1','&variant=A','&screen=other','&change=unrelated'])assert.ok(readDevelopment(url+extra).invalid)
 for(const bad of ['?development=design&screen=x','?development=design&change=x&variant=Y','?development=planning&change=x&screen=y'])assert.ok(readDevelopment(bad).invalid)
 for(const fallback of [designFromWorkspace({...s,changeId:null},v),designFromWorkspace({...s,ambiguous:true},v),
  designFromWorkspace(s,v,true),designFromWorkspace(s,{id:null})])assert.equal(fallback,'?development=all-developments')
})
import {readDevelopment,developmentURL,intentURL,titles,draftSelection,transferRoadmap,taskLayer,stageLayer,stageSelection,criterionFocus} from './development-route.mjs'
test('Risk panels reuse only the original map state in the same project scope',()=>{
 const route={page:'impact-analysis',change:'work',demo:false,stage:'impact-analysis'}
 const source={route,entry:'map'}
 const target={page:'impact-risk',change:'work',demo:false}
 const filters={focus:{kind:'test',id:'TC-2'},filter:'mobile',viewMode:'list'}
 const state=new Map([['map|impact',{...filters,focus:{...filters.focus,note:'private'},simulate:true}]])
 assert.deepEqual(stageSelection(source,target,state),{impactFilters:filters})
 assert.deepEqual(stageLayer(target,'overlay',source),{direct:false,origin:source})
 for(const patch of [{page:'requirements'},{invalid:true},{change:'elsewhere'},{demo:true}]){
  const wrong={...source,route:{...route,...patch}}
  assert.equal(stageSelection(wrong,target,state),null)
  assert.equal(stageLayer(target,'overlay',wrong).direct,true)
 }
 assert.deepEqual(stageLayer(target,'fresh').origin.route,{page:'impact-analysis',change:'work',demo:false})
 assert.equal(stageLayer({...target,invalid:true},'bad'),null)
 assert.equal(developmentURL(target.page,{...filters,change:target.change}),'?development=impact-risk&change=work')
})
test('An acceptance criterion can only move within its work and never carries a prompt or proof',()=>{
 const from={page:'requirements',change:'A',demo:true}
 const to={...from,page:'final-validation'}
 const raw={criterion:'AC-2',target:'mobile',answer:'private',change:'A',proof:'private'}
 assert.deepEqual(criterionFocus(from,to,raw),{criterion:'AC-2',target:'mobile'})
 for(const opts of [{change:'B'},{demo:false},{page:'overview'},{invalid:true}]){
  assert.equal(criterionFocus(from,{...to,...opts},raw),null)
 }
 assert.equal(developmentURL(to.page,raw),'?development=final-validation&change=A')
})
test('Task navigation preserves the originating view and skips nested quick views on close',()=>{
 const route={page:'board-list',mode:'list',demo:true,change:'CH-1'}
 const root=taskLayer(null,route,'r1','evidence')
 const sibling={page:'task-detail',task:'t2',change:'CH-1',demo:true}
 const child=taskLayer(root,sibling,'r2')
 assert.equal(root.taskTab,'evidence')
 assert.deepEqual(child.origin,{route,entry:'r1'})
 assert.equal(child.depth,2)
 assert.equal(child.taskTab,'steps')
 assert.equal(child.direct,false)
 assert.equal(child.hasParentTask,true)
 const direct=taskLayer(null,sibling,'initial')
 assert.equal(direct.origin.route.page,'roadmap')
 assert.equal(direct.direct,true)
})
test('Task views preserve filters in one scope without rewriting the preceding history entry',()=>{
 const store=new Map([['a|roadmap:filters',{query:'test'}],['a|other',false]])
 const from={page:'roadmap',change:'one',demo:true},to={...from,page:'board-list'}
 transferRoadmap(store,from,to,'a','b')
 store.get('b|roadmap:filters').query='changed'
 assert.equal(store.get('a|roadmap:filters').query,'test')
 assert.ok(!store.has('b|other'))
 store.set('a|roadmap:expanded',['m1'])
 transferRoadmap(store,from,{...to,change:'other'},'a','d')
 assert.equal(store.get('d|roadmap:filters').query,'test')
 assert.ok(!store.has('d|roadmap:expanded'))
 transferRoadmap(store,from,to,'a','e',true)
 assert.ok(!store.has('e|roadmap:filters'))
 for(const override of [{demo:false},{page:'overview'},{invalid:true}]){
  transferRoadmap(store,from,{...to,...override},'a','c')
  assert.ok(!store.has('c|roadmap:filters'))
 }
})

test('Development retains identity and scoped URLs through all planned entry points',()=>{
 for(const page of Object.keys(titles)){
  const params={change:'A+B & →',task:'X#1',attempt:'02'}
  const result=readDevelopment(developmentURL(page,params,true))
  assert.equal(result.page,page)
  assert.equal(result.demo,true)
  for(const [k,v] of Object.entries(params))assert.equal(result[k],v)
 }
 assert.equal(developmentURL('roadmap'),'?'+'development=roadmap')
 assert.equal(developmentURL('board-list',{mode:'list'}),'?development=board-list&mode=list')
 assert.equal(developmentURL('overview',{request:'private'}),'?development=overview')
})
test('Development rejects conflicting navigation and unsupported destinations',()=>{
 for(const s of ['development=overview&view=Tasks','development=unknown','development=overview&change=a&change=b','development=overview&attempt=1','development=board-list&mode=bad','development=toString'])
  assert.equal(readDevelopment(s).invalid,true)
 assert.equal(intentURL({area:'workspace',page:'quality',params:{item:'T/1',request:'text'}}),'?workspace=quality&item=T%2F1')
 for(const i of [{area:'development',page:'overview',enabled:false},{area:'workspace',page:'url'},{area:'classic',page:'constructor'},{area:'development',page:'javascript:alert(1)'}])assert.equal(intentURL(i),null)
})
test('Discovery accepts only a single, scoped Operations identity in live mode',()=>{
 const origin={originId:'incident 1/A',originKind:'incident'}
 const url=developmentURL('discovery',{...origin,summary:'not shared'})
 assert.deepEqual(readDevelopment(url),{page:'discovery',invalid:false,demo:false,...origin})
 for(const p of [{...origin,change:'another'},{originId:'only'},{...origin,originKind:'screen'}]){
  assert.equal(developmentURL('discovery',p),null)
 }
 assert.equal(developmentURL('discovery',origin,true),null)
 assert.equal(developmentURL('overview',origin),null)
 assert.equal(readDevelopment(url+'&originId=other').invalid,true)
})
test('Draft selection stays in scope, drops private fields and never becomes a URL',()=>{
 const draft={requestId:'saved',answer:'private',baseRevision:'r1',corrected:true,summary:'private detail'}
 const allowed=[{id:'saved'}],page='development-path',route={page}
 assert.equal(draftSelection(draft,route,[]),null)
 assert.equal(draftSelection(draft,{page:'overview'},allowed),null)
 const selected=draftSelection(draft,route,allowed)
 assert.deepEqual(selected,{requestId:'saved',answer:'private',baseRevision:'r1',corrected:true,withdrawn:false})
 assert.equal(developmentURL(page,selected),'?development=development-path')
})
test('Only Workspace Design retains the screen variant and its viewport state',()=>{
 const params={tab:'Preview',item:'Screen 1',variant:'M-3',device:'Mobile',state:'Error',platform:'mobile',note:'secret text'}
 const href=intentURL({area:'workspace',page:'Design',params})
 assert.deepEqual(Object.fromEntries(new URLSearchParams(href)),{
  workspace:'design',item:'Screen 1',tab:'Preview',platform:'mobile',variant:'M-3',device:'Mobile',state:'Error'
 })
 for(const overrides of [{page:'Operations'},{page:'Design',params:{...params,tab:'Library'}},{page:'Design',params:{...params,item:null}}]){
  assert.doesNotMatch(intentURL({area:'workspace',params,...overrides}),/variant=|device=|state=|note=/)
 }
})
test('The decision panel carries a scoped view, never proposal content or a different change',()=>{
 const route={page:'design',change:'project',demo:false}
 const source={route,entry:'d7'}
 const target={...route,page:'design-decision'}
 const view={screenId:'lesson',viewId:'mobile',key:'key',excludeLibrary:false,baseRevision:'revision'}
 const store=new Map([['d7|design',{...view,note:'private',approved:true}]])
 assert.deepEqual(stageSelection(source,target,store),{designSelection:view})
 assert.equal(stageSelection(source,{...target,change:'other'},store),null)
 const defaults={screenId:'library',viewId:'desk',revision:'r1'}
 assert.deepEqual(stageSelection(source,target,new Map(),defaults).designSelection,
  {screenId:'library',viewId:'desk',baseRevision:'r1',excludeLibrary:false})
 const params={variant:'mobile',device:'Phone',state:'Denied',item:'lesson',option:'B'}
 for(const tab of ['Exploration','Compare','Prototype']){
  const path=intentURL({page:'Design',area:'workspace',params:{...params,tab}})
  const q=new URLSearchParams(path)
  for(const key of ['variant','device','state','item'])assert.equal(q.get(key),params[key])
  assert.equal(q.get('option'),tab==='Exploration'?'B':null)
 }
})
