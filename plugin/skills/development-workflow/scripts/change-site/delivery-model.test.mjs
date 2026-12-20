import test from 'node:test'
import assert from 'node:assert/strict'
import {roadmap,taskSteps} from './delivery-model.mjs'
const tasks=[{id:'a',milestone:'01',steps:['Write',{name:'Read',status:'Lulus'}]},
 {id:'b',status:'Blocked',milestone:'02',depends:['a'],steps:[{text:'Save'}]}]
test('Unspecified status still appears and legacy milestones keep leading zeroes',()=>{
 const result=roadmap(tasks)
 assert.deepEqual(result.milestones,['01','02'])
 assert.equal(result.groups.get('Unspecified')[0].id,'a')
 assert.equal(result.count,2)
})
test('Milestone, status, prerequisite and step filters use the same tasks as Changes',()=>{
 assert.equal(roadmap(tasks,{status:'Blocked',query:'a',milestone:'02'}).count,1)
 assert.equal(roadmap(tasks,{milestone:'01',query:'save'}).count,0)
 assert.equal(roadmap(tasks,{query:'read'}).count,1)
 assert.deepEqual(taskSteps(tasks[0]),[{name:'Write',status:''},{name:'Read',status:'Passed'}])
 assert.deepEqual(taskSteps({}),[])
})
import {deliveryIndex,progress,impact,taskLink,milestones,releaseRows} from './delivery-model.mjs'
import {recordURL} from './record-links.mjs'
import {readView} from './ui-labels.mjs'
import {navState,directResult} from './navigation.mjs'
test('task selection keeps filters, excludes only filters hiding the destination and preserves context',()=>{
 const scope=new Set(['a','b']),visible=new Set(['a'])
 const src='?view=Tasks&task_status=Blocked&task_milestone=02&task_query=read&feature=F&task_layout=list'
 const link=id=>new URLSearchParams(taskLink(id,visible,scope,src))
 assert.equal(link('a').get('task_status'),'Blocked')
 assert.equal(link('a').get('task_query'),'read')
 assert.equal(link('a').get('task_milestone'),'02')
 assert.equal(link(null).get('feature'),'F')
 assert.equal(link('b').get('feature'),'F')
 assert.equal(link('b').has('task_query'),false)
 assert.equal(link('C&1').has('feature'),false)
 assert.equal(link('C&1').get('task'),'C&1')
 assert.equal(link('C&1').get('task_layout'),'list')
})
test('search explains dependencies and gives exact ID priority without repeating a linked feature',()=>{
 const m={tasks:[{id:'b',depends:['a'],featureIds:['F']},{id:'a'}],features:[{id:'F',name:'Find book',taskIds:['b']}],releases:[{id:'R',taskIds:['b']}]}
 const index=deliveryIndex(m)
 const result=query=>roadmap(m.tasks,{query},index)
 assert.deepEqual(result('a').rows.map(x=>x.id),['a','b'])
 assert.equal(result('find book').matches.get('b'),'Feature')
 assert.equal(result('R').matches.get('b'),'Release')
 assert.equal(index.owners.get('b').size,1)
})
test('milestones preserve order and cancellation, missing states never count as completed',()=>{
 const rows=[{id:'a',milestone:'02',status:'Cancelled'},{id:'b',milestone:'01',status:'In Progress'},{id:'c',status:'Done'},{id:'d'}]
 assert.deepEqual(progress(rows),{total:3,done:1,cancelled:1,unknown:1})
 assert.deepEqual(milestones(rows).map(d=>d.name),['02','01',''])
 assert.equal(roadmap(rows,{status:'In progress'}).count,1)
 assert.equal(roadmap(rows,{status:'In Progress'}).count,1)
 assert.equal(roadmap([{id:'a',status:'To do'}],{status:'Planned'}).count,1)
})
test('reverse impact is finite and distinct for cycles and indirect dependencies',()=>{
 const tasks=[{id:'x',depends:['z']},{id:'y',depends:['x','x']},{id:'z',depends:['y']}]
 assert.deepEqual(impact(deliveryIndex({tasks}),'x'),{cycle:true,affected:['y','z']})
})
test('milestones and task rows normalize intra-phase and cross-phase dependencies without rewriting input',()=>{
 const rows=[{id:'last',milestone:'B',depends:['second']},{id:'second',milestone:'A',depends:['first']},{id:'first',milestone:'A'}]
 const groups=milestones(rows)
 assert.deepEqual(groups.map(g=>g.name),['A','B'])
 assert.deepEqual(groups[0].items.map(t=>t.id),['first','second'])
 assert.deepEqual(roadmap(rows).rows.map(t=>t.id),['first','second','last'])
 assert.deepEqual(rows.map(t=>t.id),['last','second','first'])
 rows[2].depends=['last']
 const conflicted=milestones(rows)
 assert.ok(conflicted.every(g=>g.orderConflict))
 assert.equal(conflicted.flatMap(g=>g.items).length,rows.length)
})
test('legacy bookmarks reach the release owner, exact release IDs and filters retain the requested target',()=>{
 const {mode,canonical}=readView(new URL('http://localhost/studio.html?view=Tugas&feature=F#releases'),['Tugas','Releases'])
 assert.equal(mode,'Releases')
 assert.equal(canonical,'/studio.html?view=Releases&feature=F#releases')
 const m={review:{domains:['Product','Experience','Engineering','Delivery']},content:{registry:{entries:[{id:'R/1',type:'releases'}]}}}
 assert.equal(navState(m,'Releases').root,'Delivery')
 assert.equal(recordURL('releases','R/1'),'?view=Releases&release=R%2F1')
 assert.equal(directResult(m,'R/1').href,recordURL('releases','R/1'))
 const items=[{id:'1',platformId:'W',environment:'stage',taskIds:['A']},{id:'2',platformId:'N',environment:'stage'}]
 assert.deepEqual(releaseRows(items,{query:'A',target:'W',env:'stage'}),[items[0]])
 assert.equal(releaseRows(items,{env:'production'}).length,0)
})


import {phaseRows,stepSummary,sortTasks,releaseFromTasks,tasksFromRelease,blockReason,prerequisites} from './delivery-model.mjs'
test('progress stays in milestone scope even when only one blocked task is visible',()=>{
 const all=[{id:'0',milestone:'start'},{id:'A',status:'Blocked'},{id:'B',status:'Done'},{id:'C',status:'Cancelled'},{id:'D',status:'In progress'}]
 const [d]=phaseRows(all,roadmap(all,{status:'Blocked'}).rows)
 assert.deepEqual([d.number,d.total,d.done,d.shown.length,d.blocked,d.active],[2,3,1,1,1,true])
 assert.deepEqual(d.shown,[all[1]])
})
test('Board status order and stable sorting preserve source and unknown states',()=>{
 const rows=[{id:'2',name:'Test 2',status:'Done'},{id:'3',name:'Test 11',status:'To do'},...tasks]
 assert.deepEqual([...roadmap(rows).groups.keys()],['Planned','Blocked','Done','Unspecified'])
 assert.deepEqual(sortTasks(rows,'-name').map(t=>t.id),['3','2','b','a'])
 assert.deepEqual(sortTasks(rows,'-steps').map(t=>t.id),['a','b','2','3'])
 assert.equal(sortTasks(rows,'legacy'),rows)
 assert.equal(rows[0].id,'2')
})
test('step progress uses supplied statuses only, no inferred blockers',()=>{
 assert.equal(stepSummary(tasks[1]),'Steps · 1')
 assert.equal(stepSummary({steps:[{status:'Selesai'},'later']}),'Steps · 2 · 1 done · 1 unreported')
 assert.equal(blockReason(tasks[1]),undefined)
 assert.equal(blockReason({blockedReason:'Awaiting review'}),'Awaiting review')
 assert.deepEqual(prerequisites({depends:['a','a']}),['a'])
})
test('indirect impact records shortest chain without duplicate or cyclic output',()=>{
 const via=new Map()
 const rows=[{id:'A',depends:['C']},{id:'B',depends:['A']},{id:'C',depends:['B']}]
 assert.deepEqual(impact(deliveryIndex({tasks:rows}),'A',via),{cycle:true,affected:['B','C']})
 assert.deepEqual([...via],[['B','A'],['C','B']])
})
test('REL-002 returns to filtered Roadmap selection and preserves sort without unrelated parameters',()=>{
 const from='?view=Tasks&task_layout=roadmap&task_status=Blocked&task=TASK-002&task_milestone=02&task_query=proof&task_sort=-status&other=ignore'
 const related=releaseFromTasks(from,'REL-002')
 const rows=[{id:'TASK-002',name:'proof',milestone:'02',status:'Blocked'},{id:'A'}],index=deliveryIndex({tasks:rows})
 assert.equal(new URLSearchParams(related).get('release'),'REL-002')
 for(const id of [undefined,'TASK-002']){
  const restored=new URLSearchParams(tasksFromRelease(related,id,index,rows))
  assert.deepEqual(Object.fromEntries(restored),Object.fromEntries(new URLSearchParams(from.split('&other')[0])))
 }
 const outside=new URLSearchParams(tasksFromRelease(related,'A',index,rows))
 assert.equal(outside.has('task_status'),false)
 assert.equal(outside.get('task_layout'),'roadmap')
})
test('release links can leave feature scope without losing the route back',()=>{
 const link=releaseFromTasks('?view=Tasks&feature=F&task=A','R',null,false)
 assert.equal(new URLSearchParams(link).has('feature'),false)
 assert.equal(new URLSearchParams(tasksFromRelease(link)).get('feature'),'F')
 assert.equal(tasksFromRelease('?view=Releases&release=R'),'?view=Tasks')
})

import {releaseDate,releaseWork} from './delivery-model.mjs'
import {distributionIssues} from './runtime-proof.mjs'
import {releaseSummary} from './overview-readiness.mjs'
const releases=[{id:'REL-001',name:'Package',platformId:'A',build:'Gradle',status:'Pending',environment:'qa',taskIds:['b','b','missing']},
 {id:'REL-002',name:'Preview',platformId:'W',status:'Pending',date:'2026-08-03',environment:'staging'},
 {id:'REL-003',name:'Old preview',platformId:'W',status:'Deployed',releasedAt:'2026-02-01'}]
test('release search uses visible target, build, independent status and environment filters',()=>{
 assert.deepEqual(releaseRows(releases,{query:' portal WEB ',status:'Pending',env:'staging'},[{id:'W',name:'Portal Web'}]),[releases[1]])
 assert.deepEqual(releaseRows(releases,{query:'gradle'}),[releases[0]])
 assert.deepEqual(releaseRows(releases,{query:'GrAdle',status:'Deployed'}),[])
})
test('chronology is opt-in and leaves undated or unparseable records last in project order',()=>{
 const list=[...releases,{id:'legacy',date:'yesterday'}]
 assert.equal(releaseDate(list[3]),'')
 assert.deepEqual(releaseRows(list,{sort:'oldest'}),[list[2],list[1],list[0],list[3]])
 assert.deepEqual(releaseRows(list,{sort:'newest'}),[list[1],list[2],list[0],list[3]])
 assert.deepEqual(releaseRows(list,{}),list)
})
test('release summary never counts duplicate or missing tasks as completed',()=>{
 const w=releaseWork(releases[0],deliveryIndex({tasks}))
 assert.equal(w.blocked.length,1);assert.equal(w.unmapped,1);assert.equal(w.done,0);assert.equal(w.total,1)
})
test('filtered history survives a related task and drops unrelated or incompatible filters',()=>{
 const q='?view=Releases&release=REL-002&rel_target=W&rel_query=Portal+Web&rel_env=staging&rel_status=Pending&rel_sort=newest&rel_y=340&other=bad'
 const task=tasksFromRelease(q,'b',deliveryIndex({tasks}),tasks)
 const back=new URLSearchParams(releaseFromTasks(task,'REL-002'))
 for(const [k,v] of new URLSearchParams(q.split('&other')[0]))assert.equal(back.get(k),v)
 assert.equal(back.has('other'),false)
 assert.equal(new URLSearchParams(releaseFromTasks(task,'REL-001')).has('rel_target'),false)
})
test('file validity does not certify a different platform, environment, revision, kind or release',()=>{
 const m={content:{evidenceState:{E:'Valid'}}},r={...releases[1],revision:'r2'}
 const e={id:'E',targetId:r.id,platformId:'W',environment:'staging',revision:'r2',ref:'proof.txt',kind:'deployment'}
 assert.deepEqual(distributionIssues(m,r,e),[])
 for(const field of ['platformId','revision','environment','kind','targetId'])assert.equal(distributionIssues(m,r,{...e,[field]:'other'}).length,1)
 assert.deepEqual(distributionIssues(m,r,{...e,ref:'https://example.org'}),['local file'])
 assert.deepEqual(distributionIssues(m,{...r,revision:null},{...e,revision:null}),['revision'])
 m.content.staleEvidence=['E'];assert.deepEqual(distributionIssues(m,r,e),['file validity'])
})
test('readiness gates route to the failed run, blocked work, correct feature gate and review filter',()=>{
 const m={tasks,content:{features:[{id:'F'}],environmentResults:[{result:'failed',runId:'run/a',caseId:'C'}]},runs:[{id:'run/a'}],screens:[{id:'S',designStatus:'In Review'}]}
 const d=releaseSummary(m,{results:[{issues:['issue']}]})
 const href=label=>d.gates.find(g=>g.label===label).href
 assert.equal(href('Validation'),'?view=Testing#run-run%2Fa')
 assert.equal(href('Implementation'),'?view=Tasks&task_status=Blocked')
 assert.equal(href('Design approval'),'?view=Design&screen=S')
 assert.match(href('Review checklist'),/rv_status=needs-changes#review-list/)
 assert.notEqual(href('Feature readiness'),href('Feature completion'))
 assert.equal(d.state,'Blocked')
})

test('empty standard statuses remain selectable without adding empty board columns',()=>{
 const result=roadmap([{id:'legacy',status:'Custom'}],{status:'Done'})
 assert.ok(result.statuses.includes('Done'))
 assert.ok(result.statuses.includes('Custom'))
 assert.equal(result.count,0)
 assert.equal(result.groups.size,0)
})
