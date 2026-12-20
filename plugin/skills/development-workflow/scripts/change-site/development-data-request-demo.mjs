// Input examples for the isolated Development demo. All values describe a
// proposal. None of these requests is a task, an authorization or a live run.
const requestText='I want to resume a lesson on my phone at the exact second I left my laptop.'
const stages=['Discovery','Requirements','Impact','Design','Planning','Implementation','Validation','Handoff']
const progressScope=['Lesson player','Saved playback position','Same learner and lesson']
const ref=(kind,id)=>({kind,id})

const samples=[
 ['02','Student portal','New Project','Start a student portal for our courses.','This introduces a separate product.',
  ['Goal','Requirements','Impact','Design','Planning','Implementation','Validation','Handoff']],
 ['03','Progress details','Enhancement','Show more detail on the existing progress page.','The progress feature already exists.',
  ['Existing feature','Added needs','Impact','Planning','Design update','Implementation','Regression','Outcome']],
 ['04','Repeat playback','Bug Fix','Fix the repeated playback after resume.','A reported failure needs reproduction and regression coverage.',
  ['Reproduce','Diagnosis','Impact','Fix','Regression','Verification','Closure']],
 ['05','Course catalog','Redesign','Redesign the course catalog.','The layout needs a new visual direction.',
  ['Reference','Impact','Alternatives','Decision','Prototype','Implementation','Validation']],
 ['06','Player controls','UI Adjustment','Adjust the spacing between player controls.','A small edit can use the existing reference.',
  ['Reference','Direct revision','Implementation','Visual & behavior tests']],
 ['07','Progress events','Integration','Connect progress events to another service.','The consumer and producer share an event contract.',
  ['Trigger','Contract','Impact','Planning','Implementation','Service checks']],
 ['08','Shared controls','Refactoring','Share the player controls without changing their behavior.','The change affects internal structure and compatibility.',
  ['Impact','Planning','Implementation','Compatibility','Regression','Outcome']],
 ['09','Resume endpoint','API / Backend','Expose the saved position through an endpoint.','The request concerns a service contract.',
  ['Requirements','Contract','Planning','Implementation','Integration tests']],
 ['10','Progress history','Database','Keep a history of saved positions.','Stored data may need migration and recovery.',
  ['Baseline','Dependencies','Migration & rollback','Data change','Integrity check']],
 ['11','Learner guide','Documentation','Update the learner guide for playback.','The requested output is a document.',
  ['Objective','Source documents','Writing','Review']]
]

export function demoRequests(){
 const resume={
  draftId:'DEMO-S01',title:'Resume across devices',kind:'New Feature',goal:'Resume at the saved position on another device.',
  scope:progressScope,excluded:['Guest history'],assumptions:['The learner uses the same account.'],
  targetIds:['web','mobile'],reasons:['This example starts without CHG-001. Cross-device resume is a new capability.'],
  proposedStages:stages,proposedTasks:['Define the resume position and tolerance','Link lesson progress to the same learner',
   'Verify the handoff on a second device']
 }
 return [
  {id:'new',label:'New request',detail:'No matching record',intent:'new',summary:requestText,draft:resume,
   correction:{scope:['Lesson player','Online sessions only'],excluded:['Guest history','Offline sync'],
    reasons:['Review the API contract and mobile evidence for connected sessions.'],
    removed:[ref('scope','offline')],added:[ref('scope','online-only')],recheck:[ref('endpoint','API-PROG'),ref('case','TC-2')],
    revisit:['impact-analysis','final-validation']}},
  {id:'follow-up',label:'Follow-up',detail:'Same request · CHG-001',intent:'follow-up',summary:requestText,
   matches:[{workId:'CHG-001',confirmed:true,reason:'The learner, lesson and saved progress are already in scope.'}],
   draft:{...resume,draftId:null,title:'Continue learning',changeId:'CHG-001',kind:'Follow-up',
    reasons:['Continue the existing development. Its task and evidence history stay attached.'],
    proposedTasks:[],proposedStages:[]},
   correction:{scope:['Lesson player','Review Mobile only'],excluded:['Changes to the Web implementation'],targetIds:['mobile'],proposedStages:stages,
    reasons:['Keep the Web result in history. Recheck the mobile capture.'],removed:[ref('target','web')],
    recheck:[ref('task','T07'),ref('case','TC-2')],revisit:['implementation','final-validation']}},
  {id:'saved',label:'Saved courses',detail:'One open question',intent:'clarification',summary:'I want a list of saved courses.',
   draft:{draftId:'DEMO-D01',title:'Saved courses',kind:'New Feature',scope:['Save and revisit courses'],
    goal:'Return to selected courses later.',reasons:['Visibility determines whether invitations and access checks are needed.']},
   question:'Should the list be private or shared?',options:['Private','Shared','Decide later'],
   answers:{private:{scope:['Private list'],excluded:['Invitations'],proposedStages:['Discovery','Requirements','Planning'],
     proposedTasks:['Save courses for the signed-in learner']},
    shared:{scope:['Shared list','Invitation permissions'],proposedStages:['Discovery','Requirements','Impact','Planning'],
     proposedTasks:['Define invitation roles','Review access boundaries']}}},
  {id:'discussion',label:'Discussion',detail:'No action requested',intent:'discussion',
   summary:'Would it be possible to resume on another device?'},
  {id:'mobile',label:'Mobile capture',detail:'REV-02 · TC-2',intent:'investigation',
   summary:'Investigate missing Mobile capture.',question:'Which device and build were used for TC-2?',
   origin:{area:'Operations',ref:ref('incident','REV-02'),related:[ref('case','TC-2')],target:{platformId:'mobile'}},
   draft:{title:'Mobile capture',kind:'Investigation',targetIds:['mobile'],goal:'Record the device, build and resume point for TC-2.',
    scope:['Mobile handoff for this learner and lesson'],excluded:['Code changes','Deployment','Incident escalation'],
    reasons:['Verify TC-2 on a second device. A missing capture does not establish a playback bug.']}},
  {id:'privacy',label:'Public export',detail:'Privacy review',intent:'audit',
   summary:'Check redaction of public export fields.',question:'Which approved field list applies to the public export?',
   origin:{area:'Operations',ref:ref('control','Privacy'),section:'Privacy',target:{targetId:'Privacy',name:'Public export'}},
   draft:{title:'Public export review',kind:'Audit',goal:'Confirm that restricted values are masked.',
    scope:['Approved fields','Masked sample'],excluded:['Publishing an export','Changing data'],
    reasons:['Compare a masked sample against the approved field list. No disclosure has been confirmed.']}},
  {id:'access',label:'Role permissions',detail:'Access review',intent:'audit',
   summary:'Review differences between intended roles and observed access.',question:'Which role matrix is the approved reference for this review?',
   origin:{area:'Operations',ref:ref('control','Access'),section:'Access control',target:{targetId:'Access',name:'Role permissions'}},
   draft:{title:'Role permissions',kind:'Audit',goal:'Link expected role permissions to observed outcomes.',
    scope:['Role matrix','Allowed and denied outcomes'],excluded:['Changing permissions','Account actions'],
    reasons:['Compare each role with the recorded allowed and denied outcomes.']}},
  {id:'audit',label:'Access rules',detail:'Inspect only',intent:'audit',summary:'Review the access rules without changing them.',
   draft:{draftId:'SAMPLE-12',title:'Access review',kind:'Audit',scope:['Review the recorded access rules'],excluded:['Implementation'],
    proposedStages:['Scope','Read-only inspection','Findings','Review'],reasons:['The request authorizes a review only.']}},
  {id:'ambiguous',label:'Possible matches',detail:'Two candidates',intent:'follow-up',summary:'Check playback progress.',
   question:'Which playback change does this request concern?',
   matches:[{workId:'CHG-001',reason:'Covers progress across devices.'},{workId:'CHG-004',reason:'Covers playback recovery.'}]},
  ...samples.map(([number,title,kind,summary,reason,proposedStages])=>({
   id:'sample-'+number,label:title,detail:kind,intent:'new',summary,
   draft:{draftId:'SAMPLE-'+number,title,kind,goal:summary,reasons:[reason],proposedStages}
  }))
 ]
}
