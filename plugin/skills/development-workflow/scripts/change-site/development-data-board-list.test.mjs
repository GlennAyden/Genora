import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectRoadmap,selectBoardList} from './development-data.mjs'

const demo=(options={})=>developmentData(developmentDemo(),{mode:'demo',page:'board-list',...options})
const source=(tasks,items=[])=>({id:'other',tasks,content:{revision:'local',changePages:{items}}})
const column=(view,state)=>view.columns.find(c=>c.state===state)
const item=(view,id)=>view.rows.find(r=>r.task===id)

function sameSelection(road,view){
 assert.strictEqual(view.scope,road.scope)
 assert.strictEqual(view.selection,road.selection)
 assert.strictEqual(view.summary,road.summary)
 const expected=[...road.selection.visibleIds].sort()
 for(const ids of [view.columns.flatMap(c=>c.ids),view.cards.map(c=>c.task),view.rows.map(r=>r.task)]){
  assert.deepEqual([...ids].sort(),expected)
  assert.equal(new Set(ids).size,ids.length)
 }
 for(const c of view.columns)assert.equal(c.count,c.ids.length)
}

test('D03-A-T01 project cards, rows and roadmap reconcile all 42 IDs without counting cancelled work',()=>{
 const {boardList:view,roadmap:road}=demo({viewMode:'board'})
 sameSelection(road,view)
 assert.deepEqual(view.columns.map(c=>[c.state,c.count]),[
  ['Planned',25],['In progress',1],['Blocked',2],['Review',2],['Done',11],['Cancelled',1]])
 assert.deepEqual(column(view,'Review').ids,['T12','T23'])
 assert.equal(item(view,'T12').label,'Decision')
 assert.equal(item(view,'T23').label,'In review')
 assert.deepEqual(view.summary.progress,{done:11,total:41,cancelled:1,unknown:0,percent:27})
 assert.equal(view.summary.remaining,30)
 assert.deepEqual(view.rows.slice(0,5).map(r=>r.task),['T04','T05','T06','T07','T08'])
 assert.deepEqual(column(view,'Done').ids.slice(0,4),['T04','T05','T06','T01'])
})

test('D03-A demo titles do not replace D02 next actions or the D01 active task',()=>{
 const {roadmap,overview,allDevelopments}=demo()
 const title=id=>roadmap.tasks.find(t=>t.id===id).title
 const next=id=>allDevelopments.meta.find(m=>m.changeId===id).nextLabel
 assert.equal(title('T17'),'Check storage limits')
 assert.equal(title('T21'),'Verify regression')
 assert.equal(next('CHG-004'),'Verify recovery')
 assert.equal(title('T39'),'Define payload')
 assert.equal(next('CHG-011'),'Confirm event contract')
 assert.equal(title('X01'),'Retire legacy import')
 assert.equal(overview.focus.taskId,'T07')
 assert.equal(overview.taskPeek.task.title,'Sync across devices')
})

test('D03-A-T02 scope retains the reopened attempt and resolves blockers from the task graph',()=>{
 const {roadmap:road,boardList:view}=demo({change:'CHG-001',task:'T07',attempt:'02'})
 sameSelection(road,view)
 assert.equal(view.summary.recordCount,10)
 assert.equal(view.summary.progress.percent,60)
 assert.equal(view.summary.remaining,4)
 assert.deepEqual(column(view,'In progress').ids,['T07'])
 assert.equal(item(view,'T07').label,'Reopened')
 assert.deepEqual(item(view,'T07').reopened,{kind:'attempt',id:'01'})
 assert.deepEqual(item(view,'T07').targetLabels,['Mobile'])
 assert.deepEqual(view.detail.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.strictEqual(view.detail,road.tasks.find(t=>t.id==='T07').destination)
 assert.deepEqual(column(view,'Blocked').ids,['T08'])
 assert.deepEqual(item(view,'T08').blockers,[{kind:'task',id:'T07'}])
 assert.equal(item(view,'T08').blockedReason,'Waiting for T07')
 assert.equal(selectBoardList(road,{task:'T07',attempt:'01'}).detail,null)
})

test('D03-A-T03 List includes ungrouped and cancelled records without fictional milestone progress',()=>{
 const {boardList:view}=demo({viewMode:'list'})
 assert.equal(view.mode,'list')
 for(const id of ['X01','T10']){
  const row=item(view,id)
  assert.equal(row.milestone,null)
  assert.equal(row.milestoneId,null)
  assert.equal(row.milestoneProgress,null)
  assert.equal(row.destination.params.task,id)
 }
 assert.equal(item(view,'X01').state,'Cancelled')
 assert.deepEqual(item(view,'X01').changeIds,[])
 assert.deepEqual(item(view,'T10').changeIds,['CHG-001'])
})

test('D03-A-T04 After and milestone progress retain full context when only a blocked successor is visible',()=>{
 const road=selectRoadmap(demo({change:'CHG-001'}).roadmap,{milestone:'M02',status:'blocked'})
 const view=selectBoardList(road,{viewMode:'list',task:'T08'})
 sameSelection(road,view)
 const row=item(view,'T08')
 assert.deepEqual(row.prerequisites,['T07'])
 assert.deepEqual(row.targetLabels,['Web','Mobile'])
 assert.equal(row.milestone,'Progress sync')
 assert.equal(row.milestoneProgress.done,3)
 assert.equal(row.milestoneProgress.total,5)
 assert.equal(view.summary.matched,1)
 assert.equal(view.summary.progress.total,10)
 assert.equal(view.detail.params.task,'T08')
 assert.equal(selectBoardList(road,{task:'T07'}).detail,null)
})

test('D03-A-T05 changing view preserves every filtered ID and both scope and ordering choices',()=>{
 for(const change of [undefined,'CHG-001']){
  const {roadmap}=demo({change})
  const before=structuredClone(roadmap)
  for(const filters of [{query:'T07'},{query:'After T07'},{status:'blocked'},{status:'review'},
   {ungrouped:true},{milestone:'M02',status:'done'},{sort:'name'},{sort:'most-open'}]){
   const road=selectRoadmap(roadmap,filters)
   const board=selectBoardList(road,{viewMode:'board'})
   const list=selectBoardList(road,{viewMode:'list'})
   sameSelection(road,board)
   sameSelection(road,list)
   assert.deepEqual(board.rows,list.rows)
   if(filters.sort)assert.deepEqual(list.rows.map(r=>r.task),road.selection.visibleIds)
   if(filters.query==='After T07')assert.deepEqual(list.rows.map(r=>r.task),change?['T08']:['T08','T15'])
  }
  assert.deepEqual(roadmap,before)
 }
})

test('D03-A-T06 long duplicate titles stay distinct; sorting retains numerical ID order and one destination per record',()=>{
 const name='Data import '.repeat(60).trim()
 const model=source([{id:'T10',name,status:'Done'},{id:'T2',name,status:'Selesai'}])
 const {roadmap}=developmentData(model,{mode:'static'})
 const view=selectBoardList(selectRoadmap(roadmap,{sort:'name'}),{viewMode:'list'})
 assert.deepEqual(view.rows.map(r=>r.task),['T2','T10'])
 assert.deepEqual(view.cards.map(c=>c.destination.params.task),['T2','T10'])
 assert.ok(roadmap.tasks.every(t=>t.title===name))
})

test('D03-A preserves reserved, custom and old statuses without creating an editable task or duplicating owners',()=>{
 const tasks=[{id:'one',name:'One',status:'Deferred by owner'},{id:'two',name:'Two',status:'Dibatalkan'},
  {id:'three',name:'Three',status:'Sedang dikerjakan'}]
 const model=source(tasks,[{id:'a',taskIds:['one','three']},{id:'b',taskIds:['one']}])
 const {roadmap,boardList:view}=developmentData(model,{task:'one',offline:true})
 sameSelection(roadmap,view)
 assert.deepEqual(column(view,'Deferred by owner').ids,['one'])
 assert.deepEqual(column(view,'Cancelled').ids,['two'])
 assert.deepEqual(column(view,'In progress').ids,['three'])
 assert.equal(item(view,'three').reopened,null)
 assert.deepEqual(item(view,'one').changeIds,['a','b'])
 assert.equal(view.detail,null)
 assert.equal(developmentData(model,{change:'b',task:'one'}).boardList.detail.params.change,'b')
 assert.equal(view.summary.progress.percent,null)
})

test('D03-A empty filters keep available columns and cannot select a hidden task; unknown sources stay unknown',()=>{
 const {roadmap}=demo()
 const empty=selectBoardList(selectRoadmap(roadmap,{ungrouped:true,status:'blocked'}),{task:'T08'})
 assert.equal(empty.detail,null)
 assert.ok(empty.columns.length&&empty.columns.every(c=>c.count===0))
 assert.equal(empty.availability.rows,'empty')
 assert.equal(empty.summary.recordCount,42)
 assert.equal(selectBoardList(roadmap,{task:'T08'}).detail.params.task,'T08')
 for(const model of [{},{studioDetails:{tasks:'later'}}]){
  const unknown=developmentData(model).boardList
  assert.equal(unknown.summary.matched,null)
  assert.ok(unknown.columns.every(c=>c.count===null))
 }
})

test('D03-A external dependencies do not add cards or widen the selected development',()=>{
 const model=source([{id:'A',status:'Planned'},{id:'B',status:'Planned',depends:['A']}],
  [{id:'owner',taskIds:['A']},{id:'child',taskIds:['B']}])
 const {boardList:view,roadmap}=developmentData(model,{change:'child',viewMode:'list',offline:true})
 sameSelection(roadmap,view)
 assert.deepEqual(view.selection.visibleIds,['B'])
 assert.deepEqual(item(view,'B').prerequisites,['A'])
 assert.equal(roadmap.edges[0].external,true)
 assert.equal(item(view,'B').destination.params.change,'child')
 assert.equal(item(view,'A'),undefined)
 assert.equal(selectBoardList(roadmap,{task:'A'}).detail,null)
})

test('D03-A a planned label never hides a missing prerequisite or a blocked task already in progress',()=>{
 const model=source([{id:'base',status:'Planned'},
  {id:'later',status:'Planned',deliveryLabel:'Planned',depends:['base']},
  {id:'started',status:'In progress',deliveryLabel:'Planned',depends:['base']},
  {id:'missing',status:'Planned',deliveryLabel:'Planned',depends:['unknown']}])
 const {roadmap,boardList:view}=developmentData(model)
 sameSelection(roadmap,view)
 assert.deepEqual(column(view,'Planned').ids,['base','later'])
 assert.deepEqual(column(view,'Blocked').ids,['started','missing'])
 assert.deepEqual(item(view,'later').blockers,[{kind:'task',id:'base'}])
 assert.ok(roadmap.tasks.filter(t=>t.id!=='base').every(t=>!t.available))
})

test('D03-A invalid modes preserve valid scope without defaulting to another view or to the full project',()=>{
 const {roadmap,boardList:view}=demo({viewMode:'other',change:'CHG-001'})
 assert.equal(view.mode,null)
 assert.equal(view.state,'unavailable')
 assert.equal(view.fallback.page,'roadmap')
 assert.deepEqual(view.fallback.params,{change:'CHG-001'})
 assert.deepEqual(view.rows,[])
 assert.equal(selectBoardList(roadmap,{viewMode:'list'}).summary.recordCount,10)
 assert.equal(demo({change:'missing',viewMode:'other'}).boardList.fallback,null)
})

test('D03-A one new snapshot moves a reopened task once and supersedes old readiness without modifying history',()=>{
 const model=developmentDemo()
 const before=developmentData(model,{mode:'demo'})
 model.content.revision='r19'
 model.tasks.find(t=>t.id==='T07').status='Done'
 const after=developmentData(model,{mode:'demo'})
 const view=after.boardList
 sameSelection(after.roadmap,view)
 assert.equal(item(before.boardList,'T07').label,'Reopened')
 assert.equal(item(view,'T07').state,'Done')
 assert.equal(item(view,'T07').reopened,null)
 assert.equal(item(view,'T08').label,'Ready')
 assert.equal(item(view,'T08').blockers.length,0)
 assert.equal(item(view,'T08').milestoneProgress.done,4)
 assert.equal(after.overview.focus.progress.done,7)
 assert.equal(after.allDevelopments.items[0].progress.done,7)
 assert.equal(after.roadmap.tasks.find(t=>t.id==='T07').attempts.length,2)
})
