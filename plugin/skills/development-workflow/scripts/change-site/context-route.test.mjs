import test from 'node:test'
import assert from 'node:assert/strict'
import {hash,partition,domains} from './context-lib.mjs'
import {routeContext} from './context-route.mjs'

function file(domain,body){
 return {name:domain.toLowerCase()+'.md',domain,body,sha:hash(body),parts:partition(body)}
}
const tasks=file('Delivery','# Delivery\n~~~gramework-data\n'+JSON.stringify({tasks:[
 {id:'T01',name:'Publish',requirementId:'REQ-01',depends:['T03']},
 {id:'T02',name:'Unrelated'},
 {id:'T03',name:'Prepare'}
]})+'\n~~~')
const experience=file('Experience','# Canvas\n~~~genora-canvas\n'+JSON.stringify([
 {id:'signin',name:'Sign in',route:'/auth',actions:[{label:'Open',to:'profile',api:'GET /me'}],views:Array(100).fill({state:'Default'})},
 {id:'profile',name:'Account details',route:'/account'},
 {id:'other',name:'Other',actions:[{label:'Account details'}]}
])+'\n~~~')
const product=file('Product','# REQ-01\nContract for publishing.\n## Unrelated\nUnrelated risks.')
const docs=[experience,tasks,product]
function select(query,options={},files=docs){
 const {selected}=routeContext(files,{query,chosen:domains,...options})
 return [...selected.values()].flat().map(p=>p.text).join('\n')
}
test('exact legacy IDs project their record and direct dependencies across domains',()=>{
 const selection=select('T01',{chosen:['Delivery'],explicit:true})
 assert.match(selection,/Publish/)
 assert.match(selection,/Prepare/)
 assert.match(selection,/Contract for publishing/)
 assert.doesNotMatch(selection,/Unrelated|gramework-data/)
 const login=select('signin',{chosen:['Experience'],explicit:true})
 assert.match(login,/GET \/me/)
 assert.doesNotMatch(login,/Default|Account details|genora-canvas/)
 assert.equal(select('signin',{chosen:['Delivery'],explicit:true}),'')
})
test('exact record names beat incidental phrases and unrelated fallback sections',()=>{
 assert.match(select('Account details'),/\/account/)
 assert.doesNotMatch(select('Account details'),/Other|Unrelated|Publish/)
 assert.equal(select('absent'),'')
})
test('direct risks and anchors survive without a transitive document cascade',()=>{
 const focused=file('Experience','# Checkout\n[Payment](engineering.md) and [Test](validation.md#observations)')
 const contract=file('Engineering','# Contract\n[API](product.md) must be restricted.\n## Other\nUnrelated')
 const checks=file('Validation','# Observations\nTimeout\n## Other\nUnrelated')
 const selection=select('checkout',{chosen:['Experience'],explicit:true},[focused,contract,checks,product])
 assert.match(selection,/restricted/)
 assert.match(selection,/Timeout/)
 assert.doesNotMatch(selection,/Unrelated|publishing/)
})
test('full and include retain source parts, focused hashes are stable and read-only',()=>{
 const before=structuredClone(docs)
 const first=routeContext(docs,{query:'T01',chosen:domains})
 assert.deepEqual(first.selected,routeContext(docs,{query:'T01',chosen:domains}).selected)
 assert.deepEqual(docs,before)
 const all=routeContext(docs,{query:'absent',chosen:['Delivery'],full:true})
 for(const f of docs)assert.deepEqual(all.selected.get(f.name),f.parts)
 assert.equal(select('absent',{include:['experience.md']}),experience.body)
})

test('short task IDs preserve links to an acceptance table outside Delivery',()=>{
 const plan=file('Lainnya','# Plan\n| T01 | Contract | Must remain private |')
 assert.match(select('T01',{chosen:['Delivery'],explicit:true},[...docs,plan]),/Must remain private/)
})

test('a Markdown ID heading wins over index mentions and dotted child IDs',()=>{
 const input=file('Product','# Directory\nFL-R03 and FL-R03.1\n## FL-R03.1 Detail\nChild\n## FL-R03 — Flow\nActual contract')
 assert.match(select('FL-R03',{},[input]),/Actual contract/)
 assert.doesNotMatch(select('FL-R03',{},[input]),/Directory|Child/)
})

test('a frequently cited decision shows matching lines and signals the omitted context',()=>{
 const records=file('Product','# FL-X03 — Flow\nRequires ADR-002\n'+Array.from({length:9},(_,i)=>'## Part '+i+'\nADR-002 condition '+i+'\nUnrelated paragraph').join('\n'))
 const out=routeContext([records],{query:'FL-X03',chosen:domains})
 const text=out.selected.get(records.name).map(p=>p.text).join('\n')
 assert.match(text,/condition 8/)
 assert.doesNotMatch(text,/Unrelated/)
 assert.match([...out.unknown].join(' '),/--full/)
})

test('task IDs survive natural prompts, ambiguity and domain boundaries are explicit',()=>{
 for(const q of ['t01','lanjut T01','Apakah T01 sudah selesai dan aman dirilis?'])assert.equal(select(q),select('T01'))
 for(const [query,filter,msg] of [['T01',['Experience'],/filter domain/],['T9999',domains,/tidak ditemukan/]]){
  const result=routeContext(docs,{query,explicit:true,chosen:filter})
  assert.match([...result.unknown].join(),msg)
  assert.equal([...result.selected.values()].flat().length,0)
 }
})
test('legacy permissions and view state affect the selected record fingerprint',()=>{
 const key=doc=>routeContext([doc],{query:'signin',chosen:domains}).selected.get(doc.name)[0].sha
 for(const body of [experience.body.replace('Default','Denied'),experience.body.replace('"label"', '"access":"admin","label"')]){
  assert.notEqual(key(file('Experience',body)),key(experience))
 }
})

test('natural screen names, multiple distinct targets, unknown IDs and collisions',()=>{
 assert.match(select('ubah tampilan signin'),/\/auth/)
 assert.match(select('revisi Account details'),/\/account/)
 const both=select('T01 T02')
 assert.match(both,/Publish/)
 assert.match(both,/Unrelated/)
 assert.equal(both.match(/"id":"T03"/g).length,1)
 const missing=routeContext(docs,{chosen:domains,query:'ubah akses FEAT-999'})
 assert.match([...missing.unknown].join(),/FEAT-999/)
 assert.equal([...missing.selected.values()].flat().length,0)
 const conflict=routeContext([...docs,{...tasks,name:'also.md'}],{chosen:domains,query:'T01'})
 assert.match([...conflict.unknown].join(),/ambigu/)
 assert.equal([...conflict.selected.values()].flat().length,0)
})
test('keep decisions, acceptance, evidence, veto and folder aliases in focused reads',()=>{
 const data=file('Product','# Product\n~~~genora-data\n'+JSON.stringify({
 features:[{id:'FEAT-1',decision:'DEC-1'}],decisions:[{id:'DEC-1',value:'defer'}],
 requirements:[{id:'REQ-1',featureId:'FEAT-1'}],criteria:[{id:'AC-1',requirementId:'REQ-1'}],
 cases:[{id:'TC-1',criterionIds:['AC-1']}],runs:[{id:'RUN-1',caseId:'TC-1',evidenceIds:['EV-1']}],evidence:[{id:'EV-1',ref:'proof.md'}]
 })+'\n~~~')
 const plan={...file('Delivery','# Plan\nUse private mode.'),name:'changes/CHG-002-private/02-plan.md'}
 const check=file('Validation','# Gate\nDo not release before review.')
 const out=select('FEAT-1',{},[data,plan,check])
 for(const value of ['defer','AC-1','proof.md','Do not release'])assert.ok(out.includes(value),value)
 assert.match(select('CHG-002',{},[plan]),/private mode/)
})

test('36-03 selected sources expand on explicit contract scope and preserve owner hashes',()=>{
 const api=file('Engineering','# API-1\nReturn display label.\n## Other\nSibling service.')
 const goal=file('Product','# AC-1\nShow active label.')
 const extra=file('Operations','# Notes\nUnrelated monthly expense.')
 const source=[experience,api,goal,extra]
 function get(query){
  const {selected}=routeContext(source,{query,chosen:domains})
  const active=[...selected].filter(([,parts])=>parts.length)
  return {paths:active.map(([path])=>path).sort(),parts:active.flatMap(([,parts])=>parts)}
 }
 const small=get('signin'),cross=get('signin API-1 AC-1')
 assert.deepEqual(small.paths,['experience.md'])
 assert.deepEqual(cross.paths,['engineering.md','experience.md','product.md'])
 assert.doesNotMatch(cross.parts.map(x=>x.text).join(' '),/Sibling service|monthly expense/)
 for(const part of cross.parts)assert.equal(part.sha,hash(part.item?JSON.stringify([part.kind,part.item]):part.text))
 for(const part of small.parts)assert.ok(cross.parts.some(other=>other.sha===part.sha))
})
