import test from 'node:test'
import assert from 'node:assert/strict'
import {architectureProfile} from './scan-architecture.mjs'

test('multiple framework candidates retain manifest and import provenance without inferring execution',()=>{
 const files={
  'web/package.json':'{"dependencies":{"next":"x"}}',
  'api/package.json':'{"dependencies":{"express":"x"}}',
  'other/server.py':'from fastapi import FastAPI as API\napp = API()',
  'tests/unit.py':'import fastapi',
  'plain/x.py':'# import fastapi\n"""\nfrom fastapi import FastAPI\n"""\nprint("example")'
 }
 const profile=paths=>architectureProfile(paths,p=>files[p],new Set())
 assert.deepEqual(profile(Object.keys(files)).frameworks,[
  {name:'Next.js',source:'web/package.json',via:'manifest'},
  {name:'Express',source:'api/package.json',via:'manifest'},
  {name:'FastAPI',source:'other/server.py',via:'import'}
 ])
 assert.equal(profile(['plain/x.py','tests/unit.py']).frameworks,undefined)
 assert.equal(profile(['plain/x.py']).technologies.includes('FastAPI'),false)
})

import {scanScope} from './scan-scope.mjs'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-framework-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [file,body] of Object.entries(files)){
  const target=join(root,file)
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,body)
 }
 return root
}
test('framework provenance stays within product boundaries and ignores test helpers',t=>{
 const files={'apps/site/package.json':'{"dependencies":{"next":"x"}}','apps/site/test/helpers.py':'import fastapi',
  'services/api/server.py':'import os, fastapi as fa','apps/worker/package.json':'{"dependencies":{"express":"x"}}'}
 const root=fixture(t,files)
 const scope=scanScope(Object.keys(files),{},['all'],root)
 scope.describe(root,{},new Set())
 const profiles=Object.fromEntries(scope.report.boundaries.filter(b=>b.frameworks).map(b=>[b.root,b.frameworks.map(f=>f.name)]))
 assert.deepEqual(profiles,{'apps/site':['Next.js'],'services/api':['FastAPI'],'apps/worker':['Express']})
})

import {scanRoutes} from './route-scan.mjs'
import {syntaxProgram} from './syntax-program.mjs'
import {contractObservations} from './contract-observations.mjs'
const inspect=files=>contractObservations(syntaxProgram(new Map(Object.entries(files))))
test('Next App Router links verb aliases and route groups to the active source only',t=>{
 const path='web/src/app/(staff)/api/books/[isbn]/route.ts'
 const files={[path]:'const save=()=>Response.json({ok:true})\nexport {save as POST}\nexport function GET(){return Response.json({})}',
  ['archive/'+path]:'export function DELETE(){}','web/app/archive/route.ts':'export function HEAD(){}'}
 const routes=scanRoutes(fixture(t,files))
 assert.deepEqual(routes.endpoints.find(e=>e.source===path).methods,['GET','POST'])
 assert.equal(routes.endpoints.length,2)
 const rows=inspect(files).handlers
 assert.deepEqual(rows.map(h=>[h.route,h.method,h.name]).sort(),[['/api/books/:isbn','GET','GET'],['/api/books/:isbn','POST','save'],['/archive','HEAD','HEAD']])
 assert.equal(rows.find(h=>h.method==='POST').line,2)
})

test('a suffix resembling route and archived policy callbacks do not declare routes',()=>{
 const rows=inspect({'app/api/reroute.ts':'function save(){} export {save as POST}',
  'archive/app/api/books/route.ts':'export const GET=withApiGuard(async ()=>Response.json({}))'}).handlers
 assert.deepEqual(rows,[])
})

test('direct method identity comes from the named export',()=>{
 const rows=inspect({'app/api/books/route.ts':'export const GET=function getBook(){};export default function POST(){}'}).handlers
 assert.deepEqual(rows.map(h=>h.method),['GET'])
})

import {scanProject} from './scan-project.mjs'
test('Express follows two nested prefixes and imported router aliases, never unmounted routers',t=>{
 const files={
 'app.ts':"import express from 'express'; import {books as b} from './books';const app=express(); const v=express.Router(); app.use('/v1',v);v.use('/public',b);const a=express.Router();a.get('/books',function admin(){});app.use('/admin',a)",
 'books.ts':"import {Router as R} from 'express'; export const books=R();books.get('/books',function list(){});books.post('/books',function add(){});const unused=R();unused.get('/books',function hidden(){})"}
 const rows=inspect(files).handlers
 assert.deepEqual(rows.map(h=>[h.route,h.name]).sort(),[['/admin/books','admin'],['/v1/public/books','add'],['/v1/public/books','list']])
 assert.deepEqual(rows.find(h=>h.name==='list').mounts.map(m=>m.prefix),['/v1','/public'])
 const scan=scanProject(fixture(t,files))
 assert.deepEqual(scan.endpoints.filter(e=>e.registration?.framework==='Express').map(e=>e.route).sort(),['/admin/books','/v1/public/books','/v1/public/books'])
 assert.deepEqual(rows.find(h=>h.name==='add').mounts.map(m=>[m.path,m.line]),[['app.ts',1],['app.ts',1]])
 assert.deepEqual(scan.operations.map(o=>o.name).sort(),['GET /admin/books','GET /v1/public/books','POST /v1/public/books'])
 for(const op of scan.operations)assert.ok(scan.flow.edges.some(e=>e.from===op.id&&e.kind==='handle'))
})

test('FastAPI resolves include_router alias and decorator symbol, excluding detached handlers',t=>{
 const scan=scanProject(fixture(t,{
 'server.py':"from fastapi import FastAPI as App\nfrom books import router as pages\napp=App()\napp.include_router(pages,prefix='/v2')",
 'books.py':"from fastapi import APIRouter as R\nrouter=R(prefix='/books')\n@router.get('/{id}')\nasync def view(id): return id\nother=R()\n@other.get('/hidden')\ndef hidden(): pass"
 }))
 assert.deepEqual(scan.operations.map(o=>o.name),['GET /v2/books/:id'])
 const h=scan.syntax.handlers[0]
 assert.equal(scan.syntax.symbols.find(s=>s.id===h.id).name,'view')
 assert.equal(h.mounts[0].line,4)
 assert.ok(scan.flow.edges.some(e=>e.from===scan.operations[0].id&&e.to===h.id))
 assert.ok(scan.syntax.limits.some(l=>l.includes('application mount')))
})

test('FastAPI constructor shadows and routes declared after a local router include stay unconfirmed',t=>{
 const scan=scanProject(fixture(t,{
  'shadow.py':"from fastapi import FastAPI as App\nApp = FakeApp\napp=App()\n@app.get('/fake')\ndef fake(): pass",
  'late.py':"from fastapi import APIRouter, FastAPI\na=FastAPI()\nr=APIRouter()\n@r.get('/ok')\ndef ok(): pass\na.include_router(r)\n@r.get('/late')\ndef late(): pass"}))
 assert.deepEqual(scan.operations.map(o=>o.path),['/ok'])
 assert.ok(scan.syntax.limits.some(l=>l.includes('after include_router')))
})

test('keyword includes, empty prefix and empty path preserve parent mounting while shadows stay unresolved',t=>{
 const scan=scanProject(fixture(t,{'main.py':"from fastapi import FastAPI, APIRouter\napp=FastAPI()\nr=APIRouter(prefix='')\n@r.get(path='')\ndef index(): pass\napp.include_router(router=r,prefix='/books')\nfake=FastAPI()\nclass fake: pass\n@fake.post('/hidden')\ndef hidden(): pass"}))
 assert.deepEqual(scan.operations.map(o=>o.name),['GET /books'])
})

test('registered workers, schedules and CLI actions have distinct non-UI entry points',t=>{
 const scan=scanProject(fixture(t,{'entry.ts':[
  "import {Worker as Consumer} from 'bullmq'; import cron from 'node-cron';import {program} from 'commander'",
  "function work(){} function unusedWorker(){} function nightly(){} function run(){}",
  "new Consumer('PRIVATE_QUEUE',work);cron.schedule('PRIVATE_CRON',nightly);program.action(run)",
  "function Worker(){};new Worker('ignore',unusedWorker);const fake={action(){}};fake.action(unusedWorker)"
 ].join('\n')}))
 const labels=new Map(scan.flow.nodes.map(n=>[n.id,n.label]))
 const dispatch=scan.flow.edges.filter(e=>e.kind==='dispatch').map(e=>[labels.get(e.from),labels.get(e.to)]).sort()
 assert.deepEqual(dispatch,[['CLI · action','run'],['Queue · Worker','work'],['Schedule · cron','nightly']])
 assert.doesNotMatch(JSON.stringify(scan.flow),/PRIVATE_/)
})

test('namespace imports and commander subcommands resolve but shadowed receivers do not',t=>{
 const {flow}=scanProject(fixture(t,{'jobs.ts':[
  "import * as cron from 'node-cron';import * as mq from 'bullmq';import {program as cli} from 'commander'",
  "function task(){};cron.schedule('x',task);new mq.Worker('y',task);cli.command('z').action(task)",
  "new mq.Worker('a',undefined);new mq.Worker('b',null)",
  "function shadow(cron,mq,cli){cron.schedule('x',task);new mq.Worker('y',task);cli.command('z').action(task)}"
 ].join('\n')}))
 for(const node of flow.nodes.filter(n=>n.kind==='event'))assert.ok(flow.paths.some(p=>p.from===node.id&&p.confidence==='candidate'))
 assert.deepEqual(flow.nodes.filter(n=>n.kind==='event').map(n=>n.label).sort(),['CLI · action','Queue · Worker','Schedule · cron'])
})

test('ordered middleware has separate terminal denials and never assumes an unresolved continuation',t=>{
 const {flow}=scanProject(fixture(t,{'app.ts':[
  "import express from 'express';const app=express()",
  "function access(req,res,next){if(!req.user)return res.status(403).json({});next()}",
  "function policy(req,res,next){return next()}",
  "function write(req,res){res.json({ok:true})}",
  "app.post('/books',access,policy,write)",
  "app.get('/uncertain',externalGuard,write)",
  "app.delete('/always',(req,res)=>{return res.status(401).end()},write)"
 ].join('\n')}))
 const labels=new Map(flow.nodes.map(n=>[n.id,n.label]))
 const paths=flow.paths.map(p=>p.nodes.map(id=>labels.get(id)).join('>'))
 assert.ok(paths.includes('POST /books>Middleware 1>HTTP 403'))
 assert.ok(paths.includes('POST /books>Middleware 1>Middleware 2>write'))
 assert.ok(paths.includes('GET /uncertain>Middleware 1>Continuation not verified'))
 assert.ok(paths.includes('DELETE /always>Middleware 1>HTTP 401'))
 assert.ok(paths.filter(p=>/HTTP|always|uncertain/.test(p)).every(p=>!p.includes('write')))
})

test('mounted guards honor registration order for inferred and mapped same-verb routes',t=>{
 const files={'app.ts':[
  "import express from 'express';const app=express();const r=express.Router()",
  "function go(req,res,next){next()}",
  "const stop=(req,res)=>res.status(401).end()",
  "function read(req,res){return res.json({})}",
  "r.get('/open',read);r.use('/closed',stop);r.get('/closed',read)",
  "app.use(go);app.use('/api',go,r);app.use(stop)"
 ].join('\n')}
 const root=fixture(t,files)
 const endpoints=['open','closed'].map((name,i)=>({id:'API-'+i,name,path:'/api/'+name,method:'GET',source:'app.ts',kind:'api'}))
 for(const model of [{},{endpoints}]){
  const {flow}=scanProject(root,{model})
  const labels=new Map(flow.nodes.map(n=>[n.id,n.label]))
  const paths=flow.paths.map(p=>p.nodes.map(id=>labels.get(id)).join('>'))
  assert.ok(paths.includes('GET /api/open>Middleware 1>Middleware 2>read'),JSON.stringify(paths))
  assert.ok(paths.includes('GET /api/closed>Middleware 1>Middleware 2>Middleware 3>HTTP 401'))
  assert.ok(paths.every(p=>!p.includes('closed')||!p.includes('read')))
 }
})

import {codeCommand} from './code-command.mjs'
import {codeIndex} from './code-index.mjs'
import {flowIndex} from './flow-canvas.mjs'
import {mappedAnalysis} from './contract-checks.mjs'
import {readCode} from './code-view.mjs'
import {renderFlow} from './flow-export.mjs'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const profiles={
 'Next.js':{
  'app/items/route.ts':"export function GET(req){if(!req.ok)return Response.json({},{status:403});return Response.json({},{status:200})}",
  'app/(a)/unresolved/route.ts':'export function GET(){}','app/(b)/unresolved/route.ts':'export function GET(){}'
 },
 'Express':{
  'server.ts':"import express from 'express';const app=express();app.get('/items',function list(req,res){if(!req.ok)return res.status(403).json({});return res.status(200).json({})});app.get('/unresolved',function a(){});app.get('/unresolved',function b(){})"
 },
 'FastAPI':{
  'server.py':[
   "from fastapi import FastAPI, HTTPException","from fastapi.responses import JSONResponse","app=FastAPI()",
   "@app.get('/items')","def items(ok):","    if not ok: raise HTTPException(status_code=403)","    return JSONResponse({},status_code=200)",
   "@app.get('/unresolved')","def other(): return None","@app.get('/unresolved')","def another(): return None"
  ].join('\n')
 }
}
for(const [name,files] of Object.entries(profiles))test(name+' evidence agrees across CLI, mapped Studio, export and code query',async t=>{
 const root=fixture(t,files)
 const out=mkdtempSync(join(tmpdir(),'genora-cross-'))
 const target=join(out,'scan.json')
 t.after(()=>rmSync(out,{recursive:true,force:true}))
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'tools.mjs'),'scan',root,target],{encoding:'utf8'})
 assert.equal(run.status,0,run.stderr)
 const scan=JSON.parse(readFileSync(target,'utf8'))
 const op=scan.operations.find(o=>o.path==='/items')
 assert.ok(op)
 const model={schemaVersion:2,endpoints:[op]}
 const inv={root:join(root,'.room'),entries:Object.keys(files).map(source=>({source,type:'code'}))}
 const mapped=mappedAnalysis(model,inv,true).flow
 const html=await renderFlow(mapped)
 const offline=JSON.parse(html.match(/id="flow-data">([\s\S]+?)<\/script>/)[1])
 const idx=codeIndex(scan)
 const codes=flow=>flow.paths.filter(p=>p.from===op.id).map(p=>flow.nodes.find(n=>n.id===p.to).status).filter(Boolean).sort()
 for(const flow of [scan.flow,mapped,offline]){
  assert.deepEqual(codes(flow),[200,403])
  assert.ok(flowIndex(flow).byId.has(op.id))
 }
 for(const x of [idx,readCode(offline)])assert.ok(x.nodes.some(n=>n.id===op.id))
 const packet=codeCommand(root,op.id,{budget:'1200','for-ai':true})
 assert.equal(packet.records.find(r=>r.selected).selected.id,op.id)
 const uncertain=scan.operations.filter(o=>o.path==='/unresolved')
 assert.ok(uncertain.length>=1)
 assert.ok(uncertain.length>1||scan.flow.edges.some(e=>e.from===uncertain[0].id&&e.confidence==='unmapped'))
})
