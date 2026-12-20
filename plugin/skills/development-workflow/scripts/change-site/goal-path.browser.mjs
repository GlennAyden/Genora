import assert from 'node:assert/strict'
import {planFixture} from './goal-fixture.mjs'
import {recordedPhase,recordGoal,addFailedIntegration} from './goal-outcome-fixture.mjs'
import {visitStudio} from './journey-browser.mjs'
const cleanup=[]
try{
 const {room}=planFixture({after:fn=>cleanup.push(fn)})
 await visitStudio(room,async(p,go)=>{
  await go('Tasks&task=TASK-001')
  const first=p.locator('[data-task-trace="TASK-001"]')
  const panel=p.locator('.tk-panel [data-phase-review="Phase 1"]')
  await panel.locator('summary').click()
  assert.notEqual(await panel.getAttribute('data-phase-status'),'ready')
  await panel.locator('[data-phase-check="phase-integration"]').waitFor()
  await first.getByRole('link',{name:/AC-001/}).click()
  const origin=p.locator('[data-task-origin="AC-001"]')
  await origin.getByRole('link',{name:/TASK-002/}).click()
  const next=p.locator('[data-task-trace="TASK-002"]')
  await next.waitFor()
  assert.equal(new URL(p.url()).searchParams.get('task_milestone'),'Phase 2')
  const canvas=next.getByRole('link',{name:/SCR-001/})
  await canvas.click()
  const back=p.locator('.fc-comparison a[href*="task=TASK-002"]')
  try{await back.first().waitFor()}catch(error){
   console.error(p.url(),(await p.locator('body').innerText()).slice(-850));throw error
  }
  assert.equal(await back.count(),1)
  assert.match(p.url(),/SCR-001/)
  await back.click()
  await next.waitFor()
 })
 const closed=recordedPhase({after:fn=>cleanup.push(fn)},{complete:true})
 recordGoal(closed)
 await visitStudio(closed.room,async(p,go)=>{
  await go('Tasks&task=TASK-001')
  const phase=p.locator('.tk-panel [data-phase-review="Phase 1"]')
  assert.match(await phase.locator('summary').innerText(),/Goal evidence verified/)
  await phase.locator('summary').click()
  await phase.locator('[data-goal-outcome="ready"]').waitFor()
 })
 addFailedIntegration(closed)
 await visitStudio(closed.room,async(p,go)=>{
  await go('Tasks&task=TASK-001')
  const panel=p.locator('.tk-panel [data-phase-review="Phase 1"]')
  await panel.locator('summary').click()
  assert.equal(await panel.getAttribute('data-phase-status'),'blocked')
  assert.doesNotMatch(await panel.innerText(),/Goal evidence verified/)
  assert.match(await panel.locator('[data-phase-check="validation-batch"]').innerText(),/CASE-ADD/)
 })
 console.log('Tasks → criterion → second phase → mapped screen → task links')
}finally{for(const fn of cleanup)fn()}
