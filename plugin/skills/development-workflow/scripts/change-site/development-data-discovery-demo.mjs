// Copy for the isolated Discovery illustration only. Requests, scope changes,
// review targets and actual task progress come from the shared demo model.
const operations={
 mobile:{contextLabel:'Operations / Incidents / Mobile sync',badge:'Investigation',
  interpretation:{problem:'The review cannot confirm where playback resumed on the phone.',
   current:'TC-2 has no Mobile capture. The device and build are unconfirmed.',
   goal:'Record the device, build and resume point. Attach the result to TC-2.'},
  scope:{summary:'Inspect the Mobile handoff for this learner and lesson only. No fix, deployment or incident escalation is authorized.'},
  evidence:{title:'TC-2 · Capture missing',summary:'Compare expected and observed positions before classification.'},
  question:{id:'device',owner:'Mobile reviewer',reason:'The second-device check needs a device and build.'}},
 privacy:{contextLabel:'Operations / Security / Public export',badge:'Audit preview',
  interpretation:{problem:'Public export fields need a redaction review before a conclusion can be drawn.',
   current:'The approved field list and masked preview are still needed.',
   goal:'Record allowed fields and confirm that restricted values are masked.'},
  scope:{summary:'Review public output only. Keep identifiers masked. Do not publish an export, change data or infer an incident.'},
  evidence:{title:'Redaction · Review required',summary:'No confirmed disclosure. Use masked evidence only.'},
  question:{id:'fields',owner:'Privacy reviewer',reason:'Compare a masked sample against the approved field list.'}},
 access:{contextLabel:'Operations / Security / Role permissions',badge:'Audit preview',
  interpretation:{summary:'Compare what each role should see with its recorded allowed and denied outcomes.',
   problem:'Expected permissions need to be reconciled with observed access.',
   current:'The role matrix and per-role observations have not been paired.',
   goal:'Link the role matrix to evidence and escalate confirmed differences only.'},
  scope:{summary:'Inspect roles and access boundaries. No permission changes, account actions or automatic escalation are authorized.'},
  evidence:{title:'Roles · Evidence pending',summary:'Capture both allowed and denied outcomes for each role.'},
  question:{id:'roles',owner:'Access reviewer',reason:'The comparison needs the approved role matrix.'}}
}

export function demoDiscovery(work,request,path){
 if(!work){
  const id=request?.request?.id
  if(!Object.hasOwn(operations,id))return {}
  const row=operations[id]
  return {...row,questions:[{...row.question,text:request.decision.question,material:true}]}
 }
 if(work.id==='CHG-001')return {
  original:path.requestExcerpt,contextLabel:'Learner request / Web + Mobile',badge:'Recorded work',
  interpretation:{summary:'Keep the saved position for the same signed-in learner when switching devices.',
   problem:'Learners can lose their place when switching from a laptop to a phone.',
   current:'Web passed on retry. Mobile still needs a current device capture.',
   goal:'Resume the same lesson at the last saved second on another device.',
   assumptions:['The learner is signed in to the same account.']},
  scope:{included:['Lesson player','Progress API','Account boundaries'],excluded:['Guest history','Offline conflict resolution'],
   summary:'Include the lesson player, Progress API and account boundaries. Exclude guest history and offline conflict resolution.'},
  questions:[{id:'build',text:'Which Mobile build should be used for the second-device check?',
   owner:'Mobile reviewer',reason:'The current build is needed to verify AC-2 on a second device.',material:true,
   options:['Use the current review build','Choose another build']}],
  evidence:{title:'AC-2 · Mobile proof pending',summary:'Review the capture before closing the outcome.'}
 }
 if(work.id==='CHG-004')return {
  contextLabel:'INC-01 / Web',badge:'Recorded work',origin:{kind:'incident',id:'INC-01'},
  interpretation:{problem:'Playback repeats after resuming a lesson.',current:'Web retest passed. The cause is still under review.',
   goal:'Resume playback once at the recorded position.'},
  reproduction:{platformId:'web',expected:'Resume once at the saved position.',
   observed:'The previous passage played again.',steps:['Pause a lesson in the Web player.','Interrupt the session.','Reopen the same lesson.']},
  evidence:{title:'Web retest · Review required',summary:'The retest does not establish the root cause.'}
 }
 return {}
}
