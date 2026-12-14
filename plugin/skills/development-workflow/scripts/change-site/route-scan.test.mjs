import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {scanRoutes} from './route-scan.mjs'

function scan(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-routes-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,source] of Object.entries(files)){
  const target=join(root,path)
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,source)
 }
 return scanRoutes(root)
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
