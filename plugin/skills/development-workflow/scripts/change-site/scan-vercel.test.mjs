import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {walkSources} from './route-scan-files.mjs'
import {scanRoutes} from './route-scan.mjs'
import {vercelEndpoints} from './scan-vercel.mjs'

function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-functions-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,body] of Object.entries(files)){
  const target=join(root,path)
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,body)
 }
 return root
}
function inspect(root,options){
 const files=[],limits=new Set()
 walkSources(root,path=>files.push(path),()=>{},limits)
 return {entries:vercelEndpoints(root,files,{limits,...options}),limits}
}
const config='{"framework":"vite"}'
const direct=`export default function endpoint(req,res) {
 if (req.method !== 'GET') return res.status(405).end()
 return res.status(200).end()
}`
const factory=`import { dispatch } from './guard.mjs'
export function create(action){
 return (req, res) => {
  if (!req.headers) { return res.status(403).end() }
  return dispatch(req, res, handlers[action])
 }
}`
const guard=`export async function dispatch(request,response,handle){
 if (request.method !== "POST") {
  response.setHeader("Allow", "POST")
  return send(response,405,{})
 }
 return await handle(request,response)
}`
const client=`import { create as make } from '../lib/factory.mjs'
export default make("UNPUBLISHED_SELECTOR")`

test('Vercel entry points follow an imported factory to an explicit method guard and a local re-export',t=>{
 const root=fixture(t,{
  'vercel.json':config,
  'api/join.js':client,
  'api/leave.js':client.replace('UNPUBLISHED_SELECTOR','another'),
  'lib/factory.mjs':factory,'lib/guard.mjs':guard,
  'api/messages/[id].ts':"export { serve as default } from '../../lib/messages.mjs'",
  'lib/messages.mjs':`throw Error("must not execute")
export async function serve(req,res){
 try{
  if(req.method !== 'GET' && req.method !== 'POST'){
   res.setHeader("Allow","GET, POST")
   return fail(405, "invalid")
  }
  if(req.method === "GET") return send()
  return save()
 }catch{}
}`
 })
 const {endpoints}=scanRoutes(root)
 const index=new Map(endpoints.map(r=>[r.route,r]))
 assert.deepEqual([...index.keys()].sort(),['/api/join','/api/leave','/api/messages/[id]'])
 for(const name of ['join','leave']){
  const item=index.get('/api/'+name)
  assert.equal(item.source,'api/'+name+'.js')
  assert.deepEqual(item.methods,['POST'])
  assert.deepEqual(item.handler,{path:'lib/factory.mjs',symbol:'create',line:2,factory:true})
  assert.deepEqual(item.guard,{path:'lib/guard.mjs',symbol:'dispatch',line:2})
  assert.equal(item.confidence,'convention')
 }
 const detail=index.get('/api/messages/[id]')
 assert.deepEqual(detail.methods,['GET','POST'])
 assert.deepEqual(detail.handler,{path:'lib/messages.mjs',symbol:'serve',line:2})
 assert.deepEqual(detail.guard,{path:'lib/messages.mjs',symbol:'serve',line:4})
 assert.doesNotMatch(JSON.stringify(endpoints),/UNPUBLISHED_SELECTOR|must not execute/)
})

test('Vercel inference respects configuration, selected products and excluded names',t=>{
 const root=fixture(t,{
  'api/unrelated.js':direct,'apps/client/vercel.json':config,'apps/client/api/book.js':direct,
  'apps/client/api/_internal.js':direct,'apps/client/api/_shared/worker.js':direct,
  'apps/client/api/mock.test.js':direct,'apps/client/api/credentials.ts':direct,
  'apps/client/api/plain.ts':'export function helper(req,res){ return res.status(405) }',
  'apps/client/api/tests/hidden.mjs':direct,'apps/client/api/types.d.ts':'export default function f():void',
  'apps/server/vercel.json':config,'apps/server/api/other.js':direct,
  'apps/client/other/api/inner.ts':direct
 })
 const product=path=>path.split('/').slice(0,2).join('/')
 const {entries}=inspect(root,{product,include:p=>!p.startsWith('apps/server/')})
 assert.deepEqual(entries.map(e=>[e.source,e.methods]),[['apps/client/api/book.js',['GET']]])
 assert.deepEqual(inspect(root,{include:p=>!p.endsWith('vercel.json')}).entries,[])
 assert.deepEqual(inspect(fixture(t,{'api/book.js':direct})).entries,[])
 assert.deepEqual(inspect(fixture(t,{'vercel.json':'{','api/book.js':direct})).entries,[])
})

test('Vercel methods stay unknown for ambiguous, dynamic, incidental and hidden guards',t=>{
 const root=fixture(t,{
  'vercel.json':config,'api/duplicate.js':direct,'api/duplicate.ts':direct.replace('GET','DELETE'),
  'api/private.js':"export { serve as default } from '../private/handler.js'",
  'private/handler.js':direct.replace('default function endpoint','function serve'),
  'api/alias.js':"export { serve as default } from '../lib/ambiguous'",
  'lib/ambiguous.ts':direct.replace('default function endpoint','function serve'),
  'lib/ambiguous.js':direct.replace('default function endpoint','function serve'),
  'api/optional.js':direct.replace('if (req.method','if (enabled) if (req.method'),
  'api/mutated.js':direct.replace('if (req.method','req.method = custom; if (req.method'),
  'api/other.js':direct.replace('req.method','other.method'),
  'api/computed.js':direct.replace("'GET'",'allowedVerb'),
  'api/denied.js':direct.replace('!==','==='),
  'api/bad-status.js':direct.replace('405','403'),
  'api/nested.js':`export default function run(req,res) {
   const note="if (req.method !== 'PUT') return res.status(405).end()"
   // if(req.method !== 'PATCH') return res.status(405).end()
   function unrelated(req) { if(req.method !== 'POST') return res.status(405).end() }
  }`,
  'api/delegated.js':client,'lib/factory.mjs':factory,'lib/guard.mjs':guard
 })
 const {entries,limits}=inspect(root,{include:p=>p!=='lib/guard.mjs'})
 assert.ok(entries.some(e=>e.route==='/api/delegated'))
 assert.ok(entries.every(e=>!e.methods.length&&!e.handler&&!e.guard))
 assert.ok([...limits].some(s=>s.includes('Conflicting Vercel')))
 assert.doesNotMatch(JSON.stringify(entries),/UNPUBLISHED_SELECTOR/)
})

test('a Vercel factory cannot borrow a guard from a different product or a shadowed import',t=>{
 const files={'vercel.json':config,'api/run.js':client,'lib/factory.mjs':factory,'lib/guard.mjs':guard}
 const across=inspect(fixture(t,files),{product:p=>p==='lib/guard.mjs'?'neighbor':'.'})
 assert.deepEqual(across.entries[0].methods,[])
 for(const code of [
  factory.replace('create(action)','create(dispatch)'),
  factory.replace('dispatch(req, res','dispatch(other, res'),
  factory.replace('return dispatch','const dispatch=custom;return dispatch'),
  factory.replace('return dispatch','return unknown')
 ]){
  const {entries}=inspect(fixture(t,{...files,'lib/factory.mjs':code}))
  assert.deepEqual(entries[0].methods,[])
 }
})

test('impact reaches the entry file and shared method guard without asserting runtime dispatch',async t=>{
 const {codeImpact}=await import('./scan-impact.mjs')
 const {scanProject}=await import('./scan-project.mjs')
 const root=fixture(t,{'vercel.json':config,'api/join.js':client,'api/leave.js':client,
  'lib/factory.mjs':factory,'lib/guard.mjs':guard})
 const input={render:()=>({}),manifest:{rows:[]},inputs:new Map()}
 const scan=scanProject(root)
 assert.equal(scan.operations.length,2)
 assert.deepEqual(scan.callGraph.entries.map(e=>e.entrySource).sort(),['api/join.js','api/leave.js'])
 assert.ok(scan.callGraph.entries.every(e=>e.entry==='lib/factory.mjs#create'&&
   e.methodGuard.path==='lib/guard.mjs'&&e.limits.some(v=>v.includes('Runtime handler selection'))))
 assert.deepEqual(codeImpact(root,input,{},['api/leave.js']).operations.map(o=>o.route),['/api/leave'])
 assert.deepEqual(codeImpact(root,input,{},['lib/guard.mjs']).operations.map(o=>o.route).sort(),['/api/join','/api/leave'])
 assert.deepEqual(codeImpact(root,input,{},['unrelated.mjs']).operations,[])
})
