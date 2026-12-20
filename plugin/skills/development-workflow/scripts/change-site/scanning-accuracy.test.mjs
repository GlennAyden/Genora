import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {discoveryPath,testSources} from './test-sources.mjs'
import {importChecks,importGate} from './import-readiness.mjs'

function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'room scan '))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [p,body] of Object.entries(files)){
  mkdirSync(dirname(join(root,p)),{recursive:true})
  writeFileSync(join(root,p),body)
 }
 return root
}
test('recorded GET is not a POST, repeated business operations require action identity',t=>{
 const root=fixture(t,{'app/api/orders/route.ts':'export const GET=read, POST=create, PATCH=edit'})
 const model={features:[{id:'F1',name:'Orders'},{id:'F2',name:'Admin'}],
  screens:[{id:'S',name:'View',route:'/orders',featureIds:['F1'],actions:[
   {id:'A',api:'GET /api/orders?scope=plans'},{id:'B',api:'PATCH /api/orders'}]}],
  endpoints:[{id:'GET',kind:'api',path:'/api/orders',method:'GET',featureIds:['F2']},
   {id:'P1',kind:'api',path:'/api/orders',method:'PATCH',actionIds:['B']},
   {id:'P2',kind:'api',path:'/api/orders',method:'PATCH'}]}
 const s=scanProject(root,{model})
 const link=id=>s.relationships.find(r=>r.id===id)
 assert.deepEqual(link('GET').featureIds,['F2'])
 assert.equal(s.operations.length,1)
 assert.equal(s.operations[0].method,'POST')
 assert.deepEqual(link(s.operations[0].id).featureIds,[])
 assert.equal(link(s.operations[0].id).basis,'unconfirmed method')
 assert.deepEqual(link('P1').featureIds,['F1'])
 assert.equal(link('P1').basis,'action ID')
 assert.deepEqual(link('P2').featureIds,[])
 assert.equal(link('P2').basis,'ambiguous action')
 model.screens[0].actions.push({id:'C',api:'DELETE /api/orders',endpointId:'GET'})
 assert.equal(scanProject(root,{model}).operationConflicts[0].actionId,'C')
})
test('a product boundary isolates routes, redirect targets, shared packages and inferred frameworks',t=>{
 const root=fixture(t,{
  'apps/site/app/login/page.tsx':'','apps/mobile/app/login/page.tsx':'',
  'apps/site/package.json':'{"dependencies":{"next":"1"}}',
  'apps/mobile/package.json':'{"dependencies":{"react-native":"1"}}',
  'apps/site/next.config.js':"export default {async redirects(){return [{source:'/old',destination:'/login'}]}}",
  'prototypes/other/index.html':'','competitor/vendor-page.html':'','packages/shared/helpers.ts':'',
  'apps/mobile/app/api/login/route.ts':'export const GET=handler'})
 const all=scanProject(root,{products:['all']})
 assert.equal(all.screens.filter(s=>s.route==='/login').length,2)
 assert.equal(new Set(all.screens.map(s=>s.id)).size,all.screens.length)
 const site=scanProject(root,{products:['apps/site']})
 assert.equal(site.screens.length,1)
 assert.equal(site.endpoints.length,0)
 assert.deepEqual(all.redirects[0].screenIds,[site.screens[0].id])
 assert.deepEqual(site.architecture.technologies,['Next.js'])
 assert.ok(site.products.boundaries.some(b=>b.kind==='shared'&&b.included))
 const automatic=scanProject(root)
 assert.equal(automatic.screens.length,2)
 assert.equal(automatic.features.length,2)
 assert.equal(automatic.architecture.codeLayout,undefined)
 assert.throws(()=>scanProject(root,{products:['../']}),/Unknown product/)
 const scoped=scanProject(root,{model:{screens:[{id:'A',name:'Login',source:'snapshot/apps/site/app/login/page.tsx',route:'/login'}]}})
 assert.equal(scoped.screens.length,1)
 assert.deepEqual(scoped.redirects[0].screenIds,['A'])
})
test('generated extensions and Playwright reports stay out of discovery while real products and output routes survive',t=>{
 const excluded=[
  'output/preview-20261215/copy-extension/popup.html','output/preview/app/api/demo/route.tsx',
  'apps/site/output/preview/copy.test.ts','playwright-report-extension/index.html',
  'apps/site/playwright-report.web/trace/index.html','tools/mobile/test-results_android/ui.test.ts'
 ]
 const root=fixture(t,{
  ...Object.fromEntries(excluded.map(path=>[path,'export const GET=mock'])),
  'chrome-extension/src/popup.html':'','src/app/output/page.tsx':'',
  'src/app/api/output/route.tsx':'export function GET(){return <div/>}',
  'apps/output/app/editor/page.tsx':'','src/app/playwright-report-reader/page.tsx':'',
  'src/app/output/ui.test.ts':"test('demo',()=>{})",
  '.room/INDEX.md':'','test-results/jest.json':'{"testResults":[]}'
 })
 const scan=scanProject(root,{products:['all']})
 assert.deepEqual(scan.screens.map(s=>s.route).sort(),[
  '/chrome-extension/src/popup.html','/editor','/output','/playwright-report-reader'
 ])
 assert.deepEqual(scan.operations.map(x=>[x.method,x.path]),[['GET','/api/output']])
 assert.ok(scan.products.boundaries.some(x=>x.root==='chrome-extension'&&x.kind==='extension'))
 assert.ok(!scan.products.boundaries.some(x=>x.root==='playwright-report-extension'))
 for(const path of excluded)assert.equal(discoveryPath(path),false,path)
 assert.equal(discoveryPath('src/app/output/ui.test.ts'),true)
 const inventory=testSources(join(root,'.room'),{schemaVersion:1,testing:{revision:'r1',reports:[
  {tool:'jest',revision:'r1',path:'test-results/jest.json'}
 ]}})
 assert.deepEqual(inventory.files.map(row=>row.path),['src/app/output/ui.test.ts'])
 assert.equal(inventory.reports[0].state,'current')
})
test('adding checkout evidence does not turn an accepted inventory into a passing runtime',t=>{
 const root=fixture(t,{'src/app/orders/page.tsx':'','tests/orders.test.ts':"test('view orders',()=>{})"})
 const model={schemaVersion:1,features:[{id:'F',name:'Order',docId:'D'}],
  screens:[{id:'S',name:'Orders',featureIds:['F'],route:'/orders'}],
  cases:[{id:'T',targetId:'S',name:'view orders',testFile:'revision/tests/orders.test.ts'}],
  content:{staleEvidence:[]}}
 const checks=importChecks(model,{docs:[{id:'D'}],integrity:{state:'Healthy'},revision:'r',delta:{previous:'r'}})
 const recorded=importGate(checks)
 assert.equal(recorded.status,'accepted')
 assert.equal(recorded.levels.discovery.status,'not scanned')
 const scan=scanProject(root,{model})
 const compared=importGate(checks,[],scan)
 assert.equal(compared.levels.declarations.counts.matched,1)
 assert.equal(compared.levels.execution.status,'not run')
 assert.equal(compared.levels.architecture.status,'unconfirmed')
 assert.equal(compared.status,'accepted')
 assert.equal(scan.testMapping[0].status,'recorded')
 model.cases[0].name='renamed'
 const review=importGate(checks,[],scanProject(root,{model}))
 assert.equal(review.status,'review')
 assert.equal(review.levels.recorded.status,'accepted')
 scan.sourceParity.items.push({id:'E',status:'changed'})
 assert.equal(importGate(checks,[],scan).status,'blocked')
 assert.equal(importGate(checks).status,'accepted')
})

test('HTTP discovery includes scheduled jobs, server pages and multi-operation actions',t=>{
 const root=fixture(t,{
  'app/api/nightly/route.ts':'export const GET=run',
  'app/offer/[id]/page.tsx':'',
  'app/api/auth/[...login]/route.ts':'export const GET=login'
 })
 const model={
  screens:[{id:'S',name:'Offer',route:'/offer/[id]',featureIds:['F'],actions:[
   {id:'A',api:'GET /offer/[id] or GET /api/auth/login'},
   {id:'B',api:'GET /api/nightly'}]}],
  features:[{id:'F',name:'Offer'}],
  endpoints:[
   {id:'J',kind:'job',method:'GET',path:'/api/nightly',actionIds:['B']},
   {id:'P',kind:'local',method:'GET',path:'/offer/[id]',source:'app/offer/[id]/page.tsx',actionIds:['A','B']},
   {id:'O',kind:'api',method:'GET',path:'/api/auth/login',source:'app/api/auth/[...login]/route.ts',actionIds:['A']},
   {id:'E',kind:'event',name:'Ready'}
  ]}
 const s=scanProject(root,{model})
 assert.deepEqual(s.declarations.map(x=>x.status),['matched','page','catch-all'])
 assert.deepEqual(s.operationConflicts,[])
 assert.ok(s.relationships.filter(x=>['P','J','O'].includes(x.id)).every(x=>x.basis==='action ID'))
})

test('deployment configuration at the root is shared and SQL in drizzle is inventoried without inferring deployment',t=>{
 const root=fixture(t,{'vercel.json':'{}','web/index.html':'<main/>','apps/tasks/drizzle/0000_init.sql':'CREATE TABLE notes(id int);','apps/tasks/src/main.jsx':'const Page=()=>null'})
 const {boundaries}=scanProject(root,{products:['all']}).products
 assert.equal(boundaries.find(b=>b.root==='.').kind,'shared')
 assert.deepEqual(boundaries.find(b=>b.root==='apps/tasks').roots.database,['apps/tasks/drizzle'])
 writeFileSync(join(root,'index.html'),'Root site')
 assert.equal(scanProject(root,{products:['all']}).products.boundaries.find(b=>b.root==='.').kind,'application')
})
