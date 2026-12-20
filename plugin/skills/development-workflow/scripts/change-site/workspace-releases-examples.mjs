// Only synthetic states shown inside the Releases example dialog.
// Never merge these records with the project, history or readiness projection.
export const cases=[
 ['No release history','Project without a release record','empty'],
 ['One version','First candidate with no previous version','first'],
 ['Three targets','Web, Android and iOS reviewed separately','coverage'],
 ['Ready for decision','Required checks satisfied, owner decision pending','ready'],
 ['Owner decisions','Approved, changes requested, rejected or expired','Approved'],
 ['Evidence mismatch','Stale or incompatible proof','mismatch'],
 ['Build and rollout failures','Failed build, partial delivery and failed rollout','build'],
 ['Recovery outcomes','Successful or unsuccessful recovery','restore']
]

const home=[['All examples','menu'],['Demo overview','overview'],['Close','close']]
export const examples={
 menu:{title:'Release scenarios',caption:'Overview　 /　 Examples only',cards:cases,
  footer:[['Candidate record','summary'],['View history','history'],['Close','close']]},
 empty:{title:'No releases yet',description:'When the first structured release is available, its version, targets and source will appear here.',
  metrics:[['Versions','0'],['Builds','0'],['Verification','Not assessed']],
  cards:[['Existing project?','Review older documents before mapping a record.','legacy'],['New development','Check the handoff and identify the candidate.','handoff']],footer:home},
 first:{title:'First version　 /　 v1.0.0',description:'There is no earlier version to compare or restore. A recovery procedure is still required.',
  metrics:[['Timeline','1 candidate'],['Compare','Unavailable'],['Fallback','No prior version']],
  cards:[['First release','Check target, artifact identity and required proof.','criteria'],['Restore plan','Define a backup and a safe first deployment path.','recovery']],footer:home},
 coverage:{title:'Platform coverage　 /　 3 targets',description:'Readiness applies to an individual target. Review unresolved platforms before choosing the scope of a rollout.',
  metrics:[['Web','Ready','teal'],['Android','Missing package','gold'],['iOS','Testing pending','blue']],
  cards:[['Web','Ready for an owner decision. No publication is implied.','ready'],['Android','Failed signing blocks distribution.','build'],
   ['iOS','A matching device run is required.','mismatch'],['Partial rollout','Inspect per-target outcomes.','partial']],footer:home},
 ready:{title:'Ready for approval',description:'The example build passed the required checks. Approval and publication still need separate records.',
  metrics:[['Checks','9 of 9 passed','teal'],['Blockers','None','teal'],['Owner decision','Pending','gold']],
  cards:[['Review evidence','Scope, build, tests and recovery verified for the example.','Pending'],['Review owner actions','Explore decisions without changing the demo.','Approved']],footer:home},
 mismatch:{title:'Evidence that cannot verify a release',caption:'Evidence　 /　 Examples and matching rules',
  description:'A release requires evidence for the intended build and target. A mismatch leaves the result unverified.',
  cards:[['Outdated','Sample A passed. Revision B needs a new run.','Review again'],['Wrong environment','A staging result cannot verify production.','publication'],
   ['Wrong device','A simulated viewport is not a physical install.','runtime'],['Missing source','Check the evidence reference in the registry.','registry'],
   ['Revision missing','Verify the checksum and revision for this build.','artifact'],['Missing approval','Inspect the owner decision independently.','recorded']],
  footer:[['Runtime records','runtime'],['Quality checks','quality'],['Examples','menu']]},
 outcomes:{title:'Deployment outcomes',caption:'Distribution　 /　 Design examples',
  description:'Use these simulated outcomes to inspect error handling. The release history is unchanged.',
  cards:[['Build failed','No deployable package was produced.','build'],['Partial delivery','Web passed. Mobile delivery stopped.','partial'],
   ['Deployment failed','Verify the last stable artifact.','failed'],['Recovery','Inspect successful and failed recovery paths.','restore']],
  footer:[['Recorded deployments','deployments'],['All examples','menu'],['Close','close']]}
}

const decisions={
 Pending:'Review the complete evidence set before authorization.',
 Approved:'Only this Web build is authorized. Publication needs a separate record.',
 'Changes requested':'Replace the incomplete evidence and return for another review.',
 Rejected:'The example failed the compatibility criterion. Keep the previous build.',
 'Review again':'A new revision replaced the approved build. Recheck its evidence.'
}
for(const [key,description] of Object.entries(decisions)){
 const pending=key==='Pending',again=key==='Review again'
 examples[key]={title:key+'　 /　 Decision example',description,caption:'Example only　 /　 Demo-web　 /　 Does not authorize a release',
  metrics:[['Scope','Web only','blue'],['Revision',again?'sample B':'sample A'],['Owner',pending?'Unassigned':'Demo owner'],
   ['Decision time',pending?'Not recorded':'Day 1 · 14:30 UTC','dim']],
  stages:[['Submission','Day 1 · 09:00','blue'],['Evidence review','Day 1 · 12:00','blue','mismatch'],
   ['Owner decision',again?'Approved A':key,key==='Approved'?'teal':'gold'],['Publication',again?'Recheck B':'Not published','dim']],
  options:Object.keys(decisions),footer:[['Recorded decisions','recorded'],['Approval criteria','criteria'],['Other examples','menu'],['Close','close']]}
}

const rollout=[
 ['Incident response','Review timeline, severity and affected targets.','incidents'],
 ['Recovery procedure','Check the last compatible fallback.','recovery'],
 ['Simulated recovery','Compare successful and unsuccessful verification.','restore'],
 ['Release checks','Return to the recorded readiness matrix.','matrix']
]
const recovery=[
 ['Recovery succeeded','Restored version passed checks. Record the proof.','verify'],
 ['Recovery failed','Keep the incident open and escalate to Operations.','incidents'],
 ['Data consistency','Validate saved progress and schema compatibility.','database'],
 ['Monitoring','Check service health after restoration.','operations']
]
const outcomes=[
 ['build','Build failed','The packaging step failed. No artifact was sent to the target.',
  ['Failed','Unavailable','Not started','Not needed'],'Inspect the build log and create a new candidate after repair.'],
 ['partial','Partial delivery','The Web deployment passed. The Mobile rollout stopped before installation.',
  ['Passed','Web only','Mobile stopped','Review scope'],'Isolate the affected platform and confirm the installed versions.'],
 ['failed','Deployment failed','An update failed the service check. The last verified artifact is the recovery candidate.',
  ['Passed','Available','Failed','Required'],'Check incident scope and verify the previous package before restoring.'],
 ['restore','Recovery outcomes','Two possible outcomes after a restoration attempt. Both require recorded checks.',
  ['Interrupted','Prior package','Restored','Check access'],'Verify the restored revision, saved progress and service health.']
]
for(const [key,title,description,states,hint] of outcomes){
 examples[key]={title,description,hint,caption:'Scenario　 /　 Illustrative data only',
  stages:['Build','Artifact','Delivery','Recovery'].map((name,i)=>[name,states[i],['Passed','Available','Restored'].includes(states[i])?'teal':'gold']),
  cards:key==='restore'?recovery:rollout,footer:[['All outcomes','outcomes'],['Recorded deployments','deployments'],['All examples','menu'],['Close','close']]}
}
