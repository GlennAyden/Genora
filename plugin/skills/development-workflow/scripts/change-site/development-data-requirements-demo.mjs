// Extend the single isolated snapshot. All views read the same requirements,
// test links, outcomes and task records. No real project passes through here.
export function addRequirementsExample(model){
 const work=model.content.changePages.items[0],web='web',mobile='mobile',student='student'
 const requirementId='REQ-001',featureId='FEAT-001'
 work.requirementIds=[requirementId]
 work.requirementScope={summary:'Web + Mobile · Offline conflicts excluded',
  excluded:[{kind:'scope',id:'offline-conflicts'}],
  preview:{criterionIds:['AC-2'],targetIds:[mobile],reason:'Review Web first. Recheck the Mobile handoff before changing the agreed scope.'}}
 model.roles=[{id:student,name:'Student',access:'Own position only'}]
 model.permissions=[{id:'POSITION-OWN',roleId:student,action:'Read own position',allowed:true,reason:'Same signed-in learner.'}]
 model.features=[{id:featureId,name:'Lesson player',roleIds:[student],targetIds:[web,mobile]}]
 model.requirements=[{id:requirementId,name:work.title,featureId,text:'Save, restore and sync progress',
  kind:'Functional',roleIds:[student],targetIds:[web,mobile],
  rules:[
   {id:'quality',category:'quality',title:'Quality constraints',summary:'Privacy and data integrity',
    condition:'Keep progress private and preserve the saved revision. No performance threshold has been set.'},
   {id:'access',category:'access',title:'Roles & permissions',roleIds:[student],summary:'Student · Own position only',
    action:'Read own position',condition:'The learner owns the saved position.'},
   {id:'recovery',category:'recovery',title:'Exceptions & recovery',summary:'Session expiry, offline, conflicts',
    condition:'Session expired or the connection was lost.',recovery:'Check the account and position again after reconnecting.'},
   {id:'priority',category:'priority',title:'Priority & deferral',summary:'Priority not set · Review proposal',
    condition:'A Web-first review remains a proposal.'}
  ]}]
 const mobileCriterion=model.criteria[0]
 model.criteria=[{id:'AC-1',text:'Resume saved position',given:'A position was saved on Web.',when:'Reopen the lesson.',
   expected:'The player resumes at the saved second.',targetIds:[web],requirementId},
  {...mobileCriterion,requirementId,targetIds:[mobile],given:'The learner paused a lesson on a laptop.',
   when:'Open the same lesson on a phone.',expected:'Resume at the same saved second on Mobile.'},
  {id:'AC-3',text:'Deny cross-account access',requirementId,targetIds:[web],given:'Another learner owns the saved position.',
   when:'Request that position from a different account.',expected:'Deny access without revealing the position.'},
  {id:'AC-101',text:'Resume on a new device',requirementId,targetIds:[web],given:'The learner signs in on a new device.',
   when:'Open the lesson on Web.',expected:'Restore the saved position for the same learner.'}]
 const tasks=new Map(model.tasks.map(t=>[t.id,t]))
 for(const [id,key,caseId] of [['T05','AC-1','TC-1'],['T10','AC-3','TC-3'],['T08','AC-101',null]]){
  Object.assign(tasks.get(id),{criterionIds:[key],caseIds:caseId?[caseId]:[]})
 }
 Object.assign(model.cases[0],{criterionIds:['AC-1'],kind:'functional'})
 model.evidence[0].kind='functional'
 model.cases.push({id:'TC-3',name:'Account isolation',targetId:'API-PROG',criterionIds:['AC-3'],kind:'access'})
 const scope={device:'Desktop',environment:'Demo',platformId:web,revision:model.content.revision}
 const at='2026-12-20T09:40:00+07:00'
 model.runs.push({...scope,id:'WEB-ACCESS',caseId:'TC-3',result:'passed',at,evidenceIds:['ACCESS-PROOF']})
 model.evidence.push({...scope,id:'ACCESS-PROOF',name:'Access denied to a different learner',kind:'access',targetId:'API-PROG',at})
 model.content.evidenceState['ACCESS-PROOF']='Valid'
 model.content.testing.caseInfo['TC-3']={status:'Lulus'}
 for(const run of model.runs.filter(r=>r.platformId===web)){
  model.content.environmentResults.push({...scope,caseId:run.caseId,required:true,runId:run.id,result:run.result})
 }
 return model
}
