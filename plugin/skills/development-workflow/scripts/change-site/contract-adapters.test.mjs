import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanRoutes} from './route-scan.mjs'
import {syntaxProgram} from './syntax-program.mjs'
import {contractObservations} from './contract-observations.mjs'
import {httpContracts} from './contract-http.mjs'

function inspect(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-adapter-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(const [path,code] of Object.entries(files)){
  const f=join(root,path)
  mkdirSync(dirname(f),{recursive:true})
  writeFileSync(f,code)
 }
 const scan=scanRoutes(root),ctx=syntaxProgram(new Map(Object.entries(files)))
 const observations=contractObservations(ctx,scan)
 assert.doesNotMatch(JSON.stringify(observations),/DO_NOT_ECHO/)
 return {scan,ctx,observations}
}

test('an imported JSON client must forward the actual path, method and body bindings',()=>{
 const lib=[
  "export async function api(path,{method='GET',body,signal}={}){",
  ' let res',
  ' try{res=await fetch(path,{method,signal,headers:{...headers},body:body!==undefined?JSON.stringify(body):undefined})}',
  ' catch(e){throw e}',
  ' return res.json()',
  '}'
 ].join('\n')
 const client=[
  "import {api as send} from './lib.js'",
  "send('/api/orders')",
  "send('/api/items',{method:'POST',body:{count:2,name:'DO_NOT_ECHO'}})",
  "send('/api/unknown',{method:choose(),body:{count:3}})",
  "function shadow(send){send('/api/fake')}"
 ].join('\n')
 const inspect=body=>contractObservations(syntaxProgram(new Map([['client.js',client],['lib.js',body]])))
 const report=inspect(lib)
 assert.deepEqual(report.requests.map(x=>[x.path,x.route,x.method,x.line]),[
  ['client.js','/api/orders','GET',2],['client.js','/api/items','POST',3]
 ])
 assert.deepEqual(report.requests[1].fields,{count:'number',name:'string'})
 assert.doesNotMatch(JSON.stringify(report),/DO_NOT_ECHO/)
 for(const changed of [
  lib.replace('JSON.stringify(body)','JSON.stringify({different:true})'),
  lib.replace('let res',"method='POST';let res"),
  lib.replace('fetch(path','fetch(unknown')
 ])assert.deepEqual(inspect(changed).requests,[])
})

test('worker responses require a discovered registration and a bound Response serializer',t=>{
 const files={
  'worker/index.js':[
   "import {serve} from './transport.js'",
   "export default {async fetch(req,env){ const url=new URL(req.url); if(url.pathname.startsWith('/api/')) return serve(req,env); return env.ASSETS.fetch(req) }}"
  ].join('\n'),
  'worker/http.js':[
   'export const routes=[];',
   'export function route(method,pattern,handler){const re=new RegExp(pattern);routes.push({method,re,handler})}',
   "export function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{...headers}})}"
  ].join('\n'),
  'worker/transport.js':[
   "import {route,routes,json as reply} from './http.js';",
   "route('POST','/api/orders',async (input)=>{",
   " if(!input) return reply({error:'DO_NOT_ECHO'},422)",
   " return reply({id:1})",
   '});',
   "export async function serve(req,env){const url=new URL(req.url);const item=routes.map(r=>({r,m:r.method===req.method&&url.pathname.match(r.re)})).find(x=>x.m);return item.r.handler(req)}"
  ].join('\n')
 }
 const {scan,ctx,observations}=inspect(t,files)
 assert.deepEqual(observations.handlers.map(h=>[h.route,h.method,h.status,h.responseLine]),[
  ['/api/orders','POST',422,3],['/api/orders','POST',200,4]
 ])
 assert.deepEqual(observations.handlers[1].response,{id:'number'})
 assert.deepEqual(contractObservations(ctx).handlers,[])
 const changed=syntaxProgram(new Map(Object.entries({...files,'worker/http.js':files['worker/http.js'].replace('JSON.stringify(data)','JSON.stringify(other)')})))
 assert.ok(contractObservations(changed,scan).handlers.every(h=>!h.response))
})

test('hosted default exports use verified methods, delegated guards and bound response helpers only',t=>{
 const {scan,observations}=inspect(t,{
  'vercel.json':'{"framework":"vite"}',
  'api/list.js':"export default function list(req,res){ if(req.method!=='GET') return res.status(405).end(); return res.json({count:1}) }",
  'api/no-guard.js':'export default function unknown(req,res){return res.json({no:true})}',
  'api/save.js':"export {save as default} from '../lib/save.js'",
  'lib/save.js':[
   'function send(res,status,data){res.writeHead(status,{});res.end(JSON.stringify(data))}',
   "export function save(req,res){ if(req.method!=='POST') return send(res,405,{})",
   " return send(res,201,{created:true})",
   '}'
  ].join('\n'),
  'api/session.js':"import {create} from '../lib/session.js'; export default create('DO_NOT_ECHO')",
  'lib/session.js':[
   "import {allow} from './guard.js'",
   'export function create(name){ return (req,res)=>{return allow(req,res,handlers[name])} }'
  ].join('\n'),
  'lib/guard.js':"export function allow(req,res,run){ if(req.method!=='PATCH') return res.status(405).end(); return run(req,res) }"
 })
 const h=observations.handlers
 assert.equal(h.some(row=>row.route==='/api/no-guard'),false)
 assert.deepEqual(h.find(row=>row.route==='/api/list')?.response,{count:'number'})
 assert.equal(h.find(row=>row.route==='/api/session')?.method,'PATCH')
 const saved=h.find(row=>row.status===201)
 assert.equal(saved.handlerPath,'lib/save.js')
 assert.equal(saved.method,'POST')
 assert.deepEqual(saved.response,{created:'boolean'})
 const issues=[]
 httpContracts({scan,observations,owner:()=>'.',limit:()=>{},emit:row=>issues.push(row),
  model:{endpoints:[{id:'SAVE',method:'POST',source:'api/save.js',path:'/api/save',response:'created: string'}]}})
 const issue=issues.find(x=>x.code==='response-type')
 assert.equal(issue.path,'lib/save.js')
 assert.equal(issue.line,3)
})
