// Local illustrations for LEFT-02. None of these are entries in the registry,
// confirmed defects in a loaded project, or additional test executions.
export function riskExample(map){
 if(!map.example)return null
 const both=['web','mobile']
 return {
  risks:[
   {id:'R1',category:'Contract versions',severity:'High',summary:'Seconds to milliseconds',
    reason:'A client reading milliseconds as seconds can resume at the wrong position.',
    objectIds:['API-PROG','DATA-LP'],targetIds:both,caseIds:['TC-2'],taskIds:['T07'],
    action:'Check the unit at the API boundary and compare the saved position in both client versions.'},
   {id:'R2',category:'Shared dependency',severity:'Review',summary:'2 feature journeys',
    reason:'The player uses the Progress API. The course library can open the player. The navigation link needs verification.',
    objectIds:['API-PROG','FEAT-001','SCR-LP'],targetIds:both,caseIds:['TC-5'],
    action:'Review both journeys and confirm the handoff from the course library.'},
   {id:'R3',category:'Account access',severity:'High',summary:'Learner permissions',
    reason:'A saved position should be accessible only to the learner who owns it.',
    objectIds:['API-PROG','DATA-LP'],targetIds:both,caseIds:['TC-3'],taskIds:['T10'],
    action:'Check allowed access and denial for a different account.'},
   {id:'R4',category:'Performance',assessment:'Unknown',summary:'Retry latency',
    reason:'No timing measurement or agreed threshold is recorded.',targetIds:['mobile'],
    objectIds:['API-PROG'],caseIds:['TC-4'],action:'Measure retry and recovery time on the target device.'},
   {id:'R5',category:'Offline impact',assessment:'Unknown',summary:'No queue source',
    reason:'There is no linked record for an offline queue. The proposed field does not establish that a queue exists.',
    objectIds:['GAP-08','REL-07'],targetIds:['mobile'],caseIds:['TC-4'],
    action:'Check the schema proposal and locate the queue source before assessing offline behavior.'}
  ],
  finding:{id:'SIM-CONV-01',title:'Conversion mismatch',summary:'Simulation · Failed first check',
   state:'Failed first check',observed:'120,000 seconds',expected:'120 seconds',
   repair:'Convert milliseconds to seconds once. The corrected example shows 120 seconds. Recheck both client versions.',
   caseIds:['TC-2'],taskIds:['T07'],platformId:'mobile'},
  shared:{root:'API-PROG',versions:['Client using seconds','Client using milliseconds'],
   compatibility:'Check the time unit for both client versions. No live conversion was verified.',
   candidate:{id:'FEAT-002',title:'Course library',via:'FEAT-001'}},
  // TC-4 and TC-5 describe a requested check, not a pass or a new Quality record.
  manual:[{caseId:'TC-4',platformId:'mobile',title:'Retry and recovery'},{caseId:'TC-5',title:'Course library navigation'}]
 }
}
