import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reviewSession,differences} from './review-draft.mjs'
import {initialReview,reviewData,statuses,pendingReview,reviewState,storageKey} from './review-state.mjs'
import {adjacent,sourceHref,checkGroups} from './review-filters.mjs'

const item=(id,domain='Product')=>({id,domain,group:'Design'})
const items=[item('A'),item('B'),item('C','Experience')]
const ids=new Set(items.map(x=>x.id))
const model={id:'test',legacyId:'prior',revision:'revision'}
const note=(note,revision=model.revision)=>({note,state:statuses[2],revision})
async function idle(...tabs){
 for(let i=0;i<150&&tabs.some(t=>t.snapshot().writing);i++)await new Promise(done=>setTimeout(done,5))
 for(const tab of tabs)assert.equal(tab.snapshot().writing,false)
}
async function settled(...tabs){
 await idle(...tabs)
 for(const tab of tabs)assert.equal(tab.snapshot().failed,false)
}
function tabs(){
 const storage=new Map()
 globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}
 return [reviewSession({...model},ids),reviewSession({...model},ids)]
}
test('Different check edits from stale tabs survive a schema-1 reload',async()=>{
 const [a,b]=tabs()
 a.edit('A',{note:'first'})
 b.edit('B',{note:'second'})
 await settled(a,b)
 const {checks}=initialReview(model,ids)
 assert.equal(checks.A.note,'first')
 assert.equal(checks.B.note,'second')
})
test('The same ID requires a choice and rechecks the current version during resolution',async()=>{
 for(const mine of [true,false]){
  const [a,b]=tabs()
  a.edit('A',{note:'one'})
  await settled(a)
  b.edit('A',{note:'two'})
  await settled(b)
  assert.equal(b.snapshot().conflicts.A.note,'one')
  assert.equal(initialReview(model,ids).checks.A.note,'one')
  a.edit('A',{note:'third'})
  await settled(a)
  b.resolve('A',mine)
  await settled(b)
  assert.equal(b.snapshot().conflicts.A.note,'third')
  b.resolve('A',mine)
  await settled(b)
  assert.equal(initialReview(model,ids).checks.A.note,mine?'two':'third')
 }
})
test('Import reports removal and updates, preserves legacy revisions and can be cancelled',async()=>{
 const [a]=tabs()
 a.edit('A',{note:'local'})
 await settled(a)
 const data={schema:1,project:'prior',checks:{B:note('other','previous')}}
 assert.equal(reviewState(reviewData(data,model,ids).B,model.revision),pendingReview)
 await a.prepare({text:async()=>JSON.stringify(data)})
 assert.deepEqual(a.snapshot().preview.delta,{added:1,removed:1,changed:0})
 a.cancel()
 assert.equal(a.snapshot().checks.A.note,'local')
 assert.deepEqual(differences({A:note('old')},{A:note('new')}),{added:0,removed:0,changed:1})
})
test('Review keeps the exact scope in reader links without putting evidence in the URL',()=>{
 const url=sourceHref('doc-3.html',{domain:'Engineering',state:pendingReview,q:'A + B',topic:'02'},'x+y',new URLSearchParams('xp_from=source&secret=no'))
 const back=new URLSearchParams(new URL(url,'https://example.test/').searchParams.get('rv_from'))
 assert.deepEqual(Object.fromEntries(back),{domain:'Engineering',rv_q:'A + B',rv_status:'needs-review',rv_check:'x+y',xp_from:'source'})
})

const activeKey=storageKey(model.id,model.revision)
const portable=checks=>JSON.stringify({schema:1,project:model.id,revision:model.revision,checks})
const fileWith=checks=>({text:async()=>portable(checks)})
function brokenStore(original){
 const store={[activeKey]:original,getItem(k){return this[k]??null},setItem(k,v){this[k]=v}}
 globalThis.localStorage=store
 return store
}
test('Only an explicitly confirmed valid import replaces an unreadable browser draft, preserving its exact original across reloads',async()=>{
 for(const original of ['',' {broken\r\n','null',portable({A:{state:'Lulus',note:''}}),portable({}).replace('"test"','"foreign"')]){
  const store=brokenStore(original)
  const editor=reviewSession({...model},ids)
  const incoming={B:note('verified copy')}
  assert.equal(editor.snapshot().damaged,true)
  await editor.prepare(fileWith(incoming))
  editor.cancel()
  await editor.prepare(fileWith({unknown:note('no')}))
  editor.confirm()
  assert.equal(editor.snapshot().preview,null)
  assert.equal(store[activeKey],original)
  assert.deepEqual(Object.keys(store).filter(k=>k.startsWith('gw-')),[activeKey])
  await editor.prepare(fileWith(incoming))
  await editor.confirm()
  await settled(editor)
  assert.deepEqual(editor.snapshot().checks,incoming)
  assert.equal(editor.snapshot().damaged,false)
  const backups=Object.keys(store).filter(k=>k.startsWith('gw-review-backup:'))
  assert.equal(backups.length,1)
  assert.equal(store[backups[0]],original)
  const reopened=reviewSession({...model},ids)
  assert.deepEqual(reopened.snapshot().checks,incoming)
  assert.equal(reopened.snapshot().notice,'')
  assert.deepEqual(reopened.snapshot().recovery,[])
 }
})
test('Failed autosave never replaces corruption. User can explicitly restore visible edits or a saved review, including an empty replacement',async()=>{
 for(const choice of ['visible','saved','empty']){
  const store=brokenStore('bad')
  const saved={B:note('from file')}
  const editor=reviewSession({...model,saved:JSON.parse(portable(saved))},ids)
  editor.edit('A',{note:'in memory'})
  await idle(editor)
  assert.equal(editor.snapshot().failed,true)
  assert.equal(store[activeKey],'bad')
  const before=editor.snapshot().checks
  assert.equal(before.A.note,'in memory')
  if(choice==='visible')editor.restoreCurrent()
  if(choice==='saved')editor.recover(editor.snapshot().recovery[0])
  if(choice==='empty')await editor.prepare(fileWith({}))
  await editor.confirm()
  await settled(editor)
  assert.deepEqual(initialReview(model,ids).checks,choice==='visible'?before:choice==='saved'?saved:{})
 }
})
test('Recovery detects concurrent saves before and during backup and checks the value read after writing',async()=>{
 for(const phase of ['preview','backup','reload']){
  const store=brokenStore('{')
  const editor=reviewSession({...model},ids)
  const concurrent=portable({C:note('other tab')})
  await editor.prepare(fileWith({A:note('import')}))
  if(phase==='preview')store[activeKey]=concurrent
  let writes=0
  store.setItem=(k,v)=>{
   if(k===activeKey)writes++
   store[k]=v
   if(phase==='backup'||phase==='reload'&&k===activeKey)store[activeKey]=concurrent
  }
  await editor.confirm()
  assert.equal(writes,phase==='reload'?1:0)
  assert.equal(store[activeKey],concurrent)
  assert.equal(editor.snapshot().failed,true)
  assert.match(editor.snapshot().message,/changed|verified/)
 }
})
test('Backup failure and quota exhaustion leave the original untouched and retry reuses an intact backup',async()=>{
 for(const phase of ['quota','unreadable backup','replacement']){
  const store=brokenStore('{')
  const editor=reviewSession({...model},ids)
  const save=store.setItem
  store.setItem=(k,v)=>{
   if(phase==='unreadable backup')return
   if(phase==='quota'||k===activeKey)throw Object.assign(Error('Full'),{name:'QuotaExceededError'})
   store[k]=v
  }
  await editor.prepare(fileWith({A:note('retry')}))
  await editor.confirm()
  assert.equal(editor.snapshot().failed,true)
  assert.match(editor.snapshot().message,/storage space/)
  assert.equal(store[activeKey],'{')
  store.setItem=save
  await editor.prepare(fileWith({A:note('retry')}))
  await editor.confirm()
  await settled(editor)
  assert.equal(initialReview(model,ids).checks.A.note,'retry')
  assert.equal(Object.keys(store).filter(k=>k.startsWith('gw-review-backup:')).length,1)
 }
})
test('Groups with the same name in different domains stay distinct and unchecked navigation wraps',()=>{
 assert.equal(checkGroups(items).length,2)
 assert.equal(adjacent(items,'A',1,{},'r'),'B')
 assert.equal(adjacent(items,'B',-1,{},'r'),'A')
 assert.equal(adjacent(items,'C','unchecked',{A:note('checked')},model.revision),'B')
 assert.equal(adjacent(items,'B','unchecked',{A:note('x'),C:note('y')},model.revision),undefined)
})

test('Edits queued while a save is pending preserve the last text and independent changes',async()=>{
 const [a,b]=tabs()
 for(let i=0;i<10;i++){
  a.edit('A',{note:'left '+i})
  b.edit('B',{note:'right '+i})
 }
 await settled(a,b)
 const {checks}=initialReview(model,ids)
 assert.equal(checks.A.note,'left 9')
 assert.equal(checks.B.note,'right 9')
})

test('A writer acquiring a Web Lock waits for queued storage updates before merging another ID',async t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 const [editor]=tabs()
 const data={schema:1,project:model.id,revision:model.revision,checks:{B:note('adjacent tab')}}
 const view=globalThis.localStorage
 let held=false
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(key,write)=>{
  held=true
  setTimeout(()=>view.setItem(key,JSON.stringify(data)),0)
  try{await write()}finally{held=false}
 }}}})
 t.after(()=>{
  if(previous)Object.defineProperty(globalThis,'navigator',previous)
  else delete globalThis.navigator
 })
 editor.focus('A')
 editor.edit('A',{note:'local'})
 await settled(editor)
 assert.equal(held,false)
 const {checks}=initialReview(model,ids)
 assert.equal(checks.A.note,'local')
 assert.equal(checks.B.note,'adjacent tab')
 assert.deepEqual(editor.snapshot().conflicts,{})
})

test('Concurrent sibling writes recover unrelated IDs, respect conflicts and never replay after a sequential import',async t=>{
 const prior=globalThis.window
 globalThis.window=new EventTarget()
 t.after(()=>{if(prior)globalThis.window=prior;else delete globalThis.window})
 for(const kind of ['disjoint','same','replacement']){
  const [editor]=tabs()
  const off=editor.subscribe(()=>{})
  editor.focus('A')
  editor.edit('A',{note:'first'})
  await settled(editor)
  const key='gw-review:test:revision'
  const previous=JSON.parse(localStorage.getItem(key))
  const checks=kind==='same'?{A:note('competing')}:{B:note('second')}
  localStorage.setItem(key,JSON.stringify({...previous,checks,commit:{
   id:'other',parent:kind==='replacement'?previous.commit.id:null,edits:Object.keys(checks)
  }}))
  window.dispatchEvent(Object.assign(new Event('storage'),{key}))
  await settled(editor)
  const actual=initialReview(model,ids).checks
  if(kind==='disjoint'){
   assert.equal(actual.A.note,'first')
   assert.equal(actual.B.note,'second')
   assert.deepEqual(editor.snapshot().conflicts,{})
  }else if(kind==='same'){
   assert.equal(editor.snapshot().conflicts.A.note,'competing')
   assert.equal(actual.A.note,'competing')
  }else assert.equal(actual.A,undefined)
  off()
 }
})
