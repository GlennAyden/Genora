import test from 'node:test'
import assert from 'node:assert/strict'
import {visiblePhases,phaseSummary} from './phase-ui.mjs'

const first={changeId:'change-a',milestone:'Release',taskIds:['task-A'],featureIds:['feature-a'],
 status:'ready',checks:[{code:'acceptance',status:'ready'}],outstanding:[],
 next:{status:'blocked',milestone:'Deploy',taskIds:['next']}}
const second={...first,changeId:'change-b',taskIds:['task-B'],status:'review',next:{status:'final'}}
const entries=[first,second]

test('phase navigation follows exact task and change identities even when milestones and feature names coincide',()=>{
 assert.deepEqual(visiblePhases(entries,{change:{id:'change-a',directIds:['task-B']}}),[first])
 assert.deepEqual(visiblePhases(entries,{task:{id:'task-B'}}),[second])
 assert.deepEqual(visiblePhases(entries,{rows:[{id:'task-A',status:'Done'}]}),[first])
 assert.deepEqual(visiblePhases(entries,{rows:[]}),[])
 assert.deepEqual(visiblePhases(entries,{filter:{id:'feature-a',scope:{tasks:['task-A']}}}),[first])
 assert.deepEqual(visiblePhases(entries,{filter:{id:'feature-b',scope:{tasks:['task-A']}}}),[])
 assert.deepEqual(visiblePhases(entries,{filter:{id:'absent',missing:true}}),[])
 assert.deepEqual(visiblePhases(entries,{filter:{id:'screen',kind:'screen'}}),[])
})

test('legacy projects without phase records remain unchanged, unassigned changes require every explicit task',()=>{
 assert.deepEqual(visiblePhases(undefined),[])
 const row={...first,changeId:undefined,taskIds:['task-A','task-B']}
 assert.deepEqual(visiblePhases([row],{change:{id:'change-c',directIds:['task-A']}}),[])
 assert.deepEqual(visiblePhases([row],{change:{id:'change-c',directIds:row.taskIds}}),[row])
})

test('task completion cannot verify a phase and next-phase blockers are separate from current checks',()=>{
 const blocked={...first,checks:[{code:'integration',status:'blocked',action:'Run integration checks.'}],status:'blocked'}
 assert.equal(phaseSummary(blocked).open[0].action,'Run integration checks.')
 assert.equal(phaseSummary({...first,checks:[],done:1,total:1}).status,'review')
 assert.equal(phaseSummary(first).status,'ready')
 assert.equal(phaseSummary(first).forward,'Next · Deploy · Blocked')
 assert.equal(phaseSummary(second).forward,'Final goal check pending')
})

import {reviewDecision,reviewStatus,reviewResult} from './outcome-review.mjs'
test('35-16 equivalent decisions retain evidence codes across projections without mutation',()=>{
 for(const [statuses,want] of [
  [['ready','not applicable','exempt'],'ready'],[['review','blocked','unknown'],'blocked'],
  [['review','unknown'],'review'],[['unknown','ready'],'unknown'],[[],'unknown'],[['ready','future-code'],'unknown']
 ]){
  const checks=Object.freeze(statuses.map((status,i)=>Object.freeze({code:'C'+i,status})))
  const actual=reviewResult(checks)
  assert.equal(reviewStatus(checks),want)
  assert.equal(actual.status,want)
  assert.deepEqual(phaseSummary(actual).open.map(c=>c.code),actual.outstanding)
  assert.deepEqual(actual.outstanding,reviewDecision(checks).open.map(c=>c.code))
  assert.equal(actual.checks,checks)
 }
})

test('a mixed next phase shows the dependency-ready count and retains legacy labels',()=>{
 const next={status:'ready',milestone:'Deploy',taskIds:['A','B','C']}
 assert.equal(phaseSummary({...first,next}).forward,'Next · Deploy · Ready')
 assert.equal(phaseSummary({...first,next:{...next,availableTaskIds:['C']}}).forward,'Next · Deploy · 1 of 3 tasks available')
})
