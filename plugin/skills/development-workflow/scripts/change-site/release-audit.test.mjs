import test from 'node:test'
import assert from 'node:assert/strict'
import {fromNpm} from './release-audit.mjs'
import {readyForOffline} from './runtime-check.mjs'

test('registry errors never produce a zero finding report or imply script review',()=>{
 const counts={low:0,moderate:0,high:1,critical:0,info:0,total:1}
 const report={auditReportVersion:2,metadata:{vulnerabilities:counts}}
 assert.throws(()=>fromNpm(null,1,'abc'))
 const result=fromNpm(report,1,'abc')
 assert.equal(result.findings.high,1)
 assert.deepEqual(result.reviewedScripts,[])
 counts.total=0
 assert.throws(()=>fromNpm(report,0,'abc'))
})
test('strict doctor checks runtime evidence separately from successful execution',()=>{
 const ok={offlineReady:true,runtime:{verified:true,state:'ready'}}
 assert.equal(readyForOffline(ok),true)
 for(const item of [{},{...ok,offlineReady:false},{...ok,runtime:{verified:false,state:'ready'}},{...ok,runtime:{verified:true,state:'invalid'}}])
  assert.equal(readyForOffline(item),false)
})
