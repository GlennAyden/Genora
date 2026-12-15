import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanRoutes} from './route-scan.mjs'
import {scanProject} from './scan-project.mjs'
import {discoveryPath,discoveryReader,testSources} from './test-sources.mjs'

function sample(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-report-route-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(const [path,body] of Object.entries(files)){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,body)
 }
 return root
}

test('report and reports keep their route sources, HTTP declarations and local functions in the selected product',t=>{
 const screen='apps/site/src/app/(workspace)/reports/page.tsx'
 const api='apps/site/src/app/api/reports/route.ts'
 const root=sample(t,{
  [screen]:'export default function Reports(){return <h1>Reports</h1>}',
  [api]:'export async function GET(){return db.report.findMany({select:{id:true}})}',
  'apps/site/src/pages/report/[id].tsx':'export default function Report(){return <p/>}',
  'apps/site/src/pages/api/report/[id].ts':'export function POST(){return Response.json({ok:true})}',
  'apps/other/app/reports/page.tsx':'export default function Other(){return <p/>}',
  'apps/site/reports/app/api/report/route.ts':'export function DELETE(){throw Error()}'
 })
 const report=scanProject(root,{products:['apps/site']})
 assert.deepEqual(report.screens.map(s=>s.route).sort(),['/report/[id]','/reports'])
 assert.deepEqual(report.endpoints.map(s=>[s.route,s.methods]).sort(),[
  ['/api/report/[id]',['POST']],['/api/reports',['GET']]
 ])
 assert.ok(report.syntax.symbols.some(s=>s.path===screen&&s.name==='Reports'))
 assert.ok(report.syntax.symbols.some(s=>s.path===api&&s.name==='GET'))
 assert.ok(report.callGraph.functions.some(s=>s.path===api&&s.data.some(d=>d.operation==='findMany')))
 assert.ok(!report.syntax.symbols.some(s=>s.path.startsWith('apps/other/')))
})

test('a report route never enables report trees, unrelated helpers, test artifacts or protected bodies',t=>{
 const blocked=[
  'reports/app/reports/page.tsx','report/pages/api/log.ts','src/reports/index.ts',
  'tests/app/reports/page.tsx','fixtures/pages/report/index.js','app/reports/scripts.js',
  'app/reports/private/page.tsx','app/reports/credentials/route.ts','app/reports/__fixtures__/route.ts',
  'app/reports/coverage/page.tsx','app/reports/test-results/route.ts','pages/report/junit.json',
  'pages/reports/bundle.min.js','pages/reports/playwright-report/index.js','pages/report/ledger.test.ts'
 ]
 const root=sample(t,Object.fromEntries(blocked.map(p=>[p,"export const GET=()=>null; const path='/unexpected'"])))
 const read=discoveryReader(root)
 for(const path of blocked){
  assert.equal(discoveryPath(path),false,path)
  assert.throws(()=>read(path),{code:'SCOPE'})
 }
 assert.equal(read.usage().bytesRead,0)
 const routes=scanRoutes(root)
 assert.deepEqual(routes.routeEvidence,[])
 assert.deepEqual(routes.endpoints,[])
 assert.equal(routes.routeBudget.bytesRead,0)
 const room=join(root,'.room')
 mkdirSync(room)
 assert.deepEqual(testSources(room,{schemaVersion:1}).files,[])
})
