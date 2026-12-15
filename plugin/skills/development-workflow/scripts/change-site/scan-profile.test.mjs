import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProfile} from './scan-profile.mjs'
import {sourcePathResolver} from './scan-cases.mjs'
import {discoveryReader,testCandidate} from './test-sources.mjs'

function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-profile-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,body] of Object.entries(files)){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,body)
 }
 return root
}
const declaration="test('not executed',()=>{throw Error('do not run')})"

test('observed roots and direct imports remain proposals, including regression purpose',t=>{
 const files={
  'package.json':'{"dependencies":{"next":"x","react":"x"},"scripts":{"test":"private command"}}',
  'src/app/admin/demo-campaigns/page.tsx':'',
  'src/app/api/trial/route.ts':'',
  'prisma/schema.prisma':'',
  'tests/unit/other.regression.test.ts':"import { GET } from '../../src/app/api/trial/route.js'\n"+declaration,
  'tests/e2e/demo-campaigns.spec.ts':declaration,
  'tests/integration/Orders.test.ts':declaration,
  'tests/api/unknown.test.js':declaration,
  'tests/db/unknown.test.js':declaration
 }
 const root=fixture(t,files)
 const features=[
  {id:'F-1',name:'Campaign',sources:['src/app/api/trial/route.ts'],routes:['/admin/demo-campaigns']},
  {id:'F-2',name:'Orders'}
 ]
 const paths=Object.keys(files)
 const result=scanProfile(root,paths,features)
 assert.deepEqual(result,scanProfile(root,[...paths.reverse(),paths[0]],features))
 const {architecture,tests}=result
 assert.deepEqual(architecture.capabilities,['api','database','web'])
 assert.deepEqual(architecture.technologies,['Next.js','Prisma','React'])
 assert.deepEqual(architecture.codeLayout.roots,{api:'src/app/api',database:'prisma',web:'src/app',tests:'tests'})
 assert.equal(architecture.status,'candidate')
 assert.deepEqual(tests.map(t=>t.kind),['api','database','e2e','integration','unit'])
 assert.deepEqual(tests.map(t=>t.featureIds),[[],[],['F-1'],['F-2'],['F-1']])
 assert.equal(tests[4].regression,true)
 assert.equal(tests[4].reason,'relative import')
 assert.doesNotMatch(JSON.stringify(result),/private command|do not run|"cases"|"runs"|"passed"/)
 assert.equal(readFileSync(join(root,'package.json'),'utf8'),files['package.json'])
})

test('ambiguous roots, feature labels and shared source owners stay unresolved',t=>{
 const files={
  'apps/a/pages/settings.ts':'',
  'apps/b/pages/settings.ts':'',
  'shared/index.ts':'',
  'settings.test.ts':declaration,
  'billing.test.ts':"const mod=require('./shared')\n"+declaration,
  'unmapped.test.ts':"// import './shared'\nconst x=\"require('./shared')\"\n"+declaration,
  'other.test.ts':"import './unknown'\n"+declaration,
  'extra.test.ts':'// empty'
 }
 const features=[
  {id:'A',name:'Billing',sources:['shared/index.ts'],routes:['/admin/settings']},
  {id:'B',name:'Other',sources:['shared/index.ts'],routes:['/user/settings']}
 ]
 const {architecture,tests,limits}=scanProfile(fixture(t,files),Object.keys(files),features)
 assert.equal(architecture.codeLayout?.roots.web,undefined)
 assert.deepEqual(architecture.roots.web,['apps/a/pages','apps/b/pages'])
 assert.ok(tests.every(t=>!t.featureIds.length))
 assert.deepEqual(tests.filter(t=>t.candidateIds).map(t=>t.path),['billing.test.ts','settings.test.ts'])
 assert.equal(tests.find(t=>t.path==='extra.test.ts').signal,'empty')
 assert.ok(limits.some(s=>s.includes('relative imports')))
})

test('legacy folders, private paths and symlinks cannot inject matches or leak bodies',t=>{
 const files={
  '.room/proposal.test.js':declaration,'private/secret.test.ts':declaration,
  'vendor/dependency.test.js':declaration,'build/output.test.js':declaration,
  'android/src/main/Orders.kt':'','android/src/androidTest/OrdersTest.kt':'@Test fun acceptsOrder() {}',
  'package.json':'{"dependencies":{"react":"x"},"dependencies":{}}'
 }
 const root=fixture(t,files)
 symlinkSync(join(root,'private'),join(root,'alias'),process.platform==='win32'?'junction':'dir')
 const paths=[...Object.keys(files),'../other.test.ts','alias/orders.test.ts']
 const {architecture,tests,limits}=scanProfile(root,paths,[{id:'A',name:'Orders'}])
 assert.deepEqual(architecture.capabilities,['mobile'])
 assert.deepEqual(architecture.technologies,['Kotlin'])
 assert.equal(tests.length,2)
 assert.deepEqual(tests[0].featureIds,[])
 assert.deepEqual(tests[1].featureIds,['A'])
 assert.equal(tests[1].kind,'unknown') // Instrumentation alone does not establish end-to-end coverage.
 assert.ok(limits.some(s=>s.includes('manifests')))
 assert.deepEqual(scanProfile(root,[]).architecture,{status:'unknown',technologies:[],capabilities:[],roots:{}})
})

test('recorded files retain all case IDs before ambiguous file names and unrelated imports',t=>{
 const suite='tests/integration/orders.test.ts',unit='tests/unit/client.test.ts'
 const files={
  [suite]:[
   "describe.sequential('orders',()=>{",
   " it('can create',()=>{}); it('can edit',()=>{})",
   " // it('obsolete',()=>{})",
   " const example=\"it('obsolete',()=>{})\"",
   " it('duplicate',()=>{}); it('duplicate',()=>{})",
   "})"
  ].join('\n'),
  [unit]:"import './not-local'\nit('signature',()=>{})",
  'app/orders.ts':''
 }
 const features=[{id:'F1',name:'Orders'},{id:'F2',name:'Orders'}]
 const cases=['can create','can edit','obsolete','duplicate','signature'].map((description,i)=>({
  id:'C'+i,name:'Translated title '+i,description,targetId:'T'+i,testFile:'snapshot/'+(i===4?unit:suite)
 }))
 const caseInfo=Object.fromEntries(cases.map(({id},i)=>[id,{featureIds:i%2?['F2']:['F1'],regression:i===4}]))
 const {tests,cases:result,testBudget}=scanProfile(fixture(t,files),Object.keys(files),features,{model:{cases},caseInfo})
 assert.deepEqual(result.map(r=>r.status),['matched','matched','unmatched','ambiguous','matched'])
 assert.deepEqual(result.map(r=>r.line),[2,2,undefined,undefined,2])
 assert.deepEqual(tests[0].caseIds,['C0','C1','C2','C3'])
 assert.deepEqual(tests[0].featureIds,['F1','F2'])
 assert.deepEqual(tests[1].featureIds,['F1'])
 assert.equal(tests[1].regression,true)
 assert.ok(tests.every(t=>t.basis==='recorded'))
 assert.equal(testBudget.filesRead,2)
 assert.equal(testBudget.filesSkipped,0)
 assert.doesNotMatch(JSON.stringify(result),/obsolete|signature|passed|can create/)
})
test('bounded reads prioritize explicit records, then target files; report skipped files without inventing results',t=>{
 const files={},recorded='zz/custom.ts',priority='yy/test.spec.ts'
 for(let i=0;i<17;i++)files['aa/'+i+'.test.ts']=' '.repeat(512*1024)
 files[recorded]=declaration
 files[priority]=declaration
 files['big.test.ts']=' '.repeat(512*1024+1)
 const root=fixture(t,files),model={cases:[
  {id:'C',targetId:'F',testFile:recorded,name:'not executed'},
  {id:'M',targetId:'F',testFile:'tests/missing.ts',name:'absent'}
 ]}
 const {testBudget:b,cases,tests}=scanProfile(root,Object.keys(files),[{id:'F',name:'Work'}],{model,priority:[priority]})
 assert.equal(cases[0].status,'matched')
 assert.equal(cases[1].status,'missing')
 assert.equal(tests.find(t=>t.path===priority).signal,'candidate')
 assert.equal(b.priorityFiles,2)
 assert.ok(b.bytesRead<=b.byteLimit)
 assert.equal(b.skipReasons.FILE_LIMIT,1)
 assert.ok(b.skipReasons.BUDGET>0)
 assert.equal(b.filesRead+b.filesSkipped,b.filesSeen)
 const read=discoveryReader(root,{bytes:true,byteLimit:Buffer.byteLength(declaration)})
 assert.deepEqual(read(recorded),Buffer.from(declaration))
 assert.throws(()=>read(recorded),{code:'BUDGET'})
})
test('only exact or unique complete suffixes resolve; production test routes are not suites',()=>{
 const resolve=sourcePathResolver(['apps/a/tests/x.ts','apps/b/tests/x.ts','tests/y.ts','z.ts'])
 assert.equal(resolve('tests/x.ts').status,'ambiguous')
 assert.equal(resolve('apps/a/tests/x.ts').basis,'exact')
 assert.equal(resolve('./snapshot\\tests\\y.ts#L27').path,'tests/y.ts')
 assert.equal(resolve('prefix/z.ts').status,'missing')
 assert.equal(resolve('../tests/y.ts').status,'unknown')
 assert.equal(resolve('private/tests/y.ts').status,'unknown')
 assert.equal(testCandidate('src/app/api/tips/test/route.ts'),false)
 assert.equal(testCandidate('app/test/page.tsx'),false)
 assert.equal(testCandidate('tests/fixtures/app/test/page.tsx'),true)
})
