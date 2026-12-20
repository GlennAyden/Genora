// Standalone illustration for Settings → Developer Tools. No project is used as a seed.
import {addRequirementsExample} from './development-data-requirements-demo.mjs'
const catalog=[
 ['Continue learning','In progress','Implementation',10,6,'Feature','High','web mobile','Sync across devices'],
 ['Course filters','Blocked','Design decision',4,1,'Design','High','web','Review filter options','Design'],
 ['Offline lessons','Planned','Planning',4,0,'Feature','High','mobile','Define offline scope'],
 ['Playback recovery','Needs review','Verification',3,3,'Bug fix','High','web','Verify recovery','Review'],
 ['Access review','In review','Findings',3,1,'Audit','Medium','web','Check denied access','Audit'],
 ['Student onboarding','Planned','Discovery',3,0,'New project','Medium','web mobile','Confirm audience'],
 ['Course browser','Planned','Design',3,0,'Redesign','Medium','web mobile','Map course states'],
 ['Lesson controls','Planned','Design',2,0,'UI adjustment','Low','mobile','Adjust controls','UI revision'],
 ['Shared player module','Planned','Impact analysis',3,0,'Refactor','Medium','web mobile','Map consumers','Engineering'],
 ['Learner guide','Planned','Requirements',3,0,'Documentation','Low','web','Review sources','Documentation'],
 ['Progress webhook','Planned','Requirements',3,0,'API only','Medium','','Confirm event contract','API']
]
// Board and List name the task. The register's next action has its own caption in catalog.
const taskNames=['Map lesson states','Define return behavior','Specify account boundaries','Connect storage',
 'Save lesson position','Handle expired sessions','Sync across devices','Restore progress','Test mobile playback','Verify account isolation',
 'Map course fields','Review filter options','Connect course search','Test combinations',
 'Define offline scope','Prepare local cache','Check storage limits','Test recovery',
 'Reproduce interruption','Fix player state','Verify regression',
 'Review access rules','Check denied access','Record findings',
 'Confirm audience','Define first release','Review onboarding',
 'Map course states','Choose a reference','Verify the prototype',
 'Adjust controls','Compare touch states',
 'Map consumers','Move shared logic','Run regression checks',
 'Review source','Update guide','Review changes',
 'Define payload','Connect handler','Verify delivery']
const milestoneTitles=['Scope & access','Progress sync','Playback validation','Subject selection','Offline capability',
 'Recover playback','Account permissions','First visit','Catalog refresh','Touch controls','Player refactor','Guide revision','Progress events']
const taskTargets=['Web + Mobile','Web + Mobile','API','Data','Web','Web','Mobile','Web + Mobile','Mobile','Web + Mobile']
const prerequisites={T02:['T01'],T03:['T02'],T04:['T03'],T05:['T04'],T06:['T05'],T07:['T06'],T08:['T07'],
 T09:['T08'],T12:['T11'],T13:['T12'],T14:['T13'],T15:['T07'],T16:['T15'],T23:['T22']}
const deliveryLabels={T09:'Planned',T12:'Decision',T13:'Planned',T14:'Planned',T16:'Planned',T23:'In review'}
export function developmentDemo(){
 const tasks=[]
 const items=catalog.map(([title,status,stage,size,done,type,priority,targets,nextLabel,stageLabel],index)=>{
  const id='CHG-'+String(index+1).padStart(3,'0')
  const taskIds=Array.from({length:size},(_,i)=>{
   const key='T'+String(tasks.length+1).padStart(2,'0')
   const number=index?index+3:i<3?1:i<8?2:i===8?3:0
   const milestoneTitle=milestoneTitles[number-1]??null
   // D01 uses the short delivery label. D03 shows the recorded milestone title.
   const milestone=number===2?'Cross-device resume':milestoneTitle
   const milestoneStage=index?stage:number===1?'Requirements':number===3?'Final validation':'Implementation'
   tasks.push({id:key,name:taskNames[tasks.length],milestone,milestoneTitle,milestoneStage,
    milestoneId:number?'M'+String(number).padStart(2,'0'):null,
    targetLabel:key==='T23'?'API':index?null:taskTargets[i],deliveryLabel:deliveryLabels[key],
    platformIds:index?[]:taskTargets[i].split(' + ').filter(t=>t==='Web'||t==='Mobile').map(t=>t.toLowerCase()),
    status:i<done?'Done':key==='T07'?'In progress':'Planned',
    depends:[...(prerequisites[key]||[])]})
   return key
  })
  return {id,title,status,stage,type,priority,nextLabel,stageLabel,taskIds,directIds:[...taskIds],
   scope:{tasks:[...taskIds]},targetIds:targets?targets.split(' '):[],serviceIds:targets?[]:['backend']}
 })
 tasks.push({id:'X01',name:'Retire legacy import',status:'Cancelled'})
 Object.assign(items[0],{goal:'Resume a lesson across devices.',requestExcerpt:'Resume my lesson on my phone where I left off.',
  planReason:'Attempt 1 failed on Mobile. T07 reopened. Progress returned from 7/10 to 6/10.',
  activeTaskId:'T07',followUp:true,events:['EV-01'],dependencies:[{kind:'endpoint',id:'API-PROG',reason:'Save and restore'}]})
 Object.assign(items[1],{decisionOwner:'Product owner',decisionRequired:true,blockReason:'Choose the first set of filters.'})
 Object.assign(items[3],{goal:'Restore playback after an interruption.',reason:'The tasks are complete. Recovery still needs verification.'})
 Object.assign(tasks.find(t=>t.id==='T07'),{caseIds:['TC-2'],criterionIds:['AC-2'],activeAttemptId:'02',activeStepId:'S3',reopened:true,reopenedByAttemptId:'01',
  goal:'Resume on the phone at the second saved on the laptop.',
  relatedIds:['API-PROG','DATA-PROG','PLAYER-MOBILE','TC-2'],
  steps:[{id:'S1',name:'Update API contract',status:'Done',result:'The response includes position and revision.',sourceId:'API-PROG'},
   {id:'S2',name:'Update database mapping',status:'Done',result:'Revision and time are stored together.',sourceId:'DATA-PROG'},
   {id:'S3',name:'Connect mobile client',status:'In progress',repair:true,note:'Read the latest saved revision before resuming.',sourceId:'PLAYER-MOBILE'},
   {id:'S4',name:'Finalize synchronization',status:'Pending',note:'Finish the Mobile repair and verify AC-2 first.',sourceId:'TC-2'}],
  reproduction:{caseId:'TC-2',criterionId:'AC-2',platformId:'mobile',label:'Test SYNC-02',
   instructions:'Pause on the laptop at 02:14. Open the same lesson on the phone and compare the saved position.'},
  attempts:[{id:'01',taskId:'T07',revision:'r17',at:'2026-12-20T09:00:00+07:00',status:'Failed',
   cause:'01:48 instead of 02:14',summary:'The phone resumed from an earlier position.'},
   {id:'02',taskId:'T07',priorId:'01',revision:'r18',at:'2026-12-20T09:30:00+07:00',status:'Retest',
    repair:'Read the latest saved revision on Mobile.',summary:'Retest pending'}]})
 const at='2026-12-20T09:46:00+07:00'
 return addRequirementsExample({id:'development-demo',title:'Ruang Belajar',updatedAt:'2026-12-20T10:00:00+07:00',
  targets:[{id:'web',name:'Web',platform:'Web'},{id:'mobile',name:'Mobile',platform:'Mobile'}],
  tasks,events:[{id:'EV-01',name:'Continue the existing development',changeId:'CHG-001',followUp:true,at:'2026-12-20T08:00:00+07:00'}],
  services:[{id:'backend',name:'API'}],endpoints:[{id:'API-PROG',name:'Progress API',method:'PUT',path:'/progress/:lessonId'}],
  entities:[{id:'DATA-PROG',name:'Progress data',summary:'lesson_progress · revision and time'}],
  implementations:[{id:'PLAYER-MOBILE',name:'Lesson player',platformId:'mobile',summary:'Mobile · resume function'}],
  criteria:[{id:'AC-2',text:'Sync across devices'}],
  cases:[{id:'TC-1',name:'Resume saved position',targetId:'API-PROG',kind:'integration'},
   {id:'TC-2',name:'Mobile resume',linkTitle:'Test record',summary:'AC-2 · Resume on a second device',
    targetId:'API-PROG',criterionIds:['AC-2'],kind:'integration'}],
  runs:[{id:'WEB-RETEST',name:'Web retest passed',caseId:'TC-1',at,platformId:'web',device:'Desktop',
   environment:'Demo',revision:'r18',result:'passed',evidenceIds:['WEB-PROOF']},
   {id:'MOBILE-FIRST',taskId:'T07',attemptId:'01',caseId:'TC-2',at:'2026-12-20T09:12:00+07:00',platformId:'mobile',
    device:'Phone',environment:'Demo',revision:'r17',result:'failed',evidenceIds:['MOBILE-FIRST-PROOF']}],
  evidence:[{id:'WEB-PROOF',name:'Web retest',targetId:'API-PROG',revision:'r18',platformId:'web',device:'Desktop',environment:'Demo',at,kind:'integration'},
   {id:'MOBILE-FIRST-PROOF',name:'Initial Mobile failure',targetId:'API-PROG',revision:'r17',platformId:'mobile',
    device:'Phone',environment:'Demo',at:'2026-12-20T09:12:00+07:00',kind:'integration'}],
  content:{revision:'r18',changePages:{items},health:{groups:[]},evidenceState:{'WEB-PROOF':'Valid','MOBILE-FIRST-PROOF':'Stale'},
   environmentResults:[{platformId:'mobile',caseId:'TC-2',required:true,result:'untested',device:'Phone',revision:'r18'}],
   testing:{caseInfo:{'TC-1':{status:'Lulus'},'TC-2':{status:'Belum diuji'}}},
   development:{focus:{changeId:'CHG-001',taskId:'T07',attemptId:'02'},attention:[
    {id:'CHG-002',kind:'change',changeId:'CHG-002',reason:'Decision needed',impact:'Choose the first set of filters.'},
    {id:'AC-2',kind:'criterion',changeId:'CHG-001',platformId:'mobile',title:'Mobile resume · AC-2',reason:'Evidence missing',impact:'A device capture is still needed.'},
    {id:'CHG-004',kind:'change',changeId:'CHG-004',reason:'Needs review',impact:'Review the playback result.'},
    {id:'CHG-005',kind:'change',changeId:'CHG-005',reason:'In review',impact:'Review access findings.'}
   ]}}})
}

// Examples have no routable project identity. Entering a tab does not add an item.
export function developmentExamples(model,mode){
 if(mode!=='demo'||model.id!=='development-demo')return []
 return [
  ['DEMO-D01','Saved courses','Draft','Discovery','Feature','Clarify the scope before planning.'],
  ['DEMO-C01','Caption preferences','Completed','Completion & handoff','UI adjustment','Final evidence reviewed in this example.'],
  ['DEMO-X01','Retired shortcut','Cancelled','Planning','UI adjustment','The request was withdrawn before implementation.']
 ].map(([id,title,status,stage,kind,reason])=>({
  work:{id,title,status,stage,kind,bucket:status.toLowerCase(),targets:[],source:[],taskIds:[],eventIds:[],
   progress:status==='Completed'?{done:3,total:3,unknown:0,cancelled:0,percent:100}:null,progressBasis:'example',destination:null},
  meta:{changeId:id,reason,goal:null,stageLabel:stage,origin:null,priority:null,version:null,scale:null,
   dependsOn:[],serviceNames:[],followUp:false,next:null,nextLabel:null,history:null,historyCount:null,roadmap:null}
 }))
}
