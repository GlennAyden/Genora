import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {scanRoutes} from './route-scan.mjs'
import {walkSources} from './route-scan-files.mjs'

function scan(t,files,options){
 const root=mkdtempSync(join(tmpdir(),'genora-routes-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,source] of Object.entries(files)){
  const target=join(root,path)
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,source)
 }
 return scanRoutes(root,options)
}

test('custom router literals take priority over colocated component names',t=>{
 const {routeEvidence,candidates}=scan(t,{
  'App.jsx':"if (path === '/') return <Index/>; if (path === '/sign-in') return <SignIn/>; const m=matchPath('/results/:id', path)",
  'pages/SignIn.jsx':'',
  'admin/AdminApp.jsx':'if (path === "/admin" || path === "/admin/") return <Dashboard/>; if (matchPath("/admin/detail/:qid", path)) return <Detail/>',
  'admin/pages/Detail.jsx':'',
  'admin/pages/Dashboard.jsx':'',
  'index.html':''
 })
 assert.deepEqual(routeEvidence.map(x=>x.route).sort(),['/','/admin','/admin/detail/:qid','/results/:id','/sign-in'])
 assert.ok(routeEvidence.every(x=>x.confidence==='literal'&&x.source.endsWith('App.jsx')))
 assert.deepEqual(candidates.map(x=>x.route).sort(),['/Dashboard','/Detail','/SignIn'])
 assert.ok(candidates.every(x=>x.confidence==='low'))
})
test('guards, comments, embedded examples, expressions and dependencies are not route declarations',t=>{
 const {routeEvidence}=scan(t,{
  'src/App.tsx':[
   "if (path !== '/negative' || path.startsWith('/prefix/')) return null",
   "if (path === '/variable/' + id) return null",
   '// if (path === "/comment")',
   '/* matchPath("/example",path) */',
   'const example = "path === \'/sample\'"',
   'const other = state.path === "/outside"',
   'if (path === "/ok/") return <Page/>'
  ].join('\n'),
  'node_modules/lib/page.jsx':'<Route path="/unused"/>'
 })
 assert.deepEqual(routeEvidence,[{route:'/ok',source:'src/App.tsx',confidence:'literal'}])
})
test('file conventions and explicit route declarations survive in independent app roots',t=>{
 const {routeEvidence,candidates}=scan(t,{
  'client/App.jsx':'if (path === "/dashboard") return <View/>',
  'client/pages/View.jsx':'',
  'site/pages/index.tsx':'',
  'site/pages/account/[id].tsx':'',
  'site/pages/api/private.ts':'',
  'site/app/(public)/pricing/page.tsx':'',
  'other/routes/help/+page.svelte':'',
  'other/links.ts':'export const routes=[{path:"/teams"}]',
  'other/Routes.jsx':"<Route path='/home'/>"
 })
 assert.deepEqual(routeEvidence.map(x=>x.route).sort(),['/','/account/[id]','/dashboard','/help','/home','/pricing','/teams'])
 assert.deepEqual(candidates,[{route:'/View',source:'client/pages/View.jsx',confidence:'low'}])
})

test('API references stay out of screens and handlers override literal hints',t=>{
 const result=scan(t,{
  'src/guard.ts':"const x=[{path:'/api/orders/'},{path:'/api/not-mapped?token=ignored'}]; if(pathname === '/api/status') return null",
  'src/app/(staff)/api/orders/route.ts':"export async function GET() {} export const POST = withGuard(handler); // export function DELETE(){}",
  'src/app/health/route.js':'export {handler as GET, handler as HEAD}; const demo="export function PUT(){}"',
  'src/pages/api/status/index.ts':'export default function handler(req,res){}',
  'src/pages/api/[...slug].ts':'',
  'src/pages/users.tsx':'',
  'src/app/(public)/campaign/[slug]/page.tsx':''
 })
 assert.deepEqual(result.routeEvidence.map(x=>x.route).sort(),['/campaign/[slug]','/users'])
 assert.equal(result.endpoints.length,5)
 assert.deepEqual(result.endpoints.find(x=>x.route==='/api/orders'),{route:'/api/orders',source:'src/app/(staff)/api/orders/route.ts',methods:['GET','POST'],confidence:'convention'})
 assert.deepEqual(result.endpoints.find(x=>x.route==='/health').methods,['GET','HEAD'])
 assert.deepEqual(result.endpoints.find(x=>x.route==='/api/status').methods,[])
 assert.equal(result.endpoints.find(x=>x.route==='/api/not-mapped').confidence,'low')
 assert.ok(result.endpoints.some(x=>x.route==='/api/[...slug]'))
 assert.ok(!JSON.stringify(result).includes('token='))
})

test('Next redirects are separate candidates, without evaluating config, comments or query values',t=>{
 const config=[
  "throw Error('configuration must not run')",
  "module.exports={async redirects(){return [",
  "// {source:'/fake',destination:'/ok'},",
  "{ source: '/coba/:slug', destination: '/campaign/:slug', permanent: true },",
  "{ destination: '/?ref=private', source: '/x', permanent: false },",
  "{ source: '/dynamic', destination: '/article/' + id }",
  "]},async rewrites(){return [{source:'/rewrite',destination:'/other'}]}}"
 ].join('\n')
 const result=scan(t,{
  'next.config.js':config,
  'other/next.config.mjs':"export default {redirects:async()=>[{source:'/old',destination:'/new'}]}",
  'client/next.config.ts':"export default { redirects: async () => [{ 'source': '/start','destination': '/finish' }] }",
  'plain.js':config
 })
 assert.deepEqual(result.routeEvidence,[])
 assert.deepEqual(result.redirects.map(x=>x.from).sort(),['/coba/:slug','/old','/start','/x'])
 assert.deepEqual(result.redirects.find(x=>x.from==='/coba/:slug'),{from:'/coba/:slug',to:'/campaign/:slug',permanent:true,confidence:'literal',source:'next.config.js'})
 assert.equal(result.redirects.find(x=>x.from==='/x').to,'/')
 assert.ok(result.limits.some(x=>x.includes('redirect')))
})

test('walk reports eligible manifest and test names once without parsing unrelated or oversized bodies',t=>{
 const files=[]
 const result=scan(t,{
  'app.py':'path="/not-a-screen"',
  'src/login.tsx':'path="/login"',
  'tests/feature_test.dart':'',
  'package.json':'{}',
  '.env':'secret',
  'dist/compiled.js':'path="/ignored"',
  'huge.js':'path="/oversized"'+(' '.repeat(1024*1024))
 },{onFile:name=>files.push(name)})
 assert.deepEqual(files.sort(),['app.py','huge.js','package.json','src/login.tsx','tests/feature_test.dart'])
 assert.deepEqual(result.routeEvidence.map(x=>x.route),['/login'])
 assert.ok(result.limits.some(x=>x.includes('MiB')))
})

test('real scan excludes test fixtures and diagnostic requests from page counts',t=>{
 const s=scan(t,{
  'tests/unit/helper.test.ts':"if (path === '/mock') return true",
  'scripts/diagnose.mjs':"if (path === '/backend-api/session') return true",
  'lib/server.ts':"const check = path === '/state'",
  'src/middleware.ts':"if (path === '/account') return true",
  'src/app/account/page.tsx':''
 })
 assert.deepEqual(s.routeEvidence,[{route:'/account',source:'src/app/account/page.tsx',confidence:'convention'}])
 assert.deepEqual(s.candidates.map(c=>c.route),['/state'])
 assert.equal(s.endpoints[0].route,'/backend-api/session')
})

test('static syntax handles TS generics, regex, templates, multiple exports and action routes named test',t=>{
 const result=scan(t,{
  'src/app/api/settings/route.ts':[
   'const rx = /["\\x27]/g',
   'export const GET = guard(async () => rx), PUT = guard(() => 1)',
   'export type DELETE = string'
  ].join('\n'),
  'src/app/api/email/route.ts':[
   'throw Error("do not execute this module")',
   "const markup = \x60<a href=\"\${uri}\">\${ok ? \x60nested \${title}\x60 : 'no'}</a>\x60",
   "export {fetchPage as GET, save as POST} from './not-resolved'"
  ].join('\n'),
  'src/app/api/files/[id]/route.ts':[
   'export const GET = guard(handle<Params>(() => /[\\x60"]/.test(text)))',
   'const remove = () => "export const POST = 1"',
   'export {remove as DELETE}'
  ].join('\n'),
  'src/app/api/provider/test/route.ts':'export const POST = () => true',
  'test/app/api/mock/route.ts':'export const DELETE = mock',
  'tests/app/api/other/route.ts':'export const PATCH = mock',
  'pages/api/thing.test.ts':'export const GET = mock'
 })
 assert.equal(result.routeBudget.parseFailures,0)
 assert.deepEqual(Object.fromEntries(result.endpoints.map(e=>[e.route,e.methods])),{
  '/api/settings':['GET','PUT'],'/api/email':['GET','POST'],
  '/api/files/[id]':['GET','DELETE'],'/api/provider/test':['POST']
 })
})

test('invalid handlers preserve path evidence and report parse gaps without source excerpts',t=>{
 const report=scan(t,{'app/api/broken/route.ts':'export const GET = (hiddenDetail => {'})
 assert.deepEqual(report.endpoints[0].methods,[])
 assert.equal(report.routeBudget.parseFailures,1)
 assert.match(report.limits.join(' '),/parsed/)
 assert.ok(!JSON.stringify(report).includes('hiddenDetail'))
})

test('TSX and JSX route handlers expose methods without interpreting embedded views as screens',t=>{
 const report=scan(t,{
  'src/app/(public)/api/card/[code]/route.tsx':[
   'throw Error("never execute handlers")',
   'export const GET = guard<{code:string}>(async () => <Card path="/preview" />)'
  ].join('\n'),
  'app/api/status/test/route.jsx':'export function POST(){return <span>OK</span>}',
  'test/app/api/fake/route.tsx':'export const GET=mock',
  'src/app/output/page.tsx':'export default () => <div/>'
 })
 assert.equal(report.routeBudget.parseFailures,0)
 assert.deepEqual(report.routeEvidence.map(x=>x.route),['/output'])
 assert.deepEqual(Object.fromEntries(report.endpoints.map(x=>[x.route,x.methods])),{
  '/api/card/[code]':['GET'],'/api/status/test':['POST']
 })
})

test('hard links mark route discovery partial and count skipped paths once without exposing them',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-hardlinks-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dir=join(root,'app','hidden-route')
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'route.ts')
 writeFileSync(file,'export const GET=hiddenHandler')
 linkSync(file,join(root,'another-copy.ts'))
 writeFileSync(join(root,'index.html'),'OK')
 const files=[]
 const report=scanRoutes(root,{onFile:path=>files.push(path)})
 assert.deepEqual(files,['index.html'])
 assert.equal(report.routeBudget.hardlinks,2)
 assert.equal(report.routeBudget.partial,true)
 assert.equal(report.routeBudget.bytesRead,2)
 assert.deepEqual(report.endpoints,[])
 assert.equal(report.limits.length,1)
 assert.match(report.limits[0],/2 hard-linked file paths/)
 assert.doesNotMatch(JSON.stringify(report),/hidden-route|hiddenHandler|another-copy/)
})

test('route budget favors linked sources, config, then routes, and scope filtering retains the inventory',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-budget-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const names=['a.js','next.config.js','z/page.tsx','z/input.ts','z/route.ts','ignored/route.ts']
 for(const name of names){
  mkdirSync(dirname(join(root,name)),{recursive:true})
  writeFileSync(join(root,name),'data')
 }
 const all=[],read=[]
 const stats=walkSources(root,path=>all.push(path),(path,load)=>{if(load())read.push(path)},new Set(),{
  include:path=>!path.startsWith('ignored/'),priority:['z/input.ts#module'],byteLimit:16
 })
 assert.deepEqual(all.sort(),names.sort())
 assert.deepEqual(read,['z/input.ts','next.config.js','z/page.tsx','z/route.ts'])
 assert.deepEqual([stats.excluded,stats.exhausted,stats.priorityRead,stats.bytesRead],[1,1,1,16])
})

test('sensitive paths stay outside the inventory with a bounded, anonymous diagnostic',t=>{
 const known=[]
 const scanResult=scan(t,{
  'src/app/api/credentials-check/route.ts':'export function GET(){}',
  'src/extension/signing-secret.js':'customContent',
  'src/app/signing/route.ts':'export function GET(){}'
 },{onFile:path=>known.push(path)})
 assert.deepEqual(known,['src/app/signing/route.ts'])
 assert.equal(scanResult.routeBudget.protectedEntries,2)
 assert.equal(scanResult.routeBudget.partial,true)
 assert.doesNotMatch(JSON.stringify(scanResult),/credentials-check|signing-secret|customContent/)
})
