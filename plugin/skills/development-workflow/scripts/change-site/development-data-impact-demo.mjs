// These display IDs and paths describe the isolated illustration only. No
// entries are inserted into a project's registry, schema or code inventory.
export function impactExample(ctx,work){
 if(ctx.snapshot.mode!=='demo'||ctx.input.id!=='development-demo'||work.id!=='CHG-001')return null
 const both=['web','mobile']
 const nodes=[
  ['FEAT-001','feature','Lesson player','Feature Passport',both],
  ['SCR-LP','screen','Lesson player','Pause & resume',both],
  ['API-PROG','api','Progress API','PUT /progress/:lessonId',both],
  ['DATA-LP','table','lesson_progress','seconds · updated_at',both],
  ['TC-2','test','Sync across devices','TC-2 · Integration',['mobile']],
  ['TC-1','test','Resume position','TC-1 · Functional',['web']],
  ['REL-07','field','device_id','Planned schema only',both,'proposed'],
  ['GAP-08','gap','Offline queue','No linked record',['mobile'],'unknown']
 ].map(([id,kind,label,summary,targetIds,confidence='recorded'])=>({id,kind,label,summary,targetIds,confidence,
  origin:'demo',sourceId:id==='DATA-LP'?'DATA-PROG':id}))
 const edges=[
  ['FEAT-001','SCR-LP','screen','Player screen'],
  ['SCR-LP','API-PROG','save','Save progress'],
  ['API-PROG','DATA-LP','data','Mapped storage'],
  ['DATA-LP','TC-2','coverage','Checks saved position','recorded','mobile'],
  ['DATA-LP','TC-1','coverage','Checks saved position','recorded','web'],
  ['DATA-LP','REL-07','proposal','Proposed','proposed'],
  ['SCR-LP','GAP-08','gap','Unconfirmed','unknown']
 ].map(([from,to,kind,label,confidence='recorded',platformId])=>({from,to,kind,label,confidence,platformId,origin:'demo'}))
 return {nodes,edges,roots:['FEAT-001'],summary:'Save a lesson on a laptop and resume at the same second on a phone.',
  assumptions:['The same learner switches devices.','The proposed field has not been migrated.',
   'No live test or code scan was run.'],
  notes:['The saved position is documented for each learner and lesson.',
   'Test coverage does not establish SQL execution.','No evidence confirms a working offline queue.']}
}
