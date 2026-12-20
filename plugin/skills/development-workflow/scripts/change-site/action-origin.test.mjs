
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'
function run(t,files,options){
 const root=mkdtempSync(join(tmpdir(),'genora-origin-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [file,body] of Object.entries(files)){
  const target=join(root,file)
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,body)
 }
 return scanProject(root,options)
}
test('identical captions and shared callback preserve screen and syntax ownership',t=>{
 const body="import {save} from '../../save';export default function Page(){return <><button onClick={save}>Save</button><button>Save</button></>}"
 const scan=run(t,{'app/a/page.tsx':body,'app/b/page.tsx':body,'save.ts':'export function save(){}'})
 const events=scan.flow.nodes.filter(n=>n.kind==='event')
 assert.equal(events.length,2)
 assert.equal(new Set(events.map(n=>n.ownerId)).size,2)
 assert.equal(new Set(events.map(n=>n.id)).size,2)
 for(const event of events){
  const screen=scan.screens.find(s=>event.source.startsWith(s.source+':'))
  assert.deepEqual(event.screenIds,[screen.id])
  assert.ok(event.column>1)
  const dispatch=scan.flow.edges.filter(e=>e.kind==='dispatch'&&e.from===event.id)
  assert.equal(dispatch.length,1)
  assert.equal(scan.flow.nodes.find(n=>n.id===dispatch[0].to).label,'save')
  assert.ok(scan.flow.paths.some(p=>p.from===event.id))
 }
 assert.equal(new Set(scan.flow.edges.filter(e=>e.kind==='dispatch').map(e=>e.to)).size,1)
})

test('a proposed screen to component relation cannot assert direct event ownership',t=>{
 const {flow}=run(t,{'panel.tsx':'export function Panel(){return <button onClick={()=>true}/>}'},
  {model:{screens:[{id:'SCR-1',name:'A',route:'/a',source:'panel.tsx'}]}})
 assert.ok(flow.edges.some(e=>e.kind==='render'&&e.confidence==='candidate'))
 assert.equal(flow.nodes.find(n=>n.kind==='event').screenIds,undefined)
})

test('two transparent wrappers, re-export and separate callers retain the original HTTP operation',t=>{
 const {flow}=run(t,{
 'lib.ts':'export function send(path,init){return fetch(path,init)}',
 'public.ts':"export {send as client} from './lib'",
 'api.ts':"import {client} from './public';export const api=(url,opts)=>client(url,opts)",
 'app/page.tsx':[
  "import {api} from '../api'",
  "function save(){return api('/books',{method:'POST'})}",
  "function read(){return api('/books')}",
  "function recurse(url){return recurse(url)}",
  "function fake(url){return Promise.resolve(url)}",
  "function ignored(){fake('/books');recurse('/books')}",
  "export default function Home(){return <><button onClick={save}/><button onClick={read}/><button onClick={ignored}/></>}"
 ].join('\n'),
 'app/books/route.ts':'export function GET(){};export function POST(){}'
 })
 const labels=new Map(flow.nodes.map(n=>[n.id,n.label]))
 assert.deepEqual(flow.edges.filter(e=>e.kind==='request').map(e=>[labels.get(e.from),labels.get(e.to)]).sort(),
  [['read','GET /books'],['save','POST /books']])
})

import {syntaxProgram} from './syntax-program.mjs'
import {contractObservations} from './contract-observations.mjs'
const inspect=text=>contractObservations(syntaxProgram(new Map([['client.ts',text]])))
test('discarded options cannot carry a POST through a one-argument helper',()=>{
 assert.deepEqual(inspect("function send(p){return fetch(p)};const api=(p,opts)=>send(p,opts);api('/books',{method:'POST'})").requests,[])
})

test('calling a generator does not run its body and independent wrappers keep their URL',()=>{
 const {requests}=inspect("function* lazy(p){return fetch(p)};lazy('/x');const get=p=>fetch(p);const next=p=>get(p);next('/a');next('/b')")
 assert.deepEqual(requests.map(r=>r.route),['/a','/b'])
})

test('local URL patterns distinguish parameters, uncertain segments and configured origins without values',()=>{
 const report=inspect([
  "const account='PRIVATE_abcdef'",
  "fetch(`/api/books/${account}?s=PRIVATE_TOKEN`)",
  "fetch('/api/'+user.id+'/orders')",
  "fetch(config.base+'/v1/users/'+choose())",
  "fetch('https://PRIVATE_HOST/docs')"
 ].join('\n'))
 const parts=report.patterns.map(r=>[r.line,r.origin,...r.segments.map(s=>s.value||s.kind)])
 assert.deepEqual(parts,[[2,'local','api','books','parameter'],[3,'local','api','parameter','orders'],[4,'configured','v1','users','unknown'],[5,'external']])
 assert.equal(report.requests.length,0)
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|choose|user\.id/)
})

test('constant folding cannot restore substituted values or configured bases through aliases',()=>{
 const report=inspect([
  "const account='alice_demo',p='/api/'+account,base='/tenant_demo'",
  "fetch(p);fetch(('/api/'+account));fetch(base+'/users');fetch(`/api/${'alice_demo'}`)"
 ].join('\n'))
 assert.equal(report.requests.length,0)
 assert.doesNotMatch(JSON.stringify(report),/alice_demo|tenant_demo/)
})

test('unverified origin retains suffix, relative API and literal marker remain distinguishable',()=>{
 const {patterns}=inspect("fetch(userInput+'/orders');fetch('./api/'+id);fetch('/api/:id')")
 assert.deepEqual(patterns.map(r=>[r.origin,...r.segments.map(s=>s.value||s.kind)]),[
  ['unknown','orders'],['relative','api','parameter'],['local','api','unknown']])
})

test('same-line calls with distinct verbs, input shapes and products keep distinct evidence',t=>{
 const files={}
 for(const app of ['alpha','beta']){
  const base='apps/'+app+'/app/'
  files[base+'page.tsx']="function load(){fetch('/items')} function create(){fetch('/items',{method:'POST',body:JSON.stringify({name:'dummy'})})} function edit(){fetch('/items',{method:'POST',body:JSON.stringify({id:12})})} export default function Page(){return <><button onClick={load}/><button onClick={create}/><button onClick={edit}/></>}"
  files[base+'items/route.ts']='export function GET(){} export function POST(){}'
 }
 const scan=run(t,files,{products:['all']})
 const nodes=new Map(scan.flow.nodes.map(n=>[n.id,n]))
 const requests=scan.flow.edges.filter(e=>e.kind==='request')
 assert.equal(requests.length,6)
 for(const e of requests){
  const a=nodes.get(e.from),b=nodes.get(e.to)
  assert.equal(a.source.split('/')[1],b.source.split('/')[1])
  assert.equal(b.label,a.label==='load'?'GET /items':'POST /items')
  assert.equal(e.site.ownerId,e.from)
  const file=a.source.split(':')[0]
  const evidence=contractObservations(syntaxProgram(new Map([[file,files[file]]]))).requests
   .find(q=>q.path===file&&q.line===e.site.line&&q.column===e.site.column)
  assert.deepEqual(evidence.fields,{load:undefined,create:{name:'string'},edit:{id:'number'}}[a.label])
 }
 const rows=contractObservations(syntaxProgram(new Map([['page.tsx',files['apps/alpha/app/page.tsx']]]))).requests
 assert.equal(new Set(rows.map(r=>r.column)).size,3)
 assert.deepEqual(rows.map(r=>r.fields),[undefined,{name:'string'},{id:'number'}])
})

test('two calls to one route from a single owner remain separate in suggested paths',t=>{
 const {flow}=run(t,{'app/page.tsx':"export default function Home(){fetch('/books');fetch('/books');return <div/>}",
  'app/books/route.ts':'export function GET(){}'})
 const calls=flow.edges.filter(e=>e.kind==='request')
 assert.equal(calls.length,2)
 assert.deepEqual(new Set(flow.paths.flatMap(p=>p.sites||[]).map(x=>x.column)),new Set(calls.map(x=>x.site.column)))
})

test('wildcard, external and duplicate routes stay separate and explain the missing proof',t=>{
 const {flow}=run(t,{
  'app/page.tsx':"export default function Page(){fetch('/books');fetch('/other/page');fetch('https://PRIVATE_HOST/books');return <div/>}",
  'app/(staff)/books/route.ts':'export function GET(){}',
  'app/(member)/books/route.ts':'export function GET(){}',
  'app/other/[...path]/route.ts':'export function GET(){}'
 })
 const unknown=flow.nodes.filter(n=>n.label==='Request not mapped')
 assert.equal(unknown.length,3)
 assert.equal(unknown.find(x=>x.detail.includes('Multiple')).candidateIds.length,2)
 assert.equal(unknown.find(x=>x.detail.includes('Wildcard')).candidateIds.length,1)
 assert.equal(unknown.find(x=>x.detail.includes('External')).confidence,'unmapped')
 assert.ok(flow.edges.filter(e=>e.kind==='request').every(e=>unknown.some(n=>n.id===e.to)))
 assert.doesNotMatch(JSON.stringify(flow),/PRIVATE_HOST/)
})

test('a dynamic wildcard prefix competes with an ordinary operation until precedence is known',t=>{
 const {flow}=run(t,{
  'app/page.tsx':"export default function Page(){fetch('/org/1/docs');return <div/>}",
  'app/org/[id]/docs/route.ts':'export function GET(){}',
  'app/org/[id]/[...rest]/route.ts':'export function GET(){}'
 })
 assert.equal(flow.nodes.find(n=>n.label==='Request not mapped').candidateIds.length,2)
})
