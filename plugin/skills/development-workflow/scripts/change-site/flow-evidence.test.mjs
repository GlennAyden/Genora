import test from 'node:test'
import assert from 'node:assert/strict'
import {flowEvidence} from './flow-evidence.mjs'
function sample(fileHash='A'){
 const flow={nodes:[{id:'a',source:'src/a.ts:7'},{id:'b'}],edges:[
  {from:'a',to:'b',kind:'call',confidence:'candidate',site:{ownerId:'a',line:8,column:2}},
  {from:'a',to:'b',kind:'documented',confidence:'recorded'},
  {from:'b',to:'a',kind:'request',confidence:'unmapped'}]}
 flowEvidence(flow,{scan:{syntax:{symbols:[{path:'src/a.ts',kind:'module',fileHash}]}}})
 return flow
}
test('projection revision, declaration and static inference do not promote manual decisions or runs',()=>{
 const flow=sample()
 assert.deepEqual(flow.edges.map(e=>e.provenance.origin),['static','declared','unresolved'])
 assert.ok(flow.edges.every(e=>e.provenance.source==='a'))
 assert.equal(flow.edges[0].confidence,'candidate')
 assert.equal(flow.evidence.revision,sample().evidence.revision)
 assert.notEqual(flow.evidence.revision,sample('B').evidence.revision)
 assert.equal(flow.evidence.runtime,undefined)
})

import {sourceFlow} from './source-flow.mjs'
test('document-only and inferred page operations retain different acquisition methods',()=>{
 const op={id:'API-01',path:'/home',method:'GET',source:'app/home/page.tsx',executionPath:[{kind:'service',label:'Review'}]}
 const documented=sourceFlow({model:{endpoints:[op]},paths:false})
 assert.equal(documented.evidence.scope,'documentation')
 assert.equal(documented.edges.find(e=>e.kind==='documented').provenance.origin,'declared')
 const scan={operations:[op],syntax:{symbols:[{id:'s',name:'Home',path:op.source,kind:'function',line:1}]}}
 const result=sourceFlow({scan,facts:{roles:[{id:'s',role:'component',entry:true}]}})
 assert.equal(result.edges.find(e=>e.kind==='render').provenance.origin,'static')
 assert.equal(result.nodes.find(n=>n.id===op.id).confidence,'observed')
})

import {flowIndex} from './flow-canvas.mjs'
test('projection revision is idempotent and independent from the code digest in the inspector',()=>{
 const flow=sample(),revision=flow.evidence.revision
 flowEvidence(flow,{scan:{syntax:{symbols:[{path:'src/a.ts',kind:'module',fileHash:'A'}]}}})
 assert.equal(flow.evidence.revision,revision)
 const index=flowIndex({...flow,code:{revision:'b'.repeat(64)},nodes:flow.nodes.map(n=>({...n,label:n.id,kind:'service'}))})
 assert.equal(index.evidenceRevision,revision)
 assert.notEqual(index.revision,revision)
 assert.deepEqual(index.links[0].relations.map(r=>r.origin),['static','declared'])
})

import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {readObservations,observeFlow} from './local-observations.mjs'
const fixture=t=>{
 const dir=mkdtempSync(join(tmpdir(),'masked-evidence-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'repo'),input=join(dir,'events.json')
 mkdirSync(root)
 writeFileSync(join(root,'client.ts'),'throw Error("DO_NOT_RUN")')
 const command=(name,...args)=>spawnSync(process.execPath,[join(import.meta.dirname,'tools.mjs'),'scan',root,join(dir,name),...args],{encoding:'utf8'})
 return {dir,input,root,command}
}
const event=()=>({revision:'a'.repeat(64),target:'web',action:'b'.repeat(64),operation:'c'.repeat(64),
 branch:'d'.repeat(64),method:'POST',status:400,run:'e'.repeat(64),reviewer:'f'.repeat(64)})
test('optional offline CLI evidence accepts masked input only and leaves ordinary scans alone',t=>{
 const {dir,command,input}=fixture(t)
 const out=name=>JSON.parse(readFileSync(join(dir,name),'utf8'))
 let p=command('plain.json')
 assert.equal(p.status,0,p.stderr)
 assert.equal(out('plain.json').flow.observations,undefined)
 const row={...event(),revision:out('plain.json').flow.evidence.revision}
 writeFileSync(input,JSON.stringify({version:1,events:[row]}))
 p=command('review.json','--observations',input,'--trace-target','web')
 assert.equal(p.status,0,p.stderr)
 assert.equal(out('review.json').flow.observations.current,1)
 assert.deepEqual(out('review.json').flow.edges,out('plain.json').flow.edges)
 for(const text of ['{','{"version":1,"version":1,"events":[]}',JSON.stringify({version:1,events:[{...row,body:'PRIVATE_PAYLOAD'}]})]){
  writeFileSync(input,text)
  assert.throws(()=>readObservations(input,'web'),e=>!e.message.includes('PRIVATE_PAYLOAD'))
 }
 assert.throws(()=>readObservations('https://invalid.local/x','web'))
 assert.throws(()=>readObservations(input))
})

import {linkSync} from 'node:fs'
test('local evidence rejects UNC, URL inputs, hard links and unknown schema versions',t=>{
 const {input,dir}=fixture(t)
 for(const file of ['//not-a-host/events.json','file://example.com/events.json'])assert.throws(()=>readObservations(file,'web'))
 writeFileSync(input,JSON.stringify({version:2,events:[]}))
 assert.throws(()=>readObservations(input,'web'),/Invalid masked/)
 writeFileSync(input,JSON.stringify({version:1,events:[event()]}))
 linkSync(input,join(dir,'copy.json'))
 assert.throws(()=>readObservations(input,'web'),/without links/)
})

import {scanProject} from './scan-project.mjs'
function scenario(t){
 const {root}=fixture(t)
 mkdirSync(join(root,'app','books'),{recursive:true})
 writeFileSync(join(root,'app','page.tsx'),"function submit(){fetch('/books',{method:'POST'})} export default function Page(){return <button onClick={submit}/>}")
 writeFileSync(join(root,'app','books','route.ts'),"export function POST(req){if(!req.ok)return Response.json({},{status:400});return Response.json({},{status:201})}")
 const {flow}=scanProject(root)
 const start=flow.nodes.find(n=>n.kind==='event')
 const endpoint=flow.nodes.find(n=>n.label==='HTTP 400')
 const denied=flow.paths.find(p=>p.from===start.id&&p.to===endpoint.id)
 return {flow,denied,row:{...event(),...denied.trace,revision:flow.evidence.revision}}
}
test('events require exact revision, target, action, method, operation and branch identity',t=>{
 const {flow,denied,row}=scenario(t)
 const before=JSON.stringify(flow)
 const events=[row,{...row,target:'android'},{...row,revision:'0'.repeat(64)},{...row,method:'GET'},
  ...['action','operation','branch'].map(k=>({...row,[k]:'1'.repeat(64)}))]
 observeFlow(flow,{target:'web',events})
 const {observations,...after}=flow
 assert.equal(JSON.stringify(after),before)
 assert.deepEqual(observations.links.map(r=>r.branch),[denied.trace.branch])
 assert.deepEqual(observations.unmatched.map(x=>x.reason),['different target','stale revision',...Array(4).fill('context mismatch')])
 flow.paths.push({...denied})
 observeFlow(flow,{target:'web',events:[row]})
 assert.equal(flow.observations.unmatched[0].reason,'ambiguous path')
})

test('two reviewers and a stale report preserve conflicting results and any original decisions',t=>{
 const {flow,row,denied}=scenario(t)
 const before=structuredClone(flow)
 observeFlow(flow,{target:'web',events:[row,{...row,reviewer:'9'.repeat(64),status:200},{...row,revision:'1'.repeat(64)}]})
 const {observations,...rest}=flow
 assert.deepEqual(rest,before)
 assert.deepEqual(observations.links.map(x=>x.result),['consistent','conflict'])
 assert.equal(observations.links[1].expected,400)
 assert.equal(observations.unmatched[0].reason,'stale revision')
 assert.equal(observations.reviews.length,3)
 const index=flowIndex(flow)
 assert.equal(index.suggestions.get(denied.from).filter(s=>s.observations.length).length,1)
 assert.ok(index.limits.some(s=>s.includes('discrepancies')))
})

import {cacheStore} from './scan-cache-store.mjs'
import {scopeKey} from './scan-incremental.mjs'
import {serialize} from 'node:v8'
import {asEvidence} from './local-privacy.mjs'
import {codeCommand} from './code-command.mjs'
test('canaries never enter scan, logs, AI packet, offline canvas or decoded incremental cache',t=>{
 const {dir,root,input}=fixture(t)
 const sensitive=['canary_header_783','canary_query_526','canary_body_198','canary_person_462','canary_token_643']
 const file=join(root,'app','page.tsx')
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file,[
  "function submit(){return fetch('/api/orders?ref=canary_query_526',{method:'POST',",
  "headers:{Authorization:'Bearer canary_header_783'},body:JSON.stringify({note:'canary_body_198',email:'canary_person_462@example.org'})})}",
  "export default function Page(){return <button onClick={submit}/>}"
 ].join('\n'))
 writeFileSync(join(root,'.env'),'TOKEN=canary_token_643')
 const home=join(dir,'private')
 mkdirSync(home)
 const invoke=(name,...args)=>spawnSync(process.execPath,[join(import.meta.dirname,'tools.mjs'),'scan',root,join(dir,name),...args],
  {encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}})
 const canvas=join(dir,'review.html')
 const route=join(root,'app','api','orders','route.ts')
 mkdirSync(dirname(route),{recursive:true})
 writeFileSync(route,'export function POST(){return Response.json({},{status:400})}')
 const initial=scanProject(root).flow
 const record={...event(),revision:initial.evidence.revision,...initial.paths.find(p=>p.trace).trace,
  run:'7486'.repeat(16),reviewer:'bc56'.repeat(16)}
 sensitive.push(record.run,record.reviewer)
 writeFileSync(input,JSON.stringify({version:1,events:[record]}))
 const p=invoke('report.json','--incremental','--canvas',canvas,'--observations',input,'--trace-target','web')
 assert.equal(p.status,0,p.stderr)
 const packet=asEvidence('code','project',codeCommand(root,'submit',{budget:1200,'for-ai':true}))
 const stored=cacheStore(root,scopeKey({}),{home}).load()
 assert.equal(stored.state,'ready')
 writeFileSync(input,JSON.stringify({version:1,events:[{...event(),headers:sensitive}]}))
 const invalid=invoke('bad.json','--observations',input,'--trace-target','web')
 assert.notEqual(invalid.status,0)
 const outputs={scan:readFileSync(join(dir,'report.json')),canvas:readFileSync(canvas),cache:serialize(stored.value),
  logs:Buffer.from(p.stdout+p.stderr+invalid.stdout+invalid.stderr),packet:Buffer.from(JSON.stringify(packet))}
 const payload=JSON.parse(outputs.canvas.toString().match(/id="flow-data">([\s\S]+?)<\/script>/)[1])
 for(const result of [JSON.parse(outputs.scan).flow,payload]){
  const [link]=result.observations.links
  assert.equal(link.run,'run-1')
  assert.equal(link.reviewer,'reviewer-2')
 }
 const leaks=[]
 for(const [name,buffer] of Object.entries(outputs))for(const value of sensitive)if(buffer.includes(value))leaks.push(name+':'+sensitive.indexOf(value))
 assert.deepEqual(leaks,[])
 const {flow,row}=scenario(t)
 observeFlow(flow,{events:[row],target:'web'})
 assert.ok(!JSON.stringify(flow.observations).includes(row.reviewer)&&!JSON.stringify(flow.observations).includes(row.run))
})
