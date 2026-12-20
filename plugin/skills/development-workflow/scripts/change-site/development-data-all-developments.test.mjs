import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectDevelopments} from './development-data.mjs'

function project(items,extra={}){
 return {id:'register',title:'Register test',tasks:[],content:{revision:'one',changePages:{items}},...extra}
}
const register=(model,options)=>developmentData(model,options).allDevelopments
const demo=options=>register(developmentDemo(),{mode:'demo',...options})
const byId=(data,id)=>data.meta.find(entry=>entry.changeId===id)

test('D02-T01 and D02.1 use the same Work objects and counts as D01, with blocked inside Active',()=>{
 const {overview,allDevelopments:data}=developmentData(developmentDemo(),{mode:'demo',status:'active'})
 assert.strictEqual(data.counts,overview.summary)
 assert.deepEqual(data.visible.ids,['CHG-001','CHG-002','CHG-004','CHG-005'])
 assert.equal(data.visible.matched,4)
 assert.equal(data.visible.total,11)
 assert.strictEqual(data.items[0],overview.active[0])
 assert.deepEqual(selectDevelopments(data,{bucket:'blocked'}).visible.ids,['CHG-002'])
 assert.deepEqual(selectDevelopments(data,{bucket:'all'}).visible.ids,Array.from({length:11},(_,i)=>'CHG-'+String(i+1).padStart(3,'0')))
 assert.equal(byId(data,'CHG-001').followUp,true)
 assert.equal(byId(data,'CHG-001').nextLabel,'Sync across devices')
 assert.deepEqual(byId(data,'CHG-001').next,overview.actions.continue)
 assert.equal(byId(data,'CHG-002').next.page,'design-decision')
 assert.deepEqual(data.items.find(w=>w.id==='CHG-011').targets,[])
 assert.deepEqual(byId(data,'CHG-011').serviceNames,['API'])
 assert.deepEqual(overview.release.platforms.map(p=>p.id),['web','mobile'])
})

test('D02-T02 all tasks finished leaves a review open and retains direct, scoped and project-wide destinations',()=>{
 const d=demo()
 const work=d.items.find(w=>w.id==='CHG-004'),meta=byId(d,work.id)
 assert.equal(work.progress.percent,100)
 assert.equal(work.status,'Needs review')
 assert.equal(d.counts.completed,0)
 assert.equal(work.destination.page,'development-path')
 assert.equal(meta.next.page,'final-validation')
 assert.equal(meta.history.page,'change-history')
 assert.equal(meta.roadmap.page,'roadmap')
 for(const intent of [work.destination,meta.next,meta.history,meta.roadmap])assert.equal(intent.params.change,work.id)
})

test('D02-T03 and D02.2 search within the tab and clear search without mutating the input or project totals',()=>{
 const base=demo({status:'planned'})
 const before=structuredClone(base)
 const none=selectDevelopments(base,{query:'Billing'})
 assert.equal(none.visible.matched,0)
 assert.equal(none.availability.visible,'empty')
 assert.equal(none.availability.items,'ready')
 assert.equal(none.visible.total,11)
 assert.equal(selectDevelopments(none,{query:''}).visible.matched,7)
 assert.equal(selectDevelopments(base,{bucket:'all'}).visible.matched,11)
 assert.deepEqual(selectDevelopments(base,{query:'  CHG-008  '}).visible.ids,['CHG-008'])
 assert.deepEqual(selectDevelopments(base,{query:'aPi ONLY'}).visible.ids,['CHG-011'])
 assert.deepEqual(selectDevelopments(base,{query:'OFFLINE'}).visible.ids,['CHG-003'])
 assert.deepEqual(selectDevelopments(base,{kind:'feature',targetId:'mobile'}).visible.ids,['CHG-003'])
 assert.deepEqual(base,before)
})

test('D02-T04 and D02.3 duplicate titles stay distinct, duplicate IDs cannot be selected and local labels remain visible',()=>{
 const model=project([{id:'W10',title:'Alpha',status:'Selesai'},{id:'W2',title:'Alpha',status:'Research'},
  {id:'W3',status:'Terhambat'},{id:'W1',status:'Sedang dikerjakan'},{id:'dup',title:'Secret'},{id:'dup',title:'Duplicate'}])
 const d=register(model)
 assert.equal(d.counts.all,4)
 assert.equal(d.counts.other,1)
 assert.equal(d.counts.active,2)
 assert.equal(d.counts.blocked,1)
 assert.equal(d.counts.completed,1)
 assert.equal(d.availability.items,'partial')
 assert.ok(d.issues.some(i=>i.code==='invalid-change'))
 assert.ok(d.issues.some(i=>i.code==='unknown-status'))
 assert.ok(!d.meta.some(m=>m.changeId==='dup'))
 assert.deepEqual(selectDevelopments(d,{query:'alpha',sort:'title'}).visible.ids,['W2','W10'])
 assert.equal(byId(d,'W2').next,null)
 assert.equal(byId(d,'W10').history.params.change,'W10')
})

test('D02-T05 linking a continuation increments history once, preserves the existing ID and ignores repeated links',()=>{
 const item={id:'C',title:'Reports',status:'Planned',events:['initial'],history:[0,0]}
 const model=project([item],{history:['Original'],events:[{id:'initial',at:'2026-01-01T00:00:00Z',status:'Planned'}]})
 const before=register(model)
 assert.equal(before.meta[0].historyCount,2)
 assert.equal(before.meta[0].followUp,false)
 model.content.revision='two'
 model.events.push({id:'continued',changeId:'C',at:'2026-01-02T00:00:00Z',status:'In progress',followUp:true})
 item.events.push('continued','continued')
 const after=register(model)
 assert.deepEqual(after.visible.ids,['C'])
 assert.deepEqual(after.meta[0].eventIds,['initial','continued'])
 assert.equal(after.meta[0].historyCount,3)
 assert.equal(after.meta[0].followUp,true)
 assert.equal(after.counts.active,1)
 assert.equal(after.counts.planned,0)
 assert.equal(before.meta[0].historyCount,2)
})

test('D02-T06 and D02.4 closed records are read-only, selections do not leak across projects or revisions',()=>{
 const model=project(['Cancelled','Completed','Rejected','Archived'].map(status=>({id:status,status,stage:'Implementation'})))
 const archived=register(model,{status:'cancelled',mode:'static'})
 assert.deepEqual(archived.visible.ids,['Cancelled'])
 assert.ok(archived.meta.every(m=>!m.next&&!m.nextLabel&&m.history))
 assert.deepEqual(register(model,{status:'completed'}).visible.ids,['Completed'])
 model.content.changePages.items.splice(1,1)
 model.content.revision='two'
 assert.deepEqual(register(model,{status:'completed'}).visible.ids,[])
 const clean=register(project([],{id:'different'}))
 assert.equal(clean.counts.all,0)
 assert.equal(clean.filters.query,'')
 assert.equal(clean.filters.bucket,'all')
 assert.deepEqual(clean.examples,[])
})

test('D02 separates demo samples from counts, URLs and all live project loads',()=>{
 const d=demo()
 assert.deepEqual(d.examples.map(e=>e.work.bucket),['draft','completed','cancelled'])
 for(const {work,meta} of d.examples){
  assert.equal(d.counts[work.bucket],0)
  assert.equal(meta.next,null)
  assert.ok(!d.visible.ids.includes(work.id))
  assert.equal(selectDevelopments(d,{query:work.id}).visible.matched,0)
 }
 assert.deepEqual(register(developmentDemo()).examples,[])
 assert.deepEqual(register(project([]),{mode:'demo'}).examples,[])
})

test('D02 sorting and pagination keep stable IDs, clamp stale pages and preserve known zeroes',()=>{
 const d=demo()
 assert.equal(selectDevelopments(d,{sort:'progress'}).visible.ids[0],'CHG-004')
 assert.equal(selectDevelopments(d,{sort:'priority'}).visible.ids.at(-1),'CHG-010')
 const second=selectDevelopments(d,{sort:'title',page:2,pageSize:4})
 const first=selectDevelopments(second,{page:1})
 const last=selectDevelopments(second,{page:8})
 assert.deepEqual([...first.visible.ids,...second.visible.ids,...last.visible.ids],selectDevelopments(d,{sort:'title'}).visible.ids)
 assert.equal(last.filters.page,3)
 assert.equal(last.visible.clamped,true)
 assert.equal(last.visible.matched,11)
 assert.equal(selectDevelopments(second,{bucket:'blocked'}).filters.page,1)
 assert.equal(selectDevelopments(second,{pageSize:null}).visible.ids.length,11)
 assert.equal(register({}).visible.matched,null)
 assert.equal(register({studioDetails:{changePages:'later'}}).availability.items,'pending')
 assert.equal(register(project([])).visible.matched,0)
})

test('D02 ignores private text, shared feature links and contradictory event order',()=>{
 const model=project([{id:'A',status:'In progress',events:['x','y'],reason:'api_key=private-value',scope:{features:['f']}},
  {id:'B',status:'Draft',dependsOn:['A','missing'],summary:'Public summary',scope:{features:['f']}}],
  {events:['x','y'].map((id,i)=>({id,at:'2026-01-01T00:00:00Z',status:i?'Cancelled':'Done'}))})
 const d=register(model)
 assert.equal(byId(d,'A').next,null)
 assert.deepEqual(byId(d,'A').dependsOn,[])
 assert.deepEqual(byId(d,'B').dependsOn,[{kind:'change',id:'A'}])
 assert.ok(d.issues.some(i=>i.code==='unresolved-dependency'))
 assert.deepEqual(selectDevelopments(d,{query:'summary'}).visible.ids,['B'])
 assert.deepEqual(selectDevelopments(d,{query:'private-value'}).visible.ids,[])
 assert.doesNotMatch(JSON.stringify(d),/private-value/)
})
