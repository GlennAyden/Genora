import test from 'node:test'
import assert from 'node:assert/strict'
import {taskTrace,milestoneURL} from './task-trace.mjs'
import {readRequirements} from './requirements-model.mjs'
import {readEngineering} from './engineering-route.mjs'

const fixture=()=>({
 tasks:[{id:'work',milestone:'Plan & build',criterionIds:['goal'],relatedIds:['screen','op'],featureIds:['shared'],
  replacements:[{caseIds:['regression']}]},{id:'other',featureIds:['shared']}],
 requirements:[{id:'need',featureId:'shared'}],criteria:[{id:'goal',requirementId:'need'}],
 cases:[{id:'behavior',criterionIds:['goal'],targetId:'op'},{id:'regression',relatedIds:['work']},{id:'different',targetId:'op'}],
 screens:[{id:'screen'}],endpoints:[{id:'op'}],
 content:{flow:{nodes:[{id:'screen',recordId:'screen',confidence:'recorded'},{id:'op',recordId:'op',confidence:'recorded'}]}}
})

test('goal, mapped screens, operations and case evidence point back to the exact milestone task',()=>{
 const m=fixture(),before=structuredClone(m)
 const {byRecord,byTask}=taskTrace(m)
 const links=byTask.get('work')
 assert.deepEqual(links.map(x=>x.id),['goal','screen','op','regression','behavior'])
 for(const {id} of links)assert.deepEqual([...byRecord.get(id)], [m.tasks[0]])
 assert.equal(byTask.has('other'),false)
 assert.equal(byRecord.has('different'),false)
 const url=id=>links.find(x=>x.id===id).href
 const requirement=readRequirements(new URLSearchParams(url('goal')))
 assert.equal(requirement.id,'need')
 assert.equal(requirement.q,'goal')
 for(const id of ['screen','op']){
  const selection=readEngineering(url(id))
  assert.equal(selection.tab,'flow')
  assert.equal(selection.id,id)
 }
 assert.equal(url('behavior'),'?view=Testing#case-behavior')
 const origin=new URLSearchParams(milestoneURL(m.tasks[0]))
 assert.equal(origin.get('task_milestone'),'Plan & build')
 assert.equal(origin.get('task'),'work')
 assert.equal(origin.get('task_layout'),'roadmap')
 assert.deepEqual(m,before)
})
test('unknown or candidate nodes fall back to registered records, lazy maps preserve exact IDs',()=>{
 const m=fixture()
 m.content.flow.nodes[1].confidence='candidate'
 m.tasks[0].relatedIds.push('unknown')
 const links=taskTrace(m).byTask.get('work')
 assert.ok(!links.some(x=>x.id==='unknown'))
 assert.equal(readEngineering(links.find(x=>x.id==='op').href).tab,'contracts')
 const lazy={...m,content:{},studioDetails:{flow:'flow.json'}}
 assert.equal(readEngineering(taskTrace(lazy).byTask.get('work').find(x=>x.id==='op').href).tab,'flow')
})
test('plain legacy steps and ID-like prose never infer a task relation',()=>{
 const m={tasks:[{id:'a',steps:['Inspect op']}],endpoints:[{id:'op'}]}
 assert.equal(taskTrace(m).byTask.size,0)
 assert.equal(new URLSearchParams(milestoneURL(m.tasks[0])).has('task_milestone'),false)
})
