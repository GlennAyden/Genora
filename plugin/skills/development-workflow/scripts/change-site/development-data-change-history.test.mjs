import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectChangeHistory,selectFinalValidation,implementationDemoModel} from './development-data.mjs'

const page=(m=developmentDemo(),opts={})=>developmentData(m,{page:'change-history',change:'CHG-001',mode:'demo',...opts}).changeHistory
const real=(m,opts={})=>page(m,{mode:'static',change:'job',...opts})
const select=(p,opts)=>selectChangeHistory(p,opts)
const visible=(p,category)=>select(p,{category}).visible.map(r=>r.id)
const at='2026-12-20T10:00:00Z'
const fixture=()=>({id:'local',content:{revision:'a',changePages:{items:[
 {id:'job',title:'Storage',stage:'Planning',status:'Planned',taskIds:['t'],events:['b','a','c','a'],docs:['guide','plan'],history:[0,1]},
 {id:'next',title:'Storage',stage:'Design',events:['d'],history:[2]}],unassigned:[3]}},
 docs:[{id:'guide',title:'Guide',url:'guide.html'},{id:'plan',title:'Plan',url:'plan.html'}],
 tasks:[{id:'t',name:'Persist',status:'Planned'}],
 events:[{id:'a',name:'Review',at,docId:'guide',actorKind:'User',changeId:'job',toStage:'Planning'},
  {id:'b',name:'Review',at,changeId:'job'},{id:'c',name:'Undated',changeId:'job'},
  {id:'d',name:'Foreign event',at,changeId:'next'}],
 history:[{eventId:'a',docId:'plan'},'Legacy note','Other change','No attribution']})

test('D12-T01 the timeline and four category orders share one entry per ID without guessed dates',()=>{
 const p=page()
 assert.deepEqual(p.counts,{timeline:10,decisions:5,activity:4,evidence:5,notes:3})
 assert.deepEqual(p.visible.map(r=>r.id),['H10','H09','H08','H07','H06','H05','H04','H03','H02','H01'])
 assert.deepEqual(visible(p,'decisions'),['H03','H03a','H03b','H05','H11'])
 assert.deepEqual(visible(p,'activity'),['H02','H04','H06','H08'])
 assert.deepEqual(visible(p,'evidence'),['H10','H09','H07','H11','H12'])
 assert.deepEqual(visible(p,'notes'),['N01','H03','H11'])
 assert.equal(p.selected.detailTitle,'Keep progress private')
 assert.equal(p.visible.at(-1).title,'Resume on another device')
 assert.match(p.selected.detail,/same account and lesson/)
 assert.equal(p.items.filter(i=>i.id==='H03').length,1)
 assert.equal(select(p,{category:'decisions',focus:'H03a'}).selected.status,'Rejected')
 assert.equal(select(p,{category:'decisions',focus:'H03b'}).selected.status,'Deferred')
 assert.ok(p.items.every(i=>i.at===null))
})

test('D12-T02 design and planned checkpoints cannot be promoted to an actual implementation',()=>{
 const p=page(),design=select(p,{focus:'H05'})
 assert.equal(design.comparison.before.id,'A')
 assert.equal(design.comparison.before.revision,'53:7436')
 assert.equal(design.comparison.planned.id,'E01')
 assert.equal(design.comparison.actual,null)
 assert.equal(design.comparison.status,'Pending')
 assert.equal(design.selected.destination.page,'design')
 assert.equal(select(p,{focus:'H06'}).comparison.planned.revision,'P2')
 assert.equal(select(p,{category:'activity',order:'oldest'}).visible[0].id,'H08')
 assert.deepEqual(select(p,{category:'activity',query:'progress API'}).visible.map(r=>r.id),['H04'])
 assert.equal(select(p,{query:'not present here'}).selected,null)
})

test('D12-T03 history examples never add a current pass, while actual retest evidence remains linked',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const p=page(m)
 assert.match(p.comparison.before.summary,/01:48/)
 assert.match(p.comparison.actual.summary,/02:14/)
 assert.match(select(p,{focus:'H08'}).selected.detail,/latest saved revision/)
 assert.equal(p.comparison.example,true)
 assert.equal(p.summary.passed,2)
 assert.deepEqual(p.attempts.map(a=>[a.attemptId,a.proofs.length]),[['01',1],['02',0]])
 assert.equal(select(p,{focus:'H07'}).actions.task.params.attempt,'01')
 assert.equal(select(p,{focus:'H09'}).actions.task.params.attempt,'02')
 assert.deepEqual(m,before)
 let v=developmentData(m,{mode:'demo',change:'CHG-001'}).finalValidation
 for(const action of ['fail','repair','finish','retest'])v=selectFinalValidation(v,{action,baseRevision:v.revision})
 const after=page(implementationDemoModel(m,v.implementationSelection))
 assert.equal(after.summary.passed,3)
 assert.equal(after.attempts[1].proofs[0].runId,'MOBILE-RETEST')
 assert.equal(after.attempts[0].proofs[0].historical,true)
})

test('D12-T04 validate stage, change, task, attempt and criterion before resolving the opening route',()=>{
 for(const [name,extra] of [['implementation',{task:'T07',attempt:'01'}],
  ['final-validation',{criterion:'AC-2',target:'mobile'}],['completion-handoff',{}]]){
  const historyOrigin={area:'development',page:name,params:{change:'CHG-001',...extra}}
  const p=page(developmentDemo(),{historyOrigin})
  assert.equal(p.selection.returnStage,name)
  assert.deepEqual(select(p,{category:'evidence'}).actions.origin.params,historyOrigin.params)
 }
 for(const params of [{change:'next'},{change:'job',task:'bad'},{change:'job',attempt:'x'},{change:'job',criterion:'X'}]){
  const p=real(fixture(),{historyOrigin:{area:'development',page:'final-validation',params}})
  assert.equal(p.actions.origin.page,'planning')
  assert.ok(p.issues.some(i=>i.code==='origin'))
 }
})

test('D12-T05 switching changes resets filters and preserves the second task owner',()=>{
 const m=developmentDemo(),selection=select(page(m),{category:'evidence',focus:'H07'}).selection
 const second=page(m,{change:'CHG-002',changeHistorySelection:selection})
 assert.equal(second.work.title,'Course filters')
 assert.deepEqual([second.work.progress.done,second.work.progress.total],[1,4])
 assert.equal(second.selection.category,'timeline')
 assert.deepEqual(second.visible.map(r=>r.id),['F03','F02','F01'])
 assert.equal(second.selected.detailTitle,'Which filters apply?')
 assert.equal(second.selected.meta,'Design · T12')
 assert.equal(second.selected.status,'Blocked')
 assert.deepEqual(visible(second,'activity'),['F02','F01'])
 assert.deepEqual(visible(second,'notes'),['F03'])
 const note=select(second,{category:'notes',focus:'F03'})
 assert.equal(note.actions.task.params.task,'T12')
 assert.equal(note.actions.task.params.change,'CHG-002')
 assert.equal(note.canEdit,false)
 assert.doesNotMatch(JSON.stringify(second.items),/T07/)
 assert.equal(page(m,{change:'unavailable'}).work,null)
})

test('D12-T06 same timestamp and same title stay distinct, repeated references merge, legacy notes lack a stable link',()=>{
 const m=fixture(),before=structuredClone(m)
 const p=real(m)
 assert.deepEqual(p.visible.slice(0,2).map(i=>i.id),['a','b'])
 assert.equal(p.items.length,4)
 assert.equal(p.items.find(i=>i.id==='c').actorKind,null)
 assert.equal(p.items.find(i=>i.id==='c').at,null)
 assert.equal(p.items.find(i=>i.id==='a').source.length,2)
 assert.equal(p.items.find(i=>i.summary==='Legacy note').ref,null)
 assert.ok(p.summary.partial)
 assert.doesNotMatch(JSON.stringify(p.items),/Other change|No attribution|Foreign event/)
 assert.equal(select(p,{query:'review'}).visible.length,2)
 assert.deepEqual(m,before)
})

test('D12-T07 draft edits are session bound, preserve v1 and keep a safe conflict for review',()=>{
 const m=developmentDemo(),p=select(page(m),{category:'notes'})
 const draft=select(p,{action:'edit',text:'Check the target first.',baseRevision:'v1'})
 assert.equal(draft.notes.length,1)
 assert.equal(select(draft,{action:'cancel'}).draft,null)
 const stale=select(draft,{action:'save',baseRevision:'v0'})
 assert.equal(stale.draft.conflict,true)
 assert.equal(stale.draft.text,'Check the target first.')
 assert.equal(stale.notes.length,1)
 const next=select(draft,{action:'save',baseRevision:'v1'})
 assert.equal(next.notes.length,2)
 assert.equal(next.notes[1].prior.revision,'v1')
 assert.equal(next.notes[1].revision,'v2')
 assert.equal(next.notes[0].text,p.notes[0].text)
 assert.equal(page(m,{changeHistorySelection:next.selection}).notes.length,2)
 assert.equal(page(developmentDemo(),{changeHistorySelection:next.selection}).notes.length,1)
 for(const opts of [{offline:true},{readOnly:true},{canEdit:false}]){
  const closed=page(m,{...opts,changeHistorySelection:draft.selection})
  assert.ok(select(closed,{action:'save'}).actionReason)
 }
 assert.equal(select(p,{action:'edit',text:'token=secret-value'}).draft,null)
})

test('D12-T08 private notes, documents, raw query links and denied runs stay out of search and previews',()=>{
 const m=fixture()
 m.docs[0].private=true
 m.events[0].name='hidden-source'
 m.events[1].summary='https://internal.example/?token=do-not-show'
 m.events[1].actorKind='person@example.org'
 m.events[2].private=true
 m.history[1]='credential=secret-note'
 const p=real(m)
 assert.doesNotMatch(JSON.stringify(p),/hidden-source|do-not-show|person@|secret-note|Undated/)
 assert.equal(select(p,{query:'hidden-source'}).visible.length,0)
 assert.ok(p.summary.partial)
 const locked=page(developmentDemo(),{canReadEvidence:false})
 assert.deepEqual(locked.attempts,[])
 assert.equal(locked.comparison,null)
 assert.doesNotMatch(JSON.stringify(locked),/MOBILE-FIRST|01:48/)
})

test('D12-T09 retain rejected and superseded decisions, conflicts and missing revisions',()=>{
 const m=fixture()
 m.decisions=[{id:'first',name:'A',affectedIds:['job'],status:'Rejected',reason:'Scope excluded.'},
  {id:'left',affectedIds:['job'],status:'Accepted',key:'scope',value:'left',revision:'one'},
  {id:'right',affectedIds:['job'],status:'Accepted',key:'scope',value:'right',revision:'two'}]
 const p=real(m)
 assert.ok(p.issues.some(i=>i.code==='decision-conflict'))
 m.decisions[2].supersedes='left'
 const fixed=real(m)
 assert.ok(!fixed.issues.some(i=>i.code==='decision-conflict'))
 assert.equal(fixed.revisionLinks.find(l=>l.ref.id==='right').supersedes.id,'left')
 assert.equal(fixed.items.find(i=>i.id==='first').status,'Rejected')
 m.decisions[1].supersedes='right'
 assert.ok(real(m).issues.some(i=>i.code==='decision-link'))
 m.content.changePages.items[0].changeHistory={comparison:{before:{kind:'document',id:'guide',revision:'missing'}}}
 assert.equal(real(m).comparison.before,null)
 assert.ok(real(m).comparison.unknown.length)
})

test('D12-T10 attempted comparisons reject unknown revisions and cross-target inference',()=>{
 const m=fixture()
 const t=m.tasks[0]
 t.activeAttemptId='2'
 t.attempts=[{id:'1',revision:'first',status:'Failed'},{id:'2',revision:'second',status:'Retest'}]
 const comparison={before:{kind:'attempt',id:'1',revision:'first',taskId:'t',device:'Phone'},
  actual:{kind:'attempt',id:'2',revision:'second',taskId:'t',device:'Phone'}}
 m.content.changePages.items[0].changeHistory={comparison}
 const p=real(m)
 assert.equal(p.comparison.changed.length,1)
 assert.equal(p.comparison.actual.destination.params.attempt,'2')
 assert.equal(p.comparison.planned,null)
 comparison.actual.device='Desktop'
 assert.deepEqual(real(m).comparison.changed,[])
 comparison.actual.revision='other'
 assert.equal(real(m).comparison.actual,null)
})

test('D12-T11 duplicate event ownership and shared history positions are never assigned by title',()=>{
 const m=fixture()
 m.content.changePages.items[1].events.push('b')
 m.content.changePages.items[1].history.push(1)
 const p=real(m)
 assert.equal(p.items.some(e=>e.id==='b'),false)
 assert.equal(p.items.some(e=>e.summary==='Legacy note'),false)
 assert.ok(p.issues.some(i=>i.code==='event'))
 assert.equal(p.changes.filter(c=>c.title==='Storage').length,2)
 assert.equal(real(m,{canReadHistory:false}).items.length,0)
})

test('D12-T12 a typed event and decision sharing a local ID keep distinct identities',()=>{
 const m=fixture()
 m.decisions=[{id:'a',name:'Preserve scope',affectedIds:['job'],status:'Accepted'}]
 const p=real(m)
 assert.equal(p.items.filter(i=>i.id==='a').length,2)
 assert.equal(select(p,{focus:'a'}).selected,null)
 assert.equal(select(p,{focus:{kind:'decision',id:'a'}}).selected.title,'Preserve scope')
 assert.equal(select(p,{focus:{kind:'event',id:'a'}}).selected.title,'Review')
 assert.ok(select(p,{action:'edit',text:'Do not change the project.'}).actionReason)
})

test('D12-T13 public event metadata survives restricted and duplicate document references without exposing their content',()=>{
 const m=fixture()
 m.docs.push({id:'private',title:'Private guide',private:true},{id:'dup',title:'Ambiguous manual'})
 m.content.changePages.items[0].docs.push('private','dup','dup')
 Object.assign(m.events[2],{docIds:['private','dup'],summary:'Confidential excerpt',actorKind:'User'})
 const p=real(m),item=p.items.find(i=>i.id==='c')
 assert.equal(p.items.length,4)
 assert.equal(item.at,null)
 assert.equal(item.summary,null)
 assert.equal(item.actorKind,null)
 assert.equal(item.destination,null)
 assert.deepEqual(item.source,[])
 assert.deepEqual(p.documents.included.map(d=>d.id),['guide','plan'])
 assert.doesNotMatch(JSON.stringify(p),/Private guide|Ambiguous manual|Confidential excerpt/)
 assert.equal(select(p,{query:'Confidential excerpt'}).visible.length,0)
 m.events[2].private=true
 assert.equal(real(m).items.some(i=>i.id==='c'),false)
})

test('D12-T14 an inferred event sourced only from a private document has no searchable identity',()=>{
 const m=fixture()
 m.docs.push({id:'restricted',title:'Hidden draft',private:true})
 const group=m.content.changePages.items[0]
 group.docs.push('restricted')
 m.events.push({id:'protected',name:'Hidden draft',at,changeId:'job',docId:'restricted',
  actorKind:'User',summary:'Internal explanation',revision:'private-r1'})
 const p=real(m)
 assert.equal(p.visible.length,4)
 assert.doesNotMatch(JSON.stringify(p),/protected|Hidden draft|Internal explanation|private-r1/)
 assert.equal(select(p,{query:'protected'}).visible.length,0)
 group.events.push('protected')
 const linked=real(m),row=linked.items.find(i=>i.id==='protected')
 assert.equal(row.at,at)
 assert.equal(row.title,'protected')
 assert.equal(row.summary,null)
 assert.equal(row.revision,null)
 assert.equal(row.actorKind,null)
 assert.equal(row.destination,null)
 assert.deepEqual(row.source,[])
 assert.doesNotMatch(JSON.stringify(linked),/Hidden draft|Internal explanation|private-r1/)
})

test('D12-T15 Overview, Discovery and History share the same private-source boundary',()=>{
 const m=fixture()
 m.docs.push({id:'hidden',title:'Private document',private:true})
 m.events.push({id:'restricted-origin',name:'Private event title',changeId:'job',docId:'hidden',reason:'Private event reason'})
 const project=()=>developmentData(m,{change:'job',page:'overview',mode:'static'})
 const first=project()
 assert.equal(first.overview.activity.some(row=>row.event.id==='restricted-origin'),false)
 assert.equal(first.discovery.sources.some(row=>row.id==='restricted-origin'),false)
 m.content.changePages.items[0].events.push('restricted-origin')
 const linked=project()
 assert.equal(linked.overview.activity.find(row=>row.event.id==='restricted-origin').label,'restricted-origin')
 assert.equal(linked.discovery.sources.find(row=>row.id==='restricted-origin').title,'restricted-origin')
 assert.equal(linked.changeHistory.items.find(row=>row.id==='restricted-origin').title,'restricted-origin')
 assert.doesNotMatch(JSON.stringify(linked),/Private event title|Private event reason/)
})
