import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {testImpact} from './test-impact.mjs'

test('a secondary assertion on a shared handler suggests the case without changing its primary operation or confirming either selector',t=>{
 const root=mkdtempSync(join(tmpdir(),'handler-scope-')),room=join(root,'.room')
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 mkdirSync(room)
 mkdirSync(join(root,'snapshot/tests'),{recursive:true})
 mkdirSync(join(root,'snapshot/src/lib'),{recursive:true})
 const source='snapshot/src/lib/orders.ts',testFile='snapshot/tests/orders.test.ts'
 writeFileSync(join(root,source),'export function updateOrder(input) {return input}')
 writeFileSync(join(root,testFile),`import {it,expect} from "vitest"
import {updateOrder} from "@/lib/orders"
it("covers invalid changes", async () => {
 for (const enable of [true,false]) {
  await expect(updateOrder({enable})).rejects.toMatchObject({status:409})
 }
})
it("only prepares input",async()=>{
 await updateOrder({enable:false})
 expect(1).toBe(1)
})`)
 const m={schemaVersion:1,services:[{id:'S',source}],endpoints:[
  {id:'ENABLE',serviceId:'S',handler:'updateOrder'},{id:'DISABLE',serviceId:'S',handler:'updateOrder'},
  {id:'SIBLING',serviceId:'S',handler:'other'},{id:'DETAIL'}],
  cases:['covers invalid changes','only prepares input'].map((name,i)=>({id:'TEST'+i,testFile,name,criterionIds:[],targetId:'DETAIL'}))}
 const inv={root:room,links:[],nodes:new Map()}
 for(const type of ['services','endpoints','cases'])for(const item of m[type])inv.nodes.set(item.id,{item,type})
 for(const id of ['ENABLE','DISABLE']){
  const impact=testImpact(m,inv,[id])
  assert.deepEqual(impact.items.map(x=>x.caseId),['TEST0'])
  assert.equal(impact.items[0].indirect,true)
  assert.equal(impact.chains.find(x=>x.id==='TEST0').steps.at(-1).field,'assertedHandler')
 }
 assert.deepEqual(testImpact(m,inv,['SIBLING']).items,[])
 assert.equal(m.cases[0].targetId,'DETAIL')
})
