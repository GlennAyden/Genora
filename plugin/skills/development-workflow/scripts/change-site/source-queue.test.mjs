import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceQueue,sourceGroups,consumeGroups} from './source-queue.mjs'

test('structural queue is invariant under reversed discovery, priority duplicates and excluded entries',()=>{
 const paths=['beta.ts','x.py','z.ts','app/a.ts','a.kt','private.ts','.env','README.md','beta.ts']
 const priority=['z.ts','absent.ts','x.py','private.ts','z.ts','../src/x.ts']
 const expected=['z.ts','x.py','a.kt','app/a.ts','beta.ts']
 for(const inventory of [paths,paths.slice().reverse()])assert.deepEqual([...sourceQueue(inventory,priority)],expected)
 assert.deepEqual([...sourceQueue(paths)],expected.slice().sort())
})

test('slow consumer permits only one active group and no read ahead even at byte boundaries',t=>{
 let reads=0,active=0,peak=0,processed=0
 const groups=sourceGroups(Array.from({length:125},(_,i)=>i),path=>({
  path,size:4096,consume(){reads++;this.body=Buffer.alloc(this.size);return true}
 }),{groupFiles:16,groupBytes:17000},()=>assert.fail())
 const report=consumeGroups(groups,({entries})=>{
  peak=Math.max(peak,++active)
  assert.equal(reads-processed,entries.length)
  assert.ok(entries.length<=4)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1)
  processed+=entries.length
  assert.equal(reads,processed)
  active--
 })
 assert.equal(peak,1)
 assert.equal(processed,125)
 assert.equal(report.peakBytes,16384)
 assert.equal(report.groups,32)
 t.diagnostic(JSON.stringify({...report,maxRSSKiB:process.resourceUsage().maxRSS}))
 assert.throws(()=>consumeGroups([{entries:[],bytes:0}],()=>Promise.resolve()),/synchronous/)
})
