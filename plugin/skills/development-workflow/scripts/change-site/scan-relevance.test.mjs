import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {assertionLinks,featureVocabulary} from './scan-evidence.mjs'
import {scanProfile} from './scan-profile.mjs'

const imports=[{path:'app/api/team/queue/route.ts',specifier:'@/queue'}]
const features=[{id:'F',name:'Access invitation',sources:['app/invitation/view.tsx']}]
function observations(body,extra={}){
 const item={},trace={assertionTarget(path,symbol){
  if(symbol!=='GET')return
  return {ids:new Set(['F']),marker:['invitationStatus'],codes:new Set(['INVITATION_DENIED']),
   fn:{data:[]},explicit:true,shared:true,specific:true,...extra}
 }}
 const links=assertionLinks('spec.ts',"import {GET,unused} from '@/queue';\n"+body,imports,trace,new Map(),item,featureVocabulary(features))
 return {item,links}
}

test('an asserted shared contract is not direct feature behavior or a generic success status',()=>{
 const regression=observations("it('queue',async()=>{const res=await GET(req);const body=await readJson(res);expect(body.totalInQueue).toBe(1)})")
 assert.equal(regression.links[0].relevance,'shared-regression')
 assert.equal(regression.links[0].classification,'shared')
 assert.equal(observations("it('auth',()=>expect(GET(req).status).toBe(403))").links[0].relevance,'shared-regression')
 for(const expr of ['GET(req).status','GET(req).recentChanges','unused(req).invitation']){
  const sample=observations("it('other',()=>{expect("+expr+").toBe(200)})")
  assert.equal(sample.links.length,0)
  assert.equal(sample.item.assertions.length,1)
 }
})

test('both branches and assertion locations survive independent of proposal ranking',()=>{
 const {item,links}=observations([
  'it.each(rows)("sensitive title",async flag=>{',
  ' const res=await GET(req)',
  ' if(flag)expect(res.invitationStatus).toBeDefined()',
  ' else expect(res.invitationStatus).toBeUndefined()',
  '})',
  'it("failure",async()=>expect(GET(req)).rejects.toMatchObject({code:"INVITATION_DENIED"}))'
 ].join('\n'))
 assert.equal(links[0].relevance,'direct')
 assert.equal(links[0].code,'INVITATION_DENIED')
 assert.deepEqual(item.assertions.map(a=>[a.assertionLine,a.matcher]),[[4,'toBeDefined'],[5,'toBeUndefined'],[7,'rejects.toMatchObject']])
 assert.doesNotMatch(JSON.stringify(item),/sensitive title/)
})

test('without a project map, retain assertions separately from a filename or inferred candidates',t=>{
 const root=mkdtempSync(join(tmpdir(),'scan-relevance-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const files={
  'access.ts':'export function invitationState(){}',
  'orders.test.ts':"import {invitationState as observe} from './access';it('state',()=>expect(observe()).toBeDefined())",
  'invitation.test.ts':"it('name only',()=>expect(true).toBeTruthy())",
  'other.test.ts':"import {unmapped} from './access';it('unmapped',()=>expect(unmapped()).toEqual(1))"
 }
 for(const [name,text] of Object.entries(files))writeFileSync(join(root,name),text)
 const trace={hash:()=>undefined,assertionTarget:(path,symbol)=>symbol==='invitationState'?
  {ids:new Set(['F']),specific:false,indirect:true,inferred:true,shared:true,codes:new Set(),
   marker:['invitationState'],fn:{data:[]}}:undefined}
 const {tests}=scanProfile(root,Object.keys(files),[{id:'F',name:'Invitation'}],{trace})
 const [weak,behavior,unknown]=tests
 assert.equal(weak.relevance,'weak-name')
 assert.equal(weak.proposals,undefined)
 assert.equal(behavior.relevance,'direct')
 assert.equal(behavior.assertions[0].symbol,'invitationState')
 assert.deepEqual(behavior.featureIds,[])
 assert.deepEqual(behavior.candidateIds,['F'])
 assert.equal(unknown.relevance,'assertion-only')
 assert.equal(unknown.assertions[0].symbol,'unmapped')
 assert.ok(tests.every(t=>!t.caseIds.length&&t.basis!=='recorded'))
})

test('large evidence lists explicitly report their limit',()=>{
 const result=observations("it('large',()=>{"+'expect(GET().totalInQueue).toBe(1);'.repeat(100)+'})')
 assert.equal(result.item.assertions.length,96)
 assert.equal(result.item.assertionsTruncated,true)
})


test('weak hints are retained without claiming ownership of unrelated assertions',t=>{
 const root=mkdtempSync(join(tmpdir(),'scan-hints-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 writeFileSync(join(root,'service.ts'),'export function unrelated(){}')
 writeFileSync(join(root,'billing.test.ts'),"import {unrelated} from './service';it('check',()=>expect(unrelated()).toEqual(1))")
 const [item]=scanProfile(root,['service.ts','billing.test.ts'],[{id:'F',name:'Billing'}],
  {model:{features:[{id:'F'}]},trace:{assertionTarget:()=>undefined,hash:()=>undefined}}).tests
 assert.equal(item.relevance,'weak-name')
 assert.deepEqual(item.candidateIds,['F'])
 assert.equal(item.proposals,undefined)
 assert.equal(item.assertions[0].symbol,'unrelated')
})
