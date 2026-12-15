import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'

function sample(t){
 const root=mkdtempSync(join(tmpdir(),'relationship-'))
 t.after(()=>rmSync(root,{force:true,recursive:true}))
 const put=(name,text)=>{
  const file=join(root,name)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,text)
 }
 put('src/app/account/page.tsx',`import Form from './form'
 export default function Page(){ return <Form/> }`)
 put('src/app/account/form.tsx',`export default function Form(){
   if(enabled){fetch('/api/approval',{method:'POST'})}
   // fetch('/api/unrelated')
   const example="fetch('/api/unrelated')"
 }`)
 put('src/app/api/approval/route.ts','export async function POST(){return true}')
 put('src/app/api/unrelated/route.ts','export function GET(){ return true }')
 put('src/app/api/start/route.ts',`import { begin as launch } from "@/service"
 export const POST = guard(async (req) => { await launch(req) })
 export const GET = () => true`)
 put('src/service.ts',`import { authorize } from './rules'
 export function begin(user){ return authorize(user) }`)
 put('src/rules.ts',`export function authorize(user){
 if (!user.ok) throw new Problem(403,"NEVER_LEAK",{code:"ACCESS_REQUIRED"})
 return db.member.findFirst({where:{id:user.id}})
 }`)
 put('scripts/tool.js','throw Error("Do not execute")')
 put('tests/known.test.ts',`import '../scripts/tool'
 it('known',()=>{})`)
 put('tests/behavior.test.ts',`import {begin} from '@/service'
 it.each([1,2])('observes %i',u=>{ expect(begin(u)).toBeTruthy() })`)
 const model={id:'Sample',features:[{id:'F',name:'Membership'}],
  screens:[{id:'S',route:'/account',source:'src/app/account/page.tsx',featureIds:['F']}],
  services:[{id:'Service',source:'src/rules.ts'}],
  endpoints:[{id:'Original',method:'GET',path:'/existing',serviceId:'Service',featureIds:['F']}],
  cases:[{id:'C',name:'known',targetId:'S',testFile:'tests/known.test.ts'}]}
 return {scan:decisions=>scanProject(root,{model,decisions}),put}
}
function row(s,name){
 const op=s.operations.find(o=>o.name===name)
 return s.relationships.find(r=>r.id===op.id)
}

test('static flow joins guarded service and storage by symbol without changing known feature ownership',t=>{
 const s=sample(t).scan()
 const target=row(s,'POST /api/start')
 assert.deepEqual(target.featureIds,[])
 assert.equal(target.proposals[0].classification,'conditional')
 assert.equal(target.proposals[0].featureId,'F')
 const fn=s.callGraph.functions.find(f=>f.symbol==='authorize')
 assert.equal(fn.rules[0].code,'ACCESS_REQUIRED')
 assert.equal(fn.rules[0].line,2)
 assert.equal(fn.data[0].entity,'member')
 assert.deepEqual(s.callGraph.functions.find(f=>f.symbol==='begin').calls.map(c=>c.to),['src/rules.ts#authorize'])
 assert.ok(!row(s,'GET /api/start').candidateIds?.length)
 assert.ok(!row(s,'GET /api/unrelated').candidateIds?.length)
 assert.equal(row(s,'POST /api/approval').proposals[0].basis,'HTTP caller')
 assert.equal(row(s,'POST /api/approval').proposals[0].classification,'conditional')
 assert.doesNotMatch(JSON.stringify(s),/NEVER_LEAK|Do not execute/)
})

test('recorded tests still report cross-product dependencies, separate candidates and scope decisions',t=>{
 const {scan,put}=sample(t)
 const first=scan(),m=first.testMapping[0]
 assert.deepEqual(m.files,['tests/known.test.ts'])
 assert.deepEqual(m.candidateFiles,['tests/behavior.test.ts'])
 assert.equal(first.tests.find(x=>x.path===m.candidateFiles[0]).signals.staticRows,2)
 assert.ok(first.dependencies.diagnostics.some(d=>d.status==='excluded'&&d.path==='scripts/tool.js'))
 const id=row(first,'POST /api/start').id
 const decisions=first.relationshipReview.items.filter(i=>i.id===id||i.path===m.candidateFiles[0])
  .map(({key,fingerprint,path})=>({key,fingerprint,status:path?'rejected':'accepted',actor:'Reviewer',reason:'Checked the handler.'}))
 const next=scan(decisions)
 assert.deepEqual(row(next,'POST /api/start').confirmedFeatureIds,['F'])
 assert.equal(next.testMapping[0].candidateFiles,undefined)
 assert.deepEqual(next.features[0].endpointIds,['Original'])
 put('src/rules.ts','export function authorize(u){if(!u.ok)throw Error("changed")}')
 assert.equal(scan(decisions).relationshipReview.items.find(i=>i.id===id).status,'stale')
})

test('an unrelated export from the same shared file never establishes a business relation',t=>{
 const {scan,put}=sample(t)
 put('src/app/existing/route.ts',"import { authorize } from '@/rules'; export function GET(){return authorize(user)}")
 put('src/rules.ts',"export function authorize(user){if(!user) throw Error()} export function unrelated(){return 2}")
 put('src/app/api/utility/route.ts',"import { unrelated } from '@/rules'; export function GET(){return unrelated()}")
 const result=scan()
 assert.ok(result.callGraph.functions.some(fn=>fn.symbol==='unrelated'))
 assert.ok(!row(result,'GET /api/utility').candidateIds?.length)
})

test('generic rejection shared by many handlers stays in the graph without propagating business ownership',t=>{
 const {scan,put}=sample(t)
 for(let i=0;i<5;i++)put('src/app/api/other'+i+'/route.ts',"import { authorize } from '@/rules'; export function GET(){return authorize(user)}")
 const result=scan()
 assert.ok(result.callGraph.sharedOnly>=5)
 assert.ok(result.callGraph.functions.some(fn=>fn.symbol==='authorize'))
 assert.ok(!row(result,'GET /api/other0').candidateIds?.length)
 assert.ok(!result.tests.find(r=>r.path.endsWith('behavior.test.ts')).proposals)
})

test('a wide handler cannot starve the declared service and its nested guard',t=>{
 const {put,scan}=sample(t)
 const calls=Array.from({length:60},(_,i)=>'f'+i+'()').join(';')
 const helpers=Array.from({length:60},(_,i)=>'function f'+i+'(){g'+i+'()} function g'+i+'(){return 1}').join('\n')
 put('src/app/existing/route.ts',"import { side } from '@/rules'; export function GET(){"+calls+";side()}\n"+helpers)
 put('src/rules.ts',"export function side(){use()} function use(){authorize()} export function authorize(){if(!active)throw Error()}")
 const result=scan()
 assert.ok(result.callGraph.limits.includes('Per-operation call limit reached.'))
 const proposal=row(result,'POST /api/start').proposals[0]
 assert.equal(proposal.target,'src/rules.ts#authorize')
 assert.equal(proposal.classification,'conditional')
})
