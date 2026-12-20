import test from 'node:test'
import assert from 'node:assert/strict'
import {verifiedSummary,selectRecord,versionGroups,candidate,lifecycle,targetChecks,runtimeRatio} from './workspace-releases-scope.mjs'

const web={id:'one',platformId:'web',version:'v1',environment:'Production',verified:true,status:'Deployed',build:'first'}
const staging={...web,id:'two',environment:'Staging',build:'second'}
const mobile={...web,id:'three',platformId:'mobile',environment:'Device'}
const broken={...mobile,id:'broken',identityIssue:'Missing or ambiguous platform'}
const history=[web,staging,mobile,broken]

test('Readiness counts runtime evidence only for checks in the target environment and revision',()=>{
 const build={...web,revision:'v'}
 const row={caseId:'case',runId:'a',revision:'v',platformId:'web',environment:'Production'}
 const checks=targetChecks([row,{...row,required:false},{...row,platformId:'other'},{...row,revision:'old'},{...row,environment:'Staging'}],[build])
 assert.deepEqual(checks,[row])
 const run={...row,runtime:'browser',level:'verified'}
 assert.equal(runtimeRatio(checks,[{...run,runtime:'contract'},{...run,revision:'old'},{...run,history:true}]),'0 / 1')
 assert.equal(runtimeRatio(checks,[run]),'1 / 1')
 assert.equal(runtimeRatio([],[]),'Not assessed')
})

test('Releases counts distinct verified targets and filters their environments independently',()=>{
 assert.deepEqual(verifiedSummary(history,{}),{targets:2,total:3,previous:null})
 assert.deepEqual(verifiedSummary(history,{rel_target:'web'}),{targets:1,total:2,previous:null})
 assert.equal(verifiedSummary(history,{rel_env:'Staging'}).previous,staging)
 assert.equal(verifiedSummary(history,{rel_target:'web',rel_env:'Device'}).total,0)
})
test('Release navigation keeps version groups separate from builds and never follows an ambiguous identity',()=>{
 const d={history,items:history}
 assert.deepEqual(versionGroups(history),[[web,staging,mobile]])
 assert.equal(selectRecord(d,{rel_target:'web',rel_env:'Staging'}),staging)
 assert.equal(selectRecord(d,{build:'first'}),null)
 assert.equal(selectRecord(d,{},'broken'),null)
 assert.equal(selectRecord(d,{},'two'),staging)
 assert.equal(lifecycle(web),'Production')
 assert.equal(candidate({...web,verified:false,status:'Not ready'}),false)
 assert.equal(candidate({...web,verified:false,status:'Pending'}),true)
})
