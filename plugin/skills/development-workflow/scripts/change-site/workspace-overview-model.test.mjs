import test from 'node:test'
import assert from 'node:assert/strict'
import {focusOwner,upcomingMilestone,recordedCases,runtimeProof} from './workspace-overview-model.mjs'

test('Overview counts only current verified runtime checks on the selected platform',()=>{
 const row={platformId:'app',runId:'run-a',level:'verified',runtime:'device'}
 const samples=[row,{...row},{...row,platformId:'site',runId:'run-b'},
  {...row,runId:'run-c',history:true},{...row,runId:'run-d',runtime:'contract'},
  {...row,runId:'run-e',level:'unknown'},{platformId:'app',id:'package-1'}]
 assert.deepEqual(runtimeProof(samples,'app'),['run-a'])
 assert.deepEqual(runtimeProof(samples,'other'),[])
 assert.deepEqual(runtimeProof([],null),[])
})

test('Overview keeps unfinished or unassessed milestones even when the label rounds to 100%',()=>{
 const visible=(done,total,unknown=0)=>upcomingMilestone({progress:{done,total,unknown,percent:100}})
 assert.equal(visible(199,200),true)
 assert.equal(visible(200,200),false)
 assert.equal(visible(1,1,1),true)
 assert.equal(visible(null,null),true)
})
test('Overview shows a task without picking a feature for a shared or ambiguous ID',()=>{
 const task={id:'t',href:'?view=Tasks&task=t',taskIds:['t']}
 const f={id:'a',taskIds:['t']}
 assert.equal(focusOwner(task,[f]),f)
 assert.equal(focusOwner(task,[f,{id:'b',taskIds:['t']}]),null)
 assert.equal(focusOwner(task,[{...f,ambiguous:true}]),null)
 assert.equal(focusOwner({...task,href:'?view=Changes&change=t'},[f]),null)
})
test('Overview never assigns an aggregate multi-target verdict to one platform',()=>{
 const mobile={targetId:'mobile'}
 const row={declared:true,targets:[mobile],status:'Passed'}
 assert.equal(recordedCases([row],'mobile'),'1 passed')
 assert.equal(recordedCases([{...row,targets:[mobile,{targetId:'web'}]}],'mobile'),'Not assessed')
})
