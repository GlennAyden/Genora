import {implementationSession} from './development-data-implementation-demo.mjs'

// Only the proposal is illustrated. D03 owns task membership, status and order.
export function planningExample(ctx,work,grouped){
 if(ctx.snapshot.mode!=='demo'||ctx.input.id!=='development-demo'||work.id!=='CHG-001')return null
 const stage=implementationSession(ctx,work)?.selection.stage
 const reopened=stage==='reopened'
 const reviewed=stage==='confirmed'
 const awaiting=stage==='retested'||stage==='review'
 const definitions=[
  ['M01','Define the learner and lesson boundaries.','Confirm the request and account scope.','Review access rules and the saved position.'],
  ['M02','Synchronize the saved position across devices.','Complete scope and access.','Verify the Mobile handoff before restoring progress.'],
  ['M03','Check playback on the second device.','Restore progress after the handoff passes.','Verify the saved second on Mobile.']]
 const phases=definitions.map(([milestoneId,goal,entry,exit],i)=>{
  const group=grouped.find(g=>g.id===milestoneId)
  return {id:'PH'+(i+1),name:group?.name,order:i+1,milestones:[milestoneId],
   taskIds:group?.taskIds??[],goal,entry,exit}
 })
 return {revision:'R1',state:'AI proposal',phases,
  summary:'Save progress on a laptop and resume at the same second on a phone.',
  suggestedAfter:{T10:['T03']},chain:['T06','T07','T08'],
  blockerShort:reopened?'T07 needs new Mobile evidence':awaiting?'T07 awaits confirmation':'T07 reopened after Mobile failed',
  blockerReason:reopened?'T07 reopened on r19. The r18 result is historical. No matching Mobile result is recorded.':
   awaiting?'The r18 Mobile retest passed. Confirm the task review before starting T08.':
   'T07 reopened after the phone resumed too early.',
  workstreams:[
   {kind:'start',title:'Start conditions',taskIds:['T07','T08'],applies:true,
    summary:reviewed?'T08 is ready':awaiting?'Confirm T07 first':reopened?'Verify r19 first':'T07 must pass first',
    reason:reviewed?'The T07 review is complete.':awaiting?'The retest does not confirm task completion.':
     reopened?'Collect matching Mobile evidence for r19 before reviewing T07.':
     'Complete the repair and check Mobile evidence for AC-2 before starting T08.'},
   {kind:'integration',title:'Integration',summary:'Web → API → Mobile',taskIds:['T04','T05','T06','T07','T08'],applies:true,
    refs:[{kind:'endpoint',id:'API-PROG'},{kind:'entity',id:'DATA-PROG'}],
    reason:'Save and read seconds for the same learner and lesson through the Progress API.'},
   {kind:'migration',title:'Migration',summary:'No schema change',applies:false,
    reason:'The contract still uses seconds. Review migration if the unit or device key changes.'},
   {kind:'testing',title:'Test plan',summary:'TC-1 to TC-3 · Web + Mobile',caseIds:['TC-1','TC-2','TC-3'],
    taskIds:['T05','T07','T10'],applies:true,reason:'Check position, synchronization and account isolation.'},
   {kind:'recovery',title:'Recovery',summary:'Mobile fallback unconfirmed',applies:true,
    reason:'Confirm a fallback build before relying on recovery on Mobile.'}
  ],
  diff:{baseRevision:'R1',candidateRevision:'R2',added:[{kind:'case',id:'TC-4'}],removed:[],changed:[],
   testSummary:'TC-1 to TC-4 · Web + Mobile',retest:[{kind:'case',id:'TC-4'}],reason:'Check saved progress after the connection returns.'}}
}
