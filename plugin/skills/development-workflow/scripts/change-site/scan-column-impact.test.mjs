import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {codeImpact} from './scan-impact.mjs'

function project(t,model={}){
 const root=mkdtempSync(join(tmpdir(),'genora-lineage-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const write=(path,body)=>{
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,body)
 }
 const input={render:()=>model,manifest:{rows:[]},inputs:new Map()}
 const impact=(paths,field,ids=[])=>codeImpact(root,input,{},paths,field?['PERSON']:ids,{column:field})
 return {write,impact}
}

const columns=[{name:'id',type:'integer'},{name:'email',type:'integer'},{name:'name',type:'integer'}]
const endpoint=(id,query)=>({
 id,name:id,kind:'api',method:'GET',path:'/api/'+id,source:'app/api/'+id+'/route.ts',entityIds:['PERSON'],
 ...(query?{executionPath:[{kind:'query',entityId:'PERSON',action:'read',source:query+':1',label:'Read'}]}:{})
})

test('an explicit column connects a query, handler, client and static test without claiming runtime success',t=>{
 const endpoints=[endpoint('address','email.sql'),endpoint('display','name.sql'),endpoint('many','undecided.sql'),endpoint('unknown')]
 const {write,impact}=project(t,{entities:[{id:'PERSON',name:'people',source:'schema.sql',columns}],endpoints})
 write('schema.sql','CREATE TABLE people(id int, email text, name text);')
 write('email.sql','SELECT id, email FROM people;')
 write('name.sql','SELECT name FROM people;')
 write('undecided.sql','SELECT * FROM people WHERE id=1;')
 for(const e of endpoints)write(e.source,'export function GET(){return Response.json({ok:true})}')
 write('client.ts',"export function request(){return fetch('/api/address?value=PRIVATE_TEXT')}")
 write('other.ts',"export function request(){return fetch('/api/display')}")
 write('tests/address.test.ts',"import {GET} from '../app/api/address/route';it('address',()=>{expect(GET()).toBeTruthy()})")
 write('tests/display.test.ts',"import {GET} from '../app/api/display/route';it('display',()=>{expect(GET()).toBeTruthy()})")
 const result=impact([],'email'),{lineage}=result
 assert.deepEqual(lineage.queries.filter(q=>q.match==='column').map(q=>q.operationId),['address'])
 assert.deepEqual(lineage.otherProjections.map(q=>q.operationId),['display'])
 assert.deepEqual(lineage.selectedOperations,['address','many','unknown'])
 assert.ok(lineage.limits.some(l=>l.includes('Unconfirmed')))
 assert.deepEqual(lineage.clients.map(c=>c.path),['client.ts'])
 assert.deepEqual(result.testCandidates.map(c=>c.path),['tests/address.test.ts'])
 assert.ok(result.contractFindings.some(f=>f.field==='email'&&f.code==='storage-column-type'))
 assert.ok(!result.contractFindings.some(f=>f.field==='name'))
 assert.equal(result.execution,'not run')
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_TEXT/)
 const unknown=impact([],'removed').lineage
 assert.equal(unknown.selectedOperations,undefined)
 assert.ok(unknown.limits.some(s=>s.includes('all mapped')))
})

test('implicit ORM reads and conditional selections are not proof of an unrelated field',t=>{
 const endpoints=['address','display','implicit','spread'].map(id=>endpoint(id))
 const {write,impact}=project(t,{entities:[{id:'PERSON',name:'User',source:'schema.prisma',columns}],endpoints})
 write('schema.prisma','model User {\n id Int @id\n email String\n name String\n}')
 const props=['select:{email:true}','select:{name:true}','where:{id:1}','select:{name:true,...fields}']
 for(const [i,e] of endpoints.entries())
  write(e.source,'export function GET(){return prisma.user.findMany({'+props[i]+'})}')
 const {lineage}=impact([],'email')
 assert.deepEqual(lineage.selectedOperations,['address','implicit','spread'])
 assert.deepEqual(lineage.otherProjections.map(q=>q.operationId),['display'])
})

test('SQL case variants and partial scripts cannot remove a possible consumer or its tests',t=>{
 const endpoints=['exact','caps','filter','mixed','procedure','sibling'].map(id=>endpoint(id,id+'.sql'))
 for(const op of endpoints)op.executionPath[0].source=op.id+'.sql'
 const {write,impact}=project(t,{entities:[{id:'PERSON',name:'people',source:'schema.sql',columns}],endpoints})
 write('schema.sql','CREATE TABLE people(id int, email text, name text);')
 write('exact.sql','SELECT email FROM people;')
 write('caps.sql','SELECT EMAIL FROM people;')
 write('filter.sql','SELECT name FROM people WHERE Email = 1;')
 write('mixed.sql','SELECT name FROM people;\nWITH extra AS (SELECT email FROM people) SELECT email FROM extra;')
 write('procedure.sql','SELECT name FROM people;\nCALL show_contacts();')
 write('sibling.sql','-- ordinary projection\nSELECT name FROM people;\n')
 for(const e of endpoints){
  write(e.source,'export function GET(){return Response.json({ok:true})}')
  write('tests/'+e.id+'.test.ts',"import {GET} from '../app/api/"+e.id+"/route';it('read',()=>{expect(GET()).toBeTruthy()})")
 }
 const result=impact([],'email')
 assert.deepEqual(result.lineage.selectedOperations,['exact','caps','filter','mixed','procedure'])
 assert.deepEqual(result.lineage.otherProjections.map(q=>q.operationId),['sibling'])
 assert.deepEqual(result.testCandidates.map(t=>t.path).sort(),['caps','exact','filter','mixed','procedure'].map(id=>'tests/'+id+'.test.ts'))
 assert.ok(result.lineage.limits.some(s=>s.includes('identifier case')))
})

test('resolved callers include indirect users of a shared module but not similarly named siblings',t=>{
 const {write,impact}=project(t)
 write('pricing.ts','export function calculate(n:number){return n*2}')
 write('invoice.ts',"import {calculate as total} from './pricing';export function invoice(){return total(10)}")
 write('other.ts','export function calculate(n:number){return n}')
 write('app/api/bill/route.ts',"import {invoice} from '../../../invoice';export function GET(){return invoice()}")
 write('app/api/list/route.ts',"import {calculate} from '../../../pricing';export function GET(){return calculate(5)}")
 write('app/api/other/route.ts',"import {calculate} from '../../../other';export function GET(){return calculate(2)}")
 const result=impact(['pricing.ts'])
 const rows=result.lineage.symbols.filter(x=>x.kind==='function')
 assert.ok(rows.some(s=>s.path==='invoice.ts'&&s.distance===1))
 assert.ok(rows.some(s=>s.path==='app/api/bill/route.ts'&&s.distance===2&&s.via))
 assert.ok(!rows.some(s=>s.path.includes('other')))
 assert.deepEqual(result.operations.map(x=>x.route).sort(),['/api/bill','/api/list'])
})

test('HTTP and operation selections do not invent AST calls from unrelated files',t=>{
 const op=endpoint('orders')
 const {write,impact}=project(t,{endpoints:[op]})
 write(op.source,'export function GET(){return Response.json({count:1})}')
 write('relative.ts',"export function read(){return fetch('./api/orders')}")
 write('direct.ts',"export function list(){return fetch('/api/orders')}")
 write('unrelated.ts','export const unrelated=true')
 write('orders.test.ts',"import {GET} from './app/api/orders/route';it('orders',()=>expect(GET()).toBeTruthy())")
 for(const [paths,ids,candidate] of [
  [['relative.ts'],[],true],
  [['direct.ts'],[],false],
  [['relative.ts','direct.ts'],[],false],
  [['unrelated.ts'],[op.id],false]
 ]){
  const result=impact(paths,undefined,ids)
  const row=result.operations.find(x=>x.id===op.id)
  assert.ok(row,paths.join(','))
  assert.equal(row.syntaxVia,undefined)
  assert.equal(row.confidence==='candidate',candidate)
  assert.ok(result.testCandidates.some(x=>x.path==='orders.test.ts'))
  const handler=result.lineage.symbols.find(x=>x.path===op.source&&x.name==='GET')
  assert.equal(handler.origin,'selection')
  assert.equal(handler.distance,0)
  assert.equal(handler.via,undefined)
 }
})

test('a selected endpoint keeps a resolved call path when its dependency also changed',t=>{
 const op=endpoint('orders')
 const {write,impact}=project(t,{endpoints:[op]})
 write('pricing.ts','export class Price { total(){return 3} }')
 write(op.source,"import {Price} from '../../../pricing';export function GET(){return new Price().total()}")
 write('client.ts',"export function read(){return fetch('./api/orders')}")
 for(const ids of [[],[op.id]]){
  const result=impact(['client.ts','pricing.ts'],undefined,ids)
  const row=result.operations.find(x=>x.id===op.id)
  assert.equal(row.syntaxVia,op.source+'#GET')
  assert.notEqual(row.confidence,'candidate')
  const handler=result.lineage.symbols.find(x=>x.path===op.source&&x.name==='GET')
  assert.equal(handler.origin,'file')
  assert.equal(handler.distance,1)
  assert.ok(handler.via)
 }
})
