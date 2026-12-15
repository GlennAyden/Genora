import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {scanProject} from './scan-project.mjs'
import {codeImpact} from './scan-impact.mjs'
import {testSignals,testDeclarations} from './scan-test-signals.mjs'

test('Playwright runtime skips are annotations, not additional test declarations',()=>{
 const body=[
  "import {test as check} from '@playwright/test'",
  "check('plans', async () => {",
  ' check.skip(process.env.MODE !== "plans", "requires plans");',
  ' check.skip()',
  ' expect(1).toBe(1)',
  '})',
  'check.skip(!ready, "needs a server")',
  "check.skip('a skipped case',()=>{})",
  "check.skip.each([1,2])('parameter %s',id=>{})"
 ].join('\n')
 assert.equal(testSignals('plans.spec.ts',body).declarations,3)
 assert.deepEqual([...testDeclarations(body).keys()],['plans','a skipped case'])
})

function repo(t){
 const base=mkdtempSync(join(tmpdir(),'impact-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 function write(path,body){
  const file=join(base,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,body)
 }
 write('app/api/projects/route.ts',[
  "import {remove} from '../../../actions'",
  'export function DELETE(){ return remove() }',
  'export function GET(){ return 1 }'
 ].join('\n'))
 write('actions.ts',"export {remove} from './service'")
 write('service.ts','export function remove(){return db.project.delete({})}')
 write('unrelated/service.ts','export function remove(){return false}')
 write('tests/other.test.ts',"import {remove} from '../unrelated/service'\nit('other',()=>{expect(remove()).toBe(false)})")
 write('tests/api.test.ts',"import {DELETE} from '../app/api/projects/route'\nit('http',()=>{expect(DELETE()).toBe(true)})")
 write('tests/read.test.ts',"import {GET} from '../app/api/projects/route'\nit('read',()=>{expect(GET()).toBe(1)})")
 write('tests/service.test.ts',[
  "import {remove} from '../actions'",
  "import {GET} from '../app/api/projects/route'",
  ...Array(103).fill("it('read',()=>{expect(GET()).toBe(1)})"),
  "it('delete',()=>{expect(remove()).toBe(true)})"
 ].join('\n'))
 return {base,write}
}

test('file impact follows the exact consumer, re-export and late assertion without promoting guesses',t=>{
 const {base}=repo(t)
 const input={render:()=>({}),manifest:{rows:[{path:'changes/plan.md',file:'one'}]},
  inputs:new Map([['one','Private content\nCheck `service.ts`\nother/service.ts\n/api/projects/resume']])}
 const view=codeImpact(base,input,{},['./service.ts'])
 assert.equal(view.execution,'not run')
 assert.deepEqual(view.operations.map(e=>e.method),['DELETE'])
 assert.deepEqual(view.testCandidates.map(e=>e.path),['tests/api.test.ts','tests/service.test.ts'])
 assert.equal(view.testCandidates[0].reasons[0].match,'affected entry point')
 assert.equal(view.testCandidates[1].reasons[0].match,'re-export of changed file')
 assert.equal(view.testCandidates[1].reasons[0].assertionLine,106)
 assert.equal(view.testCandidates[1].reasons[0].resolved,'service.ts#remove')
 assert.deepEqual(view.documents,[{path:'changes/plan.md',line:2,ref:'service.ts'}])
 assert.ok(!JSON.stringify(view).includes('Private content'))
 assert.equal(view.functions.some(f=>f.symbol==='remove'),true)
})

test('CLI impact keeps Markdown cases independent from opt-in code hints for legacy rooms',t=>{
 const {base,write}=repo(t)
 write('.room/changes/CHG-001/01-brief.md','# Context\n\nReview `service.ts`.\n')
 const run=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('./content.mjs',import.meta.url)),
  'impact',join(base,'.room'),...args],{encoding:'utf8'})
 const result=run('--file','service.ts','--code',base)
 assert.equal(result.status,0,result.stderr)
 const {codeImpact,revision,...recorded}=JSON.parse(result.stdout)
 assert.deepEqual(recorded,JSON.parse(run('--file','service.ts').stdout))
 assert.deepEqual(recorded.items,[])
 assert.ok(revision)
 assert.equal(codeImpact.candidateCount,2)
 assert.equal(codeImpact.documents[0].line,3)
 assert.notEqual(run('--code',base).status,0)
 assert.notEqual(run('--file','service.ts','--code').status,0)
})

test('impact shares import product selection and keeps direct imports weaker than assertion evidence',t=>{
 const {base,write}=repo(t)
 const path='apps/catalog/src/routes.js'
 write('.room/changes/CHG-001/01-brief.md','# Context\n')
 write(path,"export const pages=['list','detail']")
 write('tools/check/list.test.mjs',"import {pages} from '../../apps/catalog/src/routes.js'\nimport test from 'node:test'\ntest('list',()=>{})")
 write('tools/check/detail.test.mjs',"import '../../apps/catalog/src/routes.js'\nimport test from 'node:test'\ntest('detail',()=>{})")
 write('tools/check/unrelated.test.mjs',"import '../../apps/catalog/src/unseen-only.mjs'\nimport test from 'node:test'\ntest('other',()=>{})")
 const manifest=join(base,'scope.json')
 write('scope.json',JSON.stringify({version:1,kind:'snapshot',excluded:['apps/catalog/src/unseen-only.mjs']}))
 const input={render:()=>({}),manifest:{rows:[]},inputs:new Map()}
 assert.equal(codeImpact(base,input,{},[path]).candidateCount,0)
 assert.equal(codeImpact(base,input,{},[path],[],{products:['apps/catalog']}).candidateCount,0)
 assert.equal(codeImpact(base,input,{},[path],[],{products:['tools/check']}).candidateCount,0)
 const run=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('./content.mjs',import.meta.url)),
  'impact',join(base,'.room'),'--file',path,...args],{encoding:'utf8'})
 const all=run('--code',base,'--product','all','--scope-manifest',manifest)
 assert.equal(all.status,0,all.stderr)
 const {codeImpact:scan,items}=JSON.parse(all.stdout)
 assert.deepEqual(items,[])
 assert.equal(scan.discoveryScope.mode,'snapshot')
 assert.equal(scan.discoveryScope.products,'all')
 assert.equal(scan.discoveryScope.manifest.declaredOmissions,1)
 assert.equal(scan.discoveryScope.dependencies.omitted,1)
 assert.equal(scan.execution,'not run')
 assert.deepEqual(scan.testCandidates.map(x=>x.path).sort(),['tools/check/detail.test.mjs','tools/check/list.test.mjs'])
 for(const test of scan.testCandidates)assert.deepEqual(test.reasons,[{basis:'import only',match:'direct import',source:path}])
 assert.doesNotMatch(JSON.stringify(scan),/unseen-only|\.\.\/\.\.\/apps\/catalog/)
 const selected=run('--product','tools/check','--code',base,'--product','apps/catalog')
 assert.equal(selected.status,0,selected.stderr)
 const explicit=JSON.parse(selected.stdout).codeImpact
 assert.deepEqual(explicit.discoveryScope.selectedRoots,['apps/catalog','tools/check'])
 assert.equal(explicit.candidateCount,2)
 for(const args of [['--product','all'],['--scope-manifest',manifest],['--code',base,'--product','all','--product','apps/catalog'],
  ['--code',base,'--product','not-inventory'],['--code',base,'--scope-manifest',path]]){
  assert.notEqual(run(...args).status,0)
 }
})

test('concurrent requests yield a group check via the re-export without assigning an outcome to either call',t=>{
 const {base,write}=repo(t)
 write('tests/pair.test.ts',[
  "import {remove} from '../actions'",
  'it("deletes",async()=>{',
  ' const results = await Promise.allSettled([',
  '  remove(), remove(),',
  ' ]);',
  ' expect(results.filter(item=>item.status==="fulfilled")).toHaveLength(1);',
  ' expect(results.find(item=>item.status==="rejected")).toMatchObject({reason:{status:404}});',
  '})'
 ].join('\n'))
 const input={render:()=>({}),manifest:{rows:[]},inputs:new Map()}
 const view=codeImpact(base,input,{},['service.ts'])
 const concurrent=view.testCandidates.find(r=>r.path==='tests/pair.test.ts')
 assert.deepEqual(concurrent?.reasons.map(r=>[r.callLine,r.assertionLine,r.memberCount,r.basis,r.resolved]),[
  [4,6,2,'aggregate check','service.ts#remove'],[4,7,2,'aggregate check','service.ts#remove']
 ])
 assert.equal(view.execution,'not run')
})

test('a rendered grandchild and a browser response meet only at the matching HTTP operation',t=>{
 const {base,write}=repo(t)
 const screen='app/dashboard/page.tsx',component='src/Card.tsx'
 write(screen,"import Home from '../../src/Home'; export default function Page(){ return <Home/> }")
 write('src/Home.tsx',"import Card from './Card'; import Other from './Other';export default function Home(){return <Card/>}")
 write(component,[
  'import {useCallback} from "react";',
  'export default function Card({messages}: Props){',
  ' const mark=useCallback(async (id:string)=>{',
  '  await fetch(`/api/messages/${id}/read`,{method:"POST"});',
  ' },[messages]);',
  ' return messages.map(item=><button onClick={()=>mark(item.id)}/>);',
  '}'
 ].join('\n'))
 write('src/Other.tsx','export default function Other(){return fetch(`/api/messages/${id}/read`,{method:"POST"})}')
 write('app/api/messages/[id]/read/route.ts','export function POST(){return 1}\nexport function GET(){return 0}')
 write('tests/e2e/dashboard.test.ts',[
  'import {expect,test} from "@playwright/test"',
  'test("dashboard",async({page})=>{',
  ' const reply=page.waitForResponse((response)=>',
  '  response.url().endsWith(`/api/messages/${notice.id}/read`) && response.request().method() === "POST"',
  ' );',
  ' await page.click("button");',
  ' expect((await reply).ok()).toBe(true);',
  '})'
 ].join('\n'))
 const input={render:()=>({}),manifest:{rows:[]},inputs:new Map()}
 const view=codeImpact(base,input,{},[component])
 assert.deepEqual(view.operations.map(o=>o.method),['POST'])
 const [op]=view.operations
 assert.equal(op.callers[0].eventLine,6)
 assert.equal(op.route,'/api/messages/[id]/read')
 assert.deepEqual(op.callers.map(c=>[c.screen,c.path]),[[screen,component]])
 assert.deepEqual(view.testCandidates.map(t=>t.path),['tests/e2e/dashboard.test.ts'])
 const [observation]=view.testCandidates[0].reasons
 assert.equal(observation.basis,'browser response')
 assert.equal(observation.operationId,op.id)
 assert.equal(observation.assertionLine,7)
 assert.equal(observation.match,'observed response')
 assert.equal(view.execution,'not run')
 assert.equal(codeImpact(base,input,{},['src/Other.tsx']).operations.length,0)
})

test('an unowned UI test reports the asserted render without inventing feature ownership',t=>{
 const {base,write}=repo(t)
 write('src/Switch.tsx','export default function Switch(){ return null }')
 write('tests/ui.test.tsx',[
  "import {render,screen} from '@testing-library/react'",
  "import Switch from '../src/Switch'",
  "it('visible',()=>{render(<Switch/>);expect(screen.getByRole('button')).toBeDefined()})"
 ].join('\n'))
 const row=scanProject(base).tests.find(t=>t.path==='tests/ui.test.tsx')
 assert.equal(row.relevance,'assertion-only')
 assert.match(row.reason,/Render assertions observed .1.*unconfirmed/)
 assert.deepEqual(row.featureIds,[])
})
