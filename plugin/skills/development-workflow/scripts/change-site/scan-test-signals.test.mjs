import {test} from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {sourceSignal,testSources} from './test-sources.mjs'
import {reconcileDeclarations} from './scan-cases.mjs'
import {assertionSignals,testSignals,semanticTestLinks} from './scan-test-signals.mjs'

const path='tests/orders.test.ts'
const imports=[{specifier:'@/orders',path:'src/orders.ts'}]
const anchors=new Map([['src/orders.ts',new Set(['A'])]])
const links=source=>semanticTestLinks(path,source,{imports,anchors})
const assertions=source=>assertionSignals(path,source,{imports})

test('each assertion is scoped to its declaration and the imported function being exercised',()=>{
 const rows=assertions([
  'import {place as submit, refund} from "@/orders"',
  'it.each([[1]])("private title", async qty=>{',
  ' const payload={quantity:qty, password:"NEVER_LEAK"}',
  ' const order=await submit(payload)',
  ' const credit=await refund({orderKey:"customer@example.test"})',
  ' expect(order.receipt.id).toBe("PRIVATE_ID")',
  ' expect(credit.code).toBe("REFUND_BLOCKED")',
  '})',
  'it("denied",async()=>{',
  ' await expect(submit({planId:7})).rejects.toMatchObject({code:"PLAN_EXPIRED",detail:"NEVER_LEAK"})',
  '})'
 ].join('\n'))
 assert.deepEqual(rows.map(r=>[r.line,r.callLine,r.assertionLine,r.symbol,r.local,r.codes]),[
  [2,4,6,'place','submit',[]],[2,5,7,'refund','refund',['REFUND_BLOCKED']],[9,10,10,'place','submit',['PLAN_EXPIRED']]
 ])
 assert.ok(rows.every(r=>r.source===imports[0].path))
 assert.ok(rows[0].fields.includes('receipt'))
 assert.ok(rows[0].inputs.includes('quantity'))
 assert.ok(!rows[0].tokens.includes('refund'))
 assert.ok(rows[2].tokens.includes('planId'))
 assert.doesNotMatch(JSON.stringify(rows),/LEAK|password|PRIVATE|private title|customer@/)
})

test('namespace, default and aliased imports retain their own symbols and ignore local shadows',()=>{
 const code=[
  'import fn, * as shop from "@/orders"',
  'test("member",()=>assert.equal(shop.checkout({sku:1}).code,"OUT_OF_STOCK"))',
  'test("default",()=>expect(fn()).toEqual("USER_DATA"))',
  'test("shadow",()=>{ const fn=()=>true; expect(fn()).toBe(true) })',
  'test.each(rows)("param",fn=>expect(fn()).toBe(true))'
 ].join('\n')
 assert.deepEqual(assertions(code).map(r=>[r.symbol,r.local,r.codes]),[
  ['checkout','shop',['OUT_OF_STOCK']],['default','fn',[]]
 ])
})

test('mock arguments can connect a call to a checked field, without attributing another action',()=>{
 const rows=assertions([
  'import {start, stop} from "@/orders"',
  'test("creation",async()=>{',
  ' const create=vi.fn()',
  ' await start({save:create})',
  ' const {data}=create.mock.calls[0][0]',
  ' expect(data.memberships).toEqual([])',
  ' stop()',
  ' expect(other()).toEqual("PRIVATE_DATA")',
  '})'
 ].join('\n'))
 assert.deepEqual(rows.map(r=>[r.symbol,r.fields,r.basis]),[['start',['memberships'],'asserted dependency']])
})

test('parameterized tables count literal inputs separately from dynamic inputs and execution',()=>{
 const source=[
  '/* it.each([1,2])("comment", fn) */',
  'const sample = "expect(fake()).toBe(1); it.each(data)"',
  'it.each([["private,value", 9], [null, f(a,b)]] as const)("item %s", () => {expect(run()).toBe(1)})',
  'test.concurrent.each([{a:1,b:2},{a:2,b:4},])("row", fn)',
  'test.each(rows)("dynamic", fn)',
  'it.each([1,...rest])("spread", fn)',
  'it.each\x60a | b\x60("tagged", fn)'
 ].join('\n')
 assert.equal(sourceSignal(path,source),'candidate')
 assert.deepEqual(testSignals(path,source),{declarations:5,parameterized:5,staticRows:4,dynamicTables:3,assertions:1,mocks:0})
 const result={}
 reconcileDeclarations(path,source,[{c:{id:'C',name:'item %s'},result}])
 assert.equal(result.status,'unknown')
 assert.equal(result.line,3)
 assert.equal(result.parameterRows,2)
 assert.doesNotMatch(JSON.stringify(result),/private|item %s/)
})

test('only asserted imported bindings suggest semantic test links',()=>{
 const es='import { place as submit } from "@/orders";\n'
 const alias=es+"import {it as check} from 'vitest'; check.each([1])('item',x=>{expect(submit(x)).toBe(1)})"
 assert.equal(sourceSignal(path,alias),'candidate')
 assert.equal(testSignals(path,alias).staticRows,1)
 assert.equal(links(alias)[0].basis,'asserted call')
 assert.deepEqual(links(es+"it('order',()=>{expect(submit()).toEqual(1)})"),
  [{featureId:'A',source:'src/orders.ts',basis:'asserted call',line:2}])
 assert.equal(links(es+"test.each([[1,2]])('case',async x=>{const response=await submit(x);const data=await response.json();expect(data.id).toBe(x)})")[0].basis,'asserted dependency')
 assert.equal(links(es+"test('callback',()=>{const save=vi.fn();submit({save});expect(save).toHaveBeenCalled()})")[0].basis,'asserted dependency')
 for(const body of [
  "it('first',()=>{submit()}); it('second',()=>{expect(other()).toBe(1)})",
  "it('unrelated',()=>{submit(); expect(other()).toBe(1)})",
  "vi.mock('@/orders',()=>({place:vi.fn()})); it('fake',()=>{expect(submit()).toBe(1)})",
  "it('no assertion',()=>{submit()})",
  "it.skip('skipped',()=>{expect(submit()).toBe(1)})",
  "it('not invoked',()=>{expect(submit).toBeDefined()})",
  "// it('hidden',()=>{expect(submit()).toBe(1)})",
  "const s=\"it('example',()=>{expect(submit()).toBe(1)})\""
 ])assert.deepEqual(links(es+body),[])
})

test('opt-in test discovery counts JS/TS templates without redefining node:test metrics',t=>{
 const root=mkdtempSync(join(tmpdir(),'signal-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const room=join(root,'.room')
 mkdirSync(room)
 mkdirSync(join(root,'tests'))
 writeFileSync(join(root,path),"import { it } from 'vitest'\nit.each([1,2])('private title',fn)\nit('example',fn)")
 const result=testSources(room,{},new Set(),{discoverTests:true})
 assert.deepEqual(result.discovery.scriptTests,{inspected:1,declarations:2,parameterized:1,staticRows:2,dynamicTables:0})
 assert.equal(result.discovery.declarations,null)
 assert.equal(result.discovery.inspected,0)
 assert.doesNotMatch(JSON.stringify(result),/private title/)
 assert.deepEqual(result.files[0].caseIds,[])
})

test('regular expressions containing quotes and braces cannot hide enclosing parameterized tests',()=>{
 const code=String.raw`it.each(files)("per file", f=>{
  expect(f).toMatch(/rate:\s*\{\s*"[^"]+"/)
 })
 it.each([["alpha",0],["beta",1]] as const)("input",item=>{
  const matches=[...item.matchAll(/TABLE ("[^"]+")/g)]
  expect(matches).toHaveLength(1)
 })`
 const signals=testSignals('tests/rows.test.ts',code)
 assert.equal(signals.parameterized,2)
 assert.equal(signals.staticRows,2)
 assert.equal(signals.dynamicTables,1)
 assert.equal(signals.assertions,2)
})
