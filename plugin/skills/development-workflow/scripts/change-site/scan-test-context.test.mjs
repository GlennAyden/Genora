import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {assertionSignals} from './scan-test-signals.mjs'
import {scanProfile} from './scan-profile.mjs'

const suite='tests/behavior.test.tsx'
const imports=[
 {specifier:'../handler',path:'handler.ts'},
 {specifier:'./setup',path:'tests/setup.ts'},
 {specifier:'../form',path:'form.tsx'},
 {specifier:'../other',path:'other.tsx'}
]
const signals=(...lines)=>assertionSignals(suite,lines.join('\n'),{imports})
const api="import {POST as submit, prepare, save} from '../handler'"
const ui="import {render as mount,screen as page} from '@testing-library/react'"
const form="import Form from '../form'"

test('one local return preserves the imported call, helper invocation and assertion lines, ignoring setup',()=>{
 const rows=signals(api,
  "import {getClient} from './setup'",
  'async function send(id: string){',
  ' return submit(new Request("/PRIVATE",{body:JSON.stringify({orderId:id})}))',
  '}',
  'it("returns data",async()=>{',
  ' const db=getClient()',
  ' expect(db.rows.count()).toBe(2)',
  ' const res=await send(1)',
  ' expect(await res.json()).toMatchObject({orderId:1})',
  '})')
 assert.deepEqual(rows.map(r=>[r.line,r.callLine,r.helperLine,r.assertionLine,r.symbol]),[[6,4,9,10,'POST']])
 assert.ok(rows[0].inputs.includes('orderId'))
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|getClient/)
})

test('mocked, shadowed, conditional or unused wrappers never imply imported behavior',()=>{
 const wrapper='function send(){return submit()}'
 const call='it("sends",()=>expect(send()).toBeTruthy())'
 for(const lines of [
  [wrapper,"vi.mock('../handler')",call],
  [wrapper,"jest.doMock('../handler')",call],
  [wrapper,"vi.mock(import('../handler'))",call],
  [wrapper,"vi.mocked(submit).mockResolvedValue(true)",call],
  [wrapper,'it("sends",()=>{const send=vi.fn();expect(send()).toBeTruthy()})'],
  [wrapper,'it.each(rows)("x",send=>expect(send()).toBeTruthy())'],
  ['function send(submit){return submit()}',call],
  ['function send(){if(ok)return submit();return false}',call],
  ['function send(){return submit() && true}',call],
  ['function send(){submit();return true}',call],
  [wrapper,'it("sends",()=>{send();expect(other()).toBeTruthy()})']
 ])assert.deepEqual(signals(api,...lines),[])
 assert.deepEqual(signals("import * as handlers from '../handler'","jest.spyOn(handlers,'POST').mockReturnValue(true)",
  'it("mock",()=>expect(handlers.POST()).toBeTruthy())'),[])
})

test('inputs stay distinct from the result and arguments inspected on a spy',()=>{
 const rows=signals(api,
  'it("inspects arguments",async()=>{',
  ' const fixture=prepare()',
  ' const create=vi.fn()',
  ' await save({create},fixture)',
  ' const {data}=create.mock.calls[0][0]',
  ' expect(data.acceptedAt).toBeDefined()',
  ' expect(data.signupClaims).toEqual([])',
  ' expect(data).not.toHaveProperty("signupClaims")',
  '})')
 assert.deepEqual(rows.map(r=>[r.symbol,r.callLine,r.assertionLine]),[['save',5,7],['save',5,8],['save',5,9]])
 assert.ok(rows.every(r=>r.inputs.includes('fixture')))
 assert.deepEqual(signals(api,'it("inline",()=>expect(save(prepare())).toBeTruthy())').map(row=>row.symbol),['save'])
})

test('only an unambiguous Testing Library render followed by a DOM query supplies assertion evidence',()=>{
 const rows=signals(ui,form,
  'it("shows form",async()=>{',
  ' mount(<Form name="PRIVATE"/>)',
  ' expect(mocks.fetch).toHaveBeenCalled()',
  ' expect((await page.findByRole("alert")).textContent).toBe("PRIVATE")',
  '})')
 assert.deepEqual(rows.map(r=>[r.line,r.callLine,r.assertionLine,r.source,r.basis]),[[3,4,6,'form.tsx','asserted render']])
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|fetch/)
 const dom='expect(page.getByRole("alert")).toBeTruthy()'
 const single='it("shows form",()=>{mount(<Form/>);'+dom+'})'
 for(const lines of [
  ["vi.mock('../form')",single],
  ["jest.mock('@testing-library/react')",single],
  ['it("other",()=>{mount(<Form/>);expect(mocks.fetch).toHaveBeenCalled()})'],
  ['it("other",()=>{mount(<Form/>);mount(<Other/>);'+dom+'})'],
  ['it("other",()=>{mount(<Form/>);cleanup();'+dom+'})'],
  ['it("other",()=>{const Form=vi.fn();mount(<Form/>);'+dom+'})'],
  ['it("other",()=>{'+dom+';mount(<Form/>)})']
 ])assert.deepEqual(signals(ui,form,...lines),[])
 assert.deepEqual(signals(form,single),[])
})

function scan(t,lines,features,trace={},model={}){
 const root=mkdtempSync(join(tmpdir(),'scan-context-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const files={[suite]:lines.join('\n'),'handler.ts':'','form.tsx':'','other.tsx':'','tests/setup.ts':'','utils.ts':''}
 for(const [path,text] of Object.entries(files)){
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),text)
 }
 return scanProfile(root,Object.keys(files),features,{model,trace:{hash:()=>undefined,assertionTarget:()=>undefined,...trace}}).tests[0]
}

test('screen and direct child renders retain different strengths without attributing an unrelated assertion',t=>{
 const lines=[ui,form,"import Other from '../other'",
  'it("visible",()=>{mount(<Form/>);expect(page.getByRole("button")).toBeDefined()})',
  'it("flow",()=>{mount(<Other/>);mount(<Form/>);expect(mocks.fetch).toHaveBeenCalled()})']
 const features=[{id:'A',name:'Signup'},{id:'B',name:'Login',sources:['other.tsx']}]
 const componentOwners=new Map([['form.tsx',new Set(['A'])],['other.tsx',new Set(['B'])]])
 const item=scan(t,lines,features,{componentOwners})
 assert.deepEqual(item.proposals.map(p=>[p.featureId,p.relevance,p.callLine,p.assertionLine]),[
  ['A','shared-regression',4,4],['B','import-only',5,undefined]
 ])
 assert.deepEqual(item.featureIds,[])
 assert.deepEqual(item.candidateIds,['A','B'])
 assert.equal(item.assertions.length,1)
 assert.equal(item.renders.length,3)
 assert.deepEqual(scan(t,lines,features,{componentOwners},{features}).candidateIds,['A'])
 componentOwners.get('form.tsx').add('B')
 assert.equal(scan(t,lines,features,{componentOwners},{features}).candidateIds,undefined)
})

test('a real import survives unrelated assertions only as a repository hint',t=>{
 const features=[{id:'A',name:'Login',sources:['handler.ts','tests/setup.ts','utils.ts']}]
 const other="import {unmapped} from '../other'"
 const body='it("other",()=>expect(unmapped()).toBeTruthy())'
 const item=scan(t,[api,other,body],features)
 assert.equal(item.relevance,'import-only')
 assert.deepEqual(item.candidateIds,['A'])
 assert.deepEqual(item.featureIds,[])
 assert.equal(item.proposals,undefined)
 assert.deepEqual(scan(t,[api,'it("other",()=>expect(1).toBe(1))'],features).featureIds,[])
 assert.deepEqual(item.assertions.map(row=>row.source),['other.tsx'])
 const mapped=scan(t,[api,other,body],features,{},{features})
 assert.equal(mapped.relevance,'assertion-only')
 assert.equal(mapped.candidateIds,undefined)
 for(const head of [api+"\nvi.mock('../handler')","import {helper} from './setup'","import helper from '../utils'","import type {POST} from '../handler'"]){
  assert.equal(scan(t,[head,other,body],features).candidateIds,undefined)
 }
 assert.equal(scan(t,[api,"vi.mock('../handler')",other,body],[{...features[0],name:'Behavior'}]).relevance,'assertion-only')
})

test('an asserted nested write takes priority over generic attribution',t=>{
 const features=[{id:'A',name:'Signup claims',sources:['handler.ts']}]
 const hit={ids:new Set(['A']),marker:['signupSource'],codes:new Set(),explicit:true,
  fn:{path:'handler.ts',rules:[],data:[{entity:'signupClaims',operation:'create',nested:true}]}}
 const item=scan(t,[api,'it("checks the relation",async()=>{',
  ' const create=vi.fn()',
  ' await save({create})',
  ' const {data}=create.mock.calls[0][0]',
  ' expect(data.signupSource).toBeDefined()',
  ' expect(data.signupClaims).toEqual([])',
  '})'],features,{assertionTarget:()=>hit},{features})
 assert.equal(item.proposals[0].assertionLine,7)
 assert.equal(item.proposals[0].field,'signupClaims')
})

test('a literal awaited module member is only a discovery hint and respects mocks',t=>{
 const features=[{id:'A',name:'Payments',sources:['handler.ts']}]
 const load="let post; beforeEach(async()=>{post=(await import('../handler')).POST})"
 const body='it("loads",async()=>expect(await post()).toBeTruthy())'
 const result=scan(t,[load,body],features)
 assert.equal(result.relevance,'import-only')
 assert.deepEqual(result.candidateIds,['A'])
 assert.equal(result.proposals,undefined)
 assert.equal(scan(t,["vi.mock('../handler')",load,body],features).candidateIds,undefined)
 assert.equal(scan(t,[load,body],features,{},{features}).candidateIds,undefined)
})

test('an asserted scalar return from a unique guarded data service is a regression candidate, not direct behavior',t=>{
 const lines=[api,'it("job",async()=>{',' const count=await save()',' expect(count).toBe(2)','})']
 const features=[{id:'A',name:'Scheduled tasks',sources:['job.ts']}]
 const hit={ids:new Set(['A']),marker:['save'],codes:new Set(),inferred:true,indirect:true,shared:true,
  fn:{path:'handler.ts',rules:[{kind:'throw'}],data:[{entity:'order'}]}}
 const trace={assertionTarget:()=>hit}
 const item=scan(t,lines,features,trace)
 assert.equal(item.relevance,'shared-regression')
 assert.deepEqual(item.candidateIds,['A'])
 assert.deepEqual(item.featureIds,[])
 assert.equal(item.proposals[0].callLine,3)
 assert.equal(item.proposals[0].assertionLine,4)
 const mapped={...hit,explicit:true,inferred:false,indirect:false,shared:false}
 for(const body of [lines,[api,'it("range",()=>expect(save(range)).toBe(range))']]){
  assert.equal(scan(t,body,features,{assertionTarget:()=>({...mapped,marker:['parseRange']})},{features}).relevance,'shared-regression')
 }
 for(const fn of [{...hit.fn,rules:[]},{...hit.fn,data:[]}]){
  assert.equal(scan(t,lines,features,{assertionTarget:()=>({...hit,fn})}).relevance,'assertion-only')
 }
 assert.equal(scan(t,[api,'it("x",()=>{const count=save()+2;expect(count).toBe(3)})'],features,trace).relevance,'assertion-only')
 hit.ids.add('B')
 assert.equal(scan(t,lines,features,trace).relevance,'assertion-only')
})

test('spying on one export preserves unrelated imports but suppresses every alias of that export',()=>{
 const ns="import * as handlers from '../handler'"
 const result='it("runs",()=>{expect(submit()).toBe(1);expect(handlers.POST()).toBe(2);expect(handlers.save()).toBe(3);expect(prepare()).toBe(4)})'
 for(const mock of ["vi.spyOn(handlers, 'POST')","jest.mocked(submit).mockReturnValue(1)","vi.mocked(handlers.POST).mockResolvedValue(1)"]){
  assert.deepEqual(signals(api,ns,result,mock).map(a=>a.symbol),['save','prepare'])
 }
 assert.deepEqual(signals(api,ns,"jest.mock('../handler')",result),[])
 for(const parameter of ['field',"'PO' + variable"]){
  const ctx={}
  assert.deepEqual(assertionSignals(suite,[api,ns,'vi.spyOn(handlers,'+parameter+')',result].join('\n'),{imports,context:ctx}),[])
  assert.equal(ctx.dynamicMock,true)
 }
})

test('an immutable arrow forwards one imported call to rejection, assigned and inline assertions within its block',()=>{
 const rows=signals(api,
  'it("connects",async()=>{try{',
  ' const connect = (id: string, device: string) =>',
  '   submit(id,{device,mode:"PRIVATE"});',
  ' await expect(connect(a,b)).rejects.toMatchObject({code:"PROOF_REQUIRED"});',
  ' const first=await connect(c,d);',
  ' expect(first.claimId).toBe(id);',
  ' await expect(connect(e,f)).rejects.toMatchObject({code:"DEVICE_CONFLICT"});',
  ' expect((await connect(g,h)).claimId).toBe(other);',
  '}finally{cleanup()}})',
  'it("different",()=>expect(connect()).toBeTruthy())')
 assert.deepEqual(rows.map(a=>[a.line,a.callLine,a.helperLine,a.assertionLine,a.symbol]),[
  [2,4,5,5,'POST'],[2,4,6,7,'POST'],[2,4,8,8,'POST'],[2,4,9,9,'POST']])
 assert.deepEqual(rows.flatMap(a=>a.codes),['PROOF_REQUIRED','DEVICE_CONFLICT'])
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE/)
})

test('dynamic returns, nested shadowing, assignments and mocked helpers do not certify application calls',()=>{
 const use='expect(send()).toBeTruthy()'
 for(const body of [
  'const send=()=>submit()&&ok;'+use,
  'const send=()=>submit().then(fn);'+use,
  'const send=(submit)=>submit();'+use,
  'const send=()=>submit();send=other;'+use,
  'if(ok){const send=()=>submit();}'+use,
  'const send=()=>submit();items.map(send=>'+use+')',
  'const send=()=>submit();expect(other()).toBeTruthy()',
  'const submit=vi.fn();const send=()=>submit();'+use,
  'vi.mocked(submit).mockResolvedValue(true);const send=()=>submit();'+use
 ])assert.deepEqual(signals(api,'it("case",()=>{'+body+'})'),[],body)
})

test('extra helper traces never displace direct evidence at the per-file detail limit',t=>{
 const lines=[api,'it("many",()=>{','const forward=()=>submit();',
  ...Array(40).fill('expect(forward()).toBe(1);'),
  ...Array(96).fill('expect(save()).toBe(2);'), '})']
 const row=scan(t,lines,[{id:'F',name:'Billing',sources:['handler.ts']}])
 assert.equal(row.assertions.filter(a=>a.symbol==='save').length,96)
 assert.equal(row.assertions.filter(a=>a.helperLine).length,32)
 assert.equal(row.assertions.at(-1).assertionLine,139)
 assert.equal(row.assertionsTruncated,true)
})

test('an inline subject and an assigned result agree on setup, checked fields, and HTTP status',()=>{
 const pre=[api,'it("reads",()=>{',' const input=prepare();']
 const [inline,...rest]=signals(...pre,' expect(save(input.status)).toBe(401);','})')
 assert.deepEqual(rest,[])
 assert.equal(inline.symbol,'save')
 assert.equal(inline.status,undefined)
 assert.deepEqual(inline.fields,[])
 assert.ok(inline.inputs.includes('status'))
 const direct=signals(...pre,' expect(save(input.id).status).toBe(403);','})')
 const assigned=signals(...pre,' const data=save(input.id);',' expect(data.status).toBe(403);','})')
 for(const rows of [direct,assigned])assert.deepEqual(rows.map(r=>[r.symbol,r.fields,r.status]),[['save',['status'],403]])
})

test('a session passed into a check stays traceable without inheriting the result or denial code',t=>{
 const lines=[api,'it("session",async()=>{',
  ' const connect=(id:string)=>submit(id);',
  ' const session=await connect(user);',
  ' expect(session.id).toBeDefined();',
  ' await expect(save(session.id)).rejects.toMatchObject({code:"CHECK_DENIED"});',
  ' expect((await save([session])).has(session.id)).toBe(true);',
  ' await expect(connect(other)).rejects.toMatchObject({code:"DEVICE_CONFLICT"});',
  '})']
 const file=scan(t,lines,[{id:'F',name:'Billing',sources:['handler.ts']}])
 assert.deepEqual(file.assertions.map(r=>[r.assertionLine,r.symbol,r.codes]),[
  [5,'POST',[]],[6,'save',['CHECK_DENIED']],[7,'save',[]],[8,'POST',['DEVICE_CONFLICT']]])
 assert.deepEqual(file.inputDependencies.map(r=>[r.symbol,r.callLine,r.helperLine,r.assertionLine]),[['POST',3,4,6],['POST',3,4,7]])
 assert.doesNotMatch(JSON.stringify(file.inputDependencies),/CHECK_DENIED|session|DEVICE_CONFLICT/)
})

test('an alias only used as an argument remains setup, but an independent operand is checked',()=>{
 const prefix=[api,'it("double",()=>{',' const setup=prepare();',' const other=setup.id;']
 const names=expr=>signals(...prefix,' expect('+expr+').toBeTruthy();','})').map(r=>r.symbol).sort()
 assert.deepEqual(names('save(other)'),['save'])
 assert.deepEqual(names('setup.id && save(other)'),['prepare','save'])
 assert.deepEqual(names('save(other) && setup.id'),['prepare','save'])
 assert.deepEqual(names('save(other) && submit(other)'),['POST','save'])
})

test('the documented source fingerprint is invariant to a leading UTF-8 byte order mark',t=>{
 const source=[api,'it("read",()=>expect(submit()).toBeTruthy())']
 const f=scan(t,source,[]),withMark=scan(t,['\uFEFF'+api,source[1]],[])
 assert.match(f.sourceHash,/^[0-9a-f]{64}$/)
 assert.equal(f.sourceHash,withMark.sourceHash)
 assert.deepEqual(f.assertions,withMark.assertions)
})

const race=[
 'it("parallel removal",async()=>{',
 ' const results = await Promise.allSettled([',
 '  submit("PRIVATE"), submit("PRIVATE"),',
 ' ]);',
 ' expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);',
 ' expect(results.find(result => result.status === "rejected")).toMatchObject({reason:{status:404,code:"DO_NOT_EXPOSE"}});',
 ' expect(log.calls).toHaveLength(1);',
 '})'
].join('\n')

test('concurrent results retain both aggregate checks without assigning a rejection to either call',()=>{
 const context={}
 const rows=assertionSignals(suite,api+'\n'+race,{imports,context})
 assert.deepEqual(rows,[])
 assert.deepEqual(context.aggregateChecks,[6,7].map(assertionLine=>({
  source:'handler.ts',symbol:'POST',line:2,callLine:4,assertionLine,basis:'aggregate check',memberCount:2
 })))
 assert.doesNotMatch(JSON.stringify(context.aggregateChecks),/PRIVATE|DO_NOT_EXPOSE|404|status/)
})

test('mixed, mocked, shadowed, mutated or unused groups never create a concurrency hint',()=>{
 for(const sample of [
  "vi.mock('../handler')\n"+race,
  "vi.mocked(submit).mockReturnValue(1)\n"+race,
  race.replace('const results','const submit=vi.fn(); const results'),
  race.replace('const results','const Promise=stub; const results'),
  race.replace('const results','let results'),
  race.replace('await Promise','Promise'),
  race.replace('submit("PRIVATE"),','save(),'),
  race.replace('submit("PRIVATE"),','...others,'),
  race.replace('submit("PRIVATE"),','submit().then(map),'),
  race.replace('submit("PRIVATE"),',''),
  race.replace('expect(results.filter','results.reverse(); expect(results.filter'),
  race.replaceAll('expect(results.', 'expect(other.'),
  race.replace('async()=>','async (submit)=>'),
  race.replace('it(', 'it.skip('),
  race.replace('const results', 'if(run){const results').replace(']);',']);}'),
  race.replace('expect(results.filter','expect(results[0]).toBeTruthy();expect(results.filter')
 ]){
  const context={}
  assertionSignals(suite,api+'\n'+sample,{imports,context})
  assert.equal(context.aggregateChecks,undefined,sample)
 }
})

test('aggregate evidence is bounded separately from direct assertions',()=>{
 const context={}
 const body=[api,...Array(49).fill(race),'it("single",()=>expect(save()).toBeTruthy())'].join('\n')
 const rows=assertionSignals(suite,body,{imports,context})
 assert.equal(context.aggregateChecks.length,96)
 assert.equal(context.aggregatesTruncated,true)
 assert.deepEqual(rows.map(row=>row.symbol),['save'])
})
