import test from 'node:test'
import assert from 'node:assert/strict'
import {unavailable,shareOf} from './workspace-settings-consumption.mjs'

test('Utilities distinguishes excluded and missing usage from an explicitly empty task history',()=>{
 const report={tasks:[],sources:[{tokens:0}]}
 assert.equal(unavailable({...report,mode:'excluded'},{tasks:'empty'},true),'Task usage excluded from this snapshot.')
 assert.equal(unavailable(report,{tasks:'unavailable'},true),'Task usage unavailable.')
 assert.equal(unavailable(report,{tasks:'empty'},true),null)
 assert.equal(unavailable({...report,mode:'excluded'},{sources:'ready'},false),null)
 assert.match(unavailable(report,{tasks:'pending'},true),/Loading/)
 assert.match(unavailable(report,{tasks:'partial'},true),/incomplete/)
})
test('Utilities only measures archive shares with a known source and positive denominator',()=>{
 assert.equal(shareOf(0,50),0)
 assert.equal(shareOf(15,60),25)
 assert.equal(shareOf(null,60),null)
 assert.equal(shareOf(12,0),null)
})
