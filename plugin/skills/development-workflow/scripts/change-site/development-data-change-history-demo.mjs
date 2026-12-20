import {intent,ref} from './development-data-context.mjs'
import {check} from './development-data-planning-checks.mjs'

// Historical examples are narrative references, never appended to the test ledger.
const learning=[
 ['H01','Resume on another device','Discovery','User request','activity','Resume the lesson on the phone at the second saved on the laptop.','discovery','User'],
 ['H02','Match the existing change','Discovery','AI activity','activity','Continue CHG-001 without duplicating the request.','discovery','AI'],
 ['H03','Keep progress account-specific','Requirements','Agreed scope','decisions','A learner must sign in to keep progress separate from other accounts.','requirements','User'],
 ['H03a','Exclude guest history','Scope example','Rejected','decisions','Do not merge guest history into an account.','discovery','User'],
 ['H03b','Defer offline conflict handling','Scope example','Deferred','decisions','Resolve offline conflicts separately from this change.','discovery','User'],
 ['H04','Trace the progress API','Impact analysis','Dependency','activity','Lesson player → Progress API → lesson_progress. Check the unverified links.','impact-analysis'],
 ['H05','Save the pause point','Design','AI proposal','decisions','Keep the pause point before changing devices. The visual proposal is pending.','design','AI','E01'],
 ['H06','Add a two-device check','Planning','Plan revision','activity','Review the added test with both devices. Recorded progress stays at 6/10.','planning',null,'P2'],
 ['H07','Phone resumed too early','Run 01','Sample failure','evidence','SYNC-02 · Laptop 02:14 · Phone 01:48. Playback resumed 26 seconds early.','implementation',null,'r17','01'],
 ['H08','Prefer the newer revision','T07','AI repair','activity','Read the latest saved revision before resuming playback.','implementation','AI','r18','02'],
 ['H09','Resume matched on retest','Run 02','Sample pass','evidence','SYNC-02 · Laptop 02:14 · Phone 02:14. This sample does not change the current assessment.','implementation',null,'r18','02'],
 ['H10','Two checks remain open','Validation','Evidence','evidence','The baseline needs Mobile evidence for AC-2 and a Web test for AC-101.','final-validation',null,'423135071f66bc73'],
 ['H11','Which Mobile build?','Discovery','Open question','notes','Which Mobile build should be used to repeat the check?','discovery'],
 ['H12','Review release boundaries','Handoff','Context','evidence','Review the scope before passing work to another session. No release is authorized.','completion-handoff'],
 ['N01','Keep Mobile evidence open','Decision note','Draft','notes','The latest Mobile capture is missing. Record the reason for keeping the check open.','final-validation',null,'v1']
]
const filters=[
 ['F01','Filter courses by subject and level','Request','User request','activity','Review filtering in the course catalog.','discovery','User'],
 ['F02','Check the course catalog','Scope','Dependency','activity','The catalog determines which subjects and levels are available.','impact-analysis'],
 ['F03','Confirm the filter scope','Design','Blocked','notes','The request includes subject and level. The catalog determines which choices are available.','design-decision']
]

function comparison(kind,change){
 const part=(kind,id,title,revision,summary,destination)=>({kind,id,title,revision,summary,destination})
 const task=(id,revision,summary)=>({...part('attempt',revision,'T07 · '+id,revision,summary,
  intent('task-detail',{change,task:'T07',attempt:id})),taskId:'T07',attemptId:id})
 const base={kind,example:true,unknown:[],changed:[],status:'Simulation'}
 if(kind==='design')return {...base,status:'Pending',
  before:part('design','A','Archive A','53:7436','Lesson player · Desktop · Default',intent('design',{change})),
  planned:part('proposal','E01','Save a checkpoint','E01','Preserve the pause point before changing devices.',intent('design-decision',{change})),
  actual:null,changed:[ref('proposal','E01')],unknown:[check('actual','An approved implementation comparison is unavailable.')]}
 if(kind==='plan')return {...base,before:part('plan','P1','Original plan','P1','Review saved progress.'),
  planned:part('plan','P2','Two-device check','P2','Add a two-device check.',intent('planning',{change})),
  actual:null,changed:[ref('plan','P2')],unknown:[check('plan','A plan revision is not an execution result.')]}
 return {...base,before:task('01','r17','Phone 01:48 · Laptop 02:14'),
  planned:part('task','T07','Sync across devices','r18','Prefer the newest saved revision.',intent('implementation',{change,task:'T07',attempt:'02'})),
  actual:task('02','r18','Phone 02:14 · Laptop 02:14'),changed:[ref('task','T07')],
  unknown:[check('simulation','The sample retest does not replace the current validation result.')]}
}

const order={
 timeline:['H10','H09','H08','H07','H06','H05','H04','H03','H02','H01'],
 decisions:['H03','H03a','H03b','H05','H11'],activity:['H02','H04','H06','H08'],
 evidence:['H10','H09','H07','H11','H12'],notes:['N01','H03','H11']
}
export function exampleHistory(work,road,denied){
 const change=work.id
 const definitions=change==='CHG-001'?learning:filters
 const relatedTask=road.tasks.find(t=>t.id===(change==='CHG-001'?'T07':'T12'))
 const rows=[]
 for(const [id,title,stage,label,category,summary,page,actorKind=null,revision=null,attempt=null] of definitions){
  if(denied&&['H07','H08','H09','H10'].includes(id))continue
  const taskId=attempt||id==='F03'?relatedTask?.id??null:null
  const attemptId=taskId&&relatedTask.attempts.some(a=>a.id===attempt)?attempt:null
  const task=taskId&&(!attempt||attemptId)?intent('task-detail',{change,task:taskId,attempt:attemptId}):null
  const kind=id==='H05'?'design':id==='H06'?'plan':attempt?'attempts':null
  const positions=definitions===learning?Object.fromEntries(Object.entries(order)
   .filter(([,ids])=>ids.includes(id)).map(([key,ids])=>[key,ids.indexOf(id)])):null
  const meta=id==='F03'?'Design · T12':stage+(revision&&!['H10','N01'].includes(id)?' · '+revision:'')
  const reason=id==='H03'?'Guest history stays outside this change. Offline conflicts are deferred.':
   id==='F03'?'The scope needs confirmation. This change is blocked at one of four tasks.':null
  const status=id==='H05'?'Pending':id==='H03'?'Accepted':label
  const detailTitle=({H03:'Keep progress private',H06:'Add a device check',N01:'Keep AC-2 open',F03:'Which filters apply?'})[id]??title
  const detail=id==='H03'?'Restore progress for the same account and lesson.':summary
  const entry=ref(id==='N01'?'note':'event',id)
  rows.push({id,key:entry.kind+':'+id,ref:entry,changeId:change,category,detailTitle,detail,positions,
   categories:positions?Object.keys(positions):id==='F03'?['timeline','decisions','notes']:['timeline',category],
   title,stage,label,status,revision,actorKind,at:null,meta,summary,reason,example:true,source:[],
   related:taskId?[ref('task',taskId)]:[],taskId,attemptId,task,comparison:kind?comparison(kind,change):null,
   destination:intent(page,{change,task:page==='implementation'?taskId:null,attempt:attemptId})})
 }
 return rows
}
