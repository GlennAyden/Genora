import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {htmlNavigation} from './scan-html-navigation.mjs'

function app(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-mounts-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,body] of Object.entries(files)){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,typeof body==='string'?body:JSON.stringify(body))
 }
 return root
}
const output={outputDirectory:'web',redirects:[
 {source:'/old',destination:'/desk/',permanent:false},
 {source:'/moved/:rest+',destination:'/desk/:rest+'}
]}
const jump='<script>location.replace("/desk/" + location.search + location.hash);</script>'
const config='export default {base:"/desk/",build:{outDir:"../web/desk"}}'
test('a mounted input and its exact hosted copy have one public route with both sources',t=>{
 const root=app(t,{
  'vercel.json':output,'ui/package.json':{name:'ui'},'ui/vite.config.js':config,
  'ui/index.html':'Input','web/desk/index.html':'Output',
  'web/index.html':'<script>if (!location.search) location.replace("/desk/")</script><main>Other choice</main>',
  'web/legacy.html':jump,'web/alias/index.html':jump+'<script src="fallback.js"></script>'
 })
 const s=scanProject(root)
 assert.deepEqual(s.screens.map(r=>r.route).sort(),['/','/desk'])
 const target=s.screens.find(r=>r.route==='/desk')
 assert.equal(target.source,'ui/index.html')
 assert.equal(target.outputSource,'web/desk/index.html')
 assert.equal(s.redirects.length,4)
 for(const row of s.redirects.filter(r=>r.to==='/desk/'))assert.deepEqual(row.screenIds,[target.id])
 assert.deepEqual(s.navigationRedirects.map(r=>[r.from,r.to,r.kind]),[['/','/desk/','conditional']])
 const single=scanProject(root,{products:['ui']})
 assert.deepEqual(single.screens.map(r=>r.route),['/desk'])
 assert.equal(single.screens[0].outputSource,undefined)
 assert.deepEqual(single.redirects,[])
})
test('a selected package config mounts a nested root, public alias and board without a duplicate redirect',t=>{
 const root=app(t,{
  'vercel.json':output,
  'client/package.json':{name:'client',scripts:{'build:alt':'vite build --config vite.alt.config.js'}},
  'client/vite.config.js':'export default {base:"/start/",build:{outDir:"../web/start"}}',
  'client/vite.alt.config.js':"import {resolve} from 'node:path';export default {root:resolve(import.meta.dirname,'alt'),base:'/desk/',publicDir:'public',build:{outDir:'../../web/desk'}}",
  'client/vite.other.config.js':'export default {base:"/fake/"}',
  'client/index.html':'First','web/start/index.html':'First build',
  'client/alt/index.html':'Next','web/desk/index.html':'Next build',
  'client/alt/public/go.html':jump,'web/desk/go.html':jump,
  'web/desk/board.html':'Board',
  'web/jump.html':'<script>const dest=new URL("moved/board.html",location.href);dest.search=location.search;dest.hash=location.hash;location.replace(dest);</script>',
  'web/legacy/index.html':'<script>(async()=>{const dest="/desk/"+location.search+location.hash;try{await cleanup()}catch(err){}location.replace(dest);})();</script>'
 })
 const scan=scanProject(root)
 assert.deepEqual(scan.screens.map(r=>r.route).sort(),['/desk','/desk/board.html','/start'])
 const aliases=scan.redirects.filter(r=>r.from==='/desk/go.html')
 assert.equal(aliases.length,1)
 assert.equal(aliases[0].outputSource,'web/desk/go.html')
 const board=scan.redirects.find(r=>r.from==='/jump.html')
 assert.equal(board.to,'/moved/board.html')
 assert.equal(board.resolvedTo,'/desk/board.html')
 assert.deepEqual(board.screenIds,[scan.screens.find(r=>r.route==='/desk/board.html').id])
 assert.equal(scan.redirects.find(r=>r.from==='/legacy').preserveHash,true)
})
test('equal bases in independent products or ambiguous outputs do not erase evidence',t=>{
 const files={'vercel.json':output,'web/desk/index.html':'published'}
 for(const name of ['one','two']){
  files[name+'/package.json']={name}
  files[name+'/vite.config.js']=config
  files[name+'/index.html']='input'
 }
 const scan=scanProject(app(t,files))
 assert.equal(scan.screens.length,3)
 assert.equal(new Set(scan.screens.map(s=>s.id)).size,3)
 assert.ok(scan.limits.some(v=>v.includes('Conflicting source')))
 assert.equal(scan.screens.some(s=>s.outputSource),false)
})
test('conditional, commented, broken or external jumps cannot suppress an HTML entry',()=>{
 for(const src of ['<script>if (ready) location.replace("/desk/")</script>',
  '<!-- <script>location.replace("/desk/")</script> -->',
  '<script>location.replace("//example.invalid/")</script>',
  '<script>location.replace("/desk/?code=hidden")</script>',
  '<script>const go="/desk/"+location.search+location.hash;if(x)location.replace(go)</script>',
  '<script>location.replace("/desk/")</script><script>location.replace("/else/")</script>']){
   const info=htmlNavigation(src)
   assert.equal(info.rule,undefined)
   assert.doesNotMatch(JSON.stringify(info),/example.invalid|hidden/)
 }
})

import {scanRoutes} from './route-scan.mjs'
test('standalone route scanning without a product filter keeps the default selection',t=>{
 const root=app(t,{'web/index.html':'Page','vercel.json':output})
 const result=scanRoutes(root)
 assert.deepEqual(result.routeEvidence.map(e=>e.route),['/'])
 assert.equal(result.redirects.length,2)
})

test('recorded subprojects use a shared deployment manifest without selecting any root or sibling code',t=>{
 const root=app(t,{
  'vercel.json':output,'pages/private-route.jsx':'','tools/build.js':'',
  'ui/package.json':{name:'ui'},'ui/vite.config.js':config,'ui/index.html':'Input',
  'web/start.html':'Start','web/desk/index.html':'Output'
 })
 const model={screens:[
  {id:'S1',route:'/desk/',source:'ui/index.html'},
  {id:'S2',route:'/start.html',source:'web/start.html'}
 ]}
 const s=scanProject(root,{model})
 assert.deepEqual(s.products.sharedConfiguration,['vercel.json'])
 assert.equal(s.products.boundaries.find(b=>b.root==='.').included,false)
 assert.deepEqual(s.screens.map(r=>r.route).sort(),['/desk','/start.html'])
 assert.deepEqual(s.redirects.find(r=>r.from==='/old').screenIds,['S1'])
 const separate=scanProject(root,{model,products:['ui','web']})
 assert.equal(separate.products.sharedConfiguration,undefined)
 assert.equal(separate.redirects.length,0)
 assert.ok(separate.screens.some(r=>r.route==='/web/desk'))
 const unrelated=app(t,{'vercel.json':{...output,outputDirectory:'somewhere'},'web/start.html':''})
 assert.deepEqual(scanProject(unrelated,{model}).redirects,[])
})
test('both hosting slash variants resolve through a local HTML redirect while cycles remain unconfirmed',t=>{
 const root=app(t,{
  'vercel.json':{outputDirectory:'web',redirects:[
   {source:'/a',destination:'/middle/'},{source:'/a/',destination:'/middle/'},
   {source:'/bad',destination:'/cycle/'},{source:'/cycle/',destination:'/bad'}]},
  'web/middle/index.html':jump,'web/desk/index.html':'Page'
 })
 const result=scanProject(root)
 const target=result.screens.find(s=>s.route==='/desk')
 for(const from of ['/a','/a/']){
  const nav=result.redirects.find(r=>r.from===from)
  assert.equal(nav.to,'/middle/')
  assert.equal(nav.resolvedTo,'/desk/')
  assert.deepEqual(nav.screenIds,[target.id])
 }
 assert.deepEqual(result.redirects.find(r=>r.from==='/bad').screenIds,[])
})
