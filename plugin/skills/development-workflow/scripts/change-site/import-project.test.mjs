import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {project,init,fence} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {inspectDelta,persist} from './content-index.mjs'
import {importPlan} from './import-plan.mjs'
import {stageImport} from './import-stage.mjs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {importChecks,importGate} from './import-readiness.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'genora import '))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const room=join(dir,'old/.room'),target=join(dir,'new/.room')
 for(const path of [room,dirname(target)])mkdirSync(path,{recursive:true})
 const put=(file,text)=>{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,text)}
 const plan=(root,code)=>{
  const input=project(root),model=input.render(),inv=inventory(input,model)
  const {changes}=inspectDelta(root,inv)
  derive(model,inv,changes)
  const p=importPlan(input,inv,code)
  return {inv,model,...p,stage:(token=p.preview.confirm)=>stageImport(input,inv,p,target,token)}
 }
 return {dir,room,target,put,plan}
}

test('single scan separates handlers, links redirects, maps test proposals and stages a new project',t=>{
 const {room,target,put,plan}=fixture(t),code=dirname(target)
 mkdirSync(join(dirname(room),'fresh'))
 init(join(dirname(room),'fresh','.room'),'Preview',[],()=>{})
 const file=path=>join(code,path)
 put(file('app/orders/page.tsx'),'export default function Page(){}')
 put(file('app/api/orders/route.ts'),'export async function GET(){}')
 put(file('next.config.js'),"module.exports={async redirects(){return [{source:'/old',destination:'/orders',permanent:false}]}}")
 put(file('tests/orders.test.ts'),"import Page from '../app/orders/page'; test('shows orders',()=>{})")
 const src=join(dirname(room),'fresh','.room'),p=plan(src,code),s=p.preview.scan
 assert.equal(s.screens.length,1)
 assert.equal(s.features.length,1)
 assert.equal(s.operations.length,1)
 assert.deepEqual(s.features[0].endpointIds,[s.operations[0].id])
 assert.deepEqual(s.redirects[0].screenIds,[s.screens[0].id])
 assert.deepEqual(s.tests[0].featureIds,[s.features[0].id])
 assert.deepEqual(s.testMapping,[{featureId:s.features[0].id,files:['tests/orders.test.ts'],status:'candidate'}])
 assert.equal(plan(src,code).preview.confirm,p.preview.confirm)
 assert.equal(p.stage().status,'staged')
 const m=project(target).render()
 assert.equal(m.features[0].reviewStatus,'Pending')
 assert.equal(m.screens[0].featureIds[0],m.features[0].id)
 assert.equal(m.endpoints[0].featureIds[0],m.features[0].id)
 assert.equal(m.cases,undefined)
 assert.equal(project(src).model.screens.length,0)
})

test('legacy Markdown conversion preserves owners, assets and screen states, refuses stale or existing targets',t=>{
 const {room,target,put,plan}=fixture(t)
 const text='# Screens\n\nKeep this text.\n\n'+fence('data',{components:[{name:'Nav'}]})+fence('canvas',
  ['A','B'].map(id=>({id,name:id,route:'/login',views:[{device:'Web',state:id,design:'assets/login.png'}],
   actions:[{label:'Next',to:'B'}]})))
 put(join(room,'experience.md'),text.replaceAll('genora-','gramework-'))
 put(join(room,'INDEX.md'),'# Original\n')
 put(join(room,'assets/login.png'),'image')
 put(join(room,'.env'),'excluded')
 put(join(room,'delivery.md'),fence('data',{tasks:[{id:'T1',name:'Fix',status:'Mapped'}]}))
 const before=plan(room)
 assert.throws(()=>before.stage('wrong'),/confirm/)
 put(join(room,'product.md'),'# Login\n')
 assert.throws(()=>before.stage(),/changed/)
 assert.ok(!existsSync(target))
 const p=plan(room)
 assert.equal(p.preview.scan.features.length,1)
 assert.ok(p.stage().excluded>0)
 assert.throws(()=>p.stage(),/unused/)
 const m=project(target).model
 assert.equal(m.screens.length,2)
 assert.equal(m.tasks[0].legacyStatus,'Mapped')
 assert.equal(m.screens[0].actions[0].to,'B')
 assert.notEqual(m.screens[0].views[0].id,m.screens[1].views[0].id)
 assert.ok(!existsSync(join(target,'.env')))
 assert.match(readFileSync(join(target,'experience.md'),'utf8'),/Keep this text/)
 assert.equal(project(room).model.schemaVersion,undefined)
})

test('JSON import preserves unknown fields, explicit scope and unresolved document conflicts',t=>{
 const {room,target,plan,put}=fixture(t)
 const original={id:'P',custom:{a:1},features:[{id:'F1',name:'Access'}],schemaVersion:1,capabilities:['web'],
  screens:[{id:'Login',name:'Log in',featureIds:['F1'],route:'/login'}]}
 put(join(room,'studio.json'),JSON.stringify(original))
 for(const file of ['product.md','engineering.md'])put(join(room,file),'# Access\n\nF1\n')
 put(join(dirname(target),'app/unrelated/page.tsx'),'')
 const p=plan(room,dirname(target))
 assert.equal(p.preview.links[0].basis,'ambiguous')
 assert.equal(p.preview.scan.scope,'room')
 p.stage()
 assert.deepEqual(project(target).model,original)
})

test('healthy indexes alone cannot approve incomplete mapping or stale source links',t=>{
 const {room,put,plan,target}=fixture(t)
 put(join(room,'INDEX.md'),'# Sample\n'+fence('data',{id:'P',schemaVersion:1,capabilities:['web']}))
 put(join(room,'product.md'),'# Profile\n'+fence('data',{features:[{id:'F',name:'Profile'}]}))
 put(join(room,'experience.md'),fence('canvas',[{id:'A',name:'Account',featureIds:['F']}]))
 const sync=root=>persist(root,plan(root).inv,'P')
 sync(room)
 const p=plan(room)
 assert.equal(p.inv.integrity.state,'Healthy')
 assert.match(JSON.stringify(p.model.content.importChecks.gaps),/Missing feature document/)
 assert.ok(p.model.content.importChecks.notes.some(note=>note.includes('docId for F.')))
 p.stage()
 sync(target)
 const report=plan(target).model.content.importChecks
 assert.ok(!report.notes.some(note=>note.includes('docId for F.')))
 assert.equal(importGate(report).status,'accepted',JSON.stringify(report))
 assert.equal(importGate(report,['Broken link']).status,'blocked')
 put(join(target,'delivery.md'),'# New info')
 assert.equal(importGate(plan(target).model.content.importChecks).status,'blocked')
})

test('import distinguishes an empty architecture check from inspected files and reported issues',()=>{
 const level=(importsChecked,issues=[],architectureVersion=1)=>importChecks({
  architectureVersion,content:{architecture:{importsChecked,issues}}
 },{}).levels.architecture
 assert.deepEqual(level(0),{status:'not inspected',filesChecked:0})
 assert.deepEqual(level(undefined),{status:'not inspected'})
 assert.deepEqual(level(2),{status:'inspected',filesChecked:2})
 assert.equal(level(0,[{kind:'missing'}]).status,'issues')
 assert.equal(level(0,[],0).status,'unconfirmed')
 const rows=[{platformId:'TGT-1',caseId:'A'},{platformId:'TGT-1',caseId:'B'}]
 const {execution}=importChecks({content:{environmentResults:rows}},{}).levels
 assert.equal(execution.targets,2)
 assert.equal(execution.targetUnit,'case-environment')
 assert.equal(execution.platforms,1)
 assert.equal(execution.status,'not run')
})

test('import reports the same broken document and scope as accept with or without a code root',t=>{
 const {room,put,plan,target}=fixture(t)
 put(join(room,'INDEX.md'),'# Sample\n'+fence('data',{id:'P',schemaVersion:1,capabilities:['web']}))
 put(join(room,'product.md'),'# Profile\n'+fence('data',{features:[{id:'F',name:'Profile'}]}))
 put(join(room,'experience.md'),fence('canvas',[{id:'A',name:'Account',featureIds:['F']}]))
 plan(room).stage()
 const file=join(target,'product.md')
 put(file,readFileSync(file,'utf8')+'\n\n[Missing page](missing.md)\n')
 persist(target,plan(target).inv,'P')
 const call=(mode,args)=>{
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('./content.mjs',import.meta.url)),mode,target,...args],{encoding:'utf8'})
  assert.equal(r.status,mode==='accept'?1:0,r.stderr)
  return JSON.parse(r.stdout)
 }
 for(const args of [[],['--code',dirname(target)]]){
  const preview=call('import',args).importChecks,gate=call('accept',args)
  assert.equal(preview.status,'blocked')
  assert.deepEqual(preview.gaps.map(g=>g.label),['Document references'])
  assert.match(JSON.stringify(preview.gaps),/missing\.md/)
  assert.deepEqual(preview,Object.fromEntries(Object.keys(preview).map(k=>[k,gate[k]])))
 }
})

test('Markdown without a feature inventory cannot claim recorded relationships',()=>{
 const checks=importChecks({content:{}},{})
 assert.equal(importGate(checks).status,'blocked')
 assert.equal(importGate(checks).levels.relationships.status,'incomplete')
 assert.equal(importGate(checks,[],{
  operations:[],operationConflicts:[],products:{selected:1,boundaries:[]},sourceParity:{items:[],counts:{}},
  routeBudget:{},testBudget:{},relationships:[],architecture:{},limits:[]
 }).levels.relationships.status,'incomplete')
})

test('a package warning shared by content and link validation appears once and unrelated broken links remain',()=>{
 const notice='Package system/ lacks an expected document'
 const checked=importChecks({content:{}},{warnings:[notice]})
 const report=importGate(checked,[notice,'Missing reference','Missing reference'])
 assert.deepEqual(report.gaps.filter(row=>['Source warnings','Document references'].includes(row.label)),[
  {label:'Source warnings',ids:[notice]},{label:'Document references',ids:['Missing reference']}])
 assert.equal(report.status,'blocked')
})

test('migration preview identifies mixed legacy sources, verifies the owner bytes and protects the original',t=>{
 const {room,plan,target,put}=fixture(t)
 put(join(room,'INDEX.md'),'# Archive\n')
 put(join(room,'system/10-access.md'),'# Hak Akses\n\nPrivate description stays local.')
 put(join(room,'experience.md'),fence('canvas',[{id:'S1',name:'Start',route:'/start',actions:[],views:[]}]))
 const p=plan(room),m=p.preview.migration
 assert.equal(m.from.schema,null)
 assert.equal(m.from.layout,'mixed')
 assert.equal(m.to.schema,1)
 assert.equal(m.writes,0)
 assert.equal(m.status,'preview')
 assert.ok(m.files.some(f=>f.path==='INDEX.md'&&f.before&&f.action==='update'))
 assert.ok(m.files.some(f=>f.path==='product.md'&&f.action==='create'))
 assert.ok(!existsSync(join(room,'product.md')))
 assert.doesNotMatch(JSON.stringify(m),/Private description/)
 assert.ok(m.documents.some(d=>d.path==='system/10-access.md'))
 assert.equal(p.preview.confirm,plan(room).preview.confirm)
 const stale=plan(room)
 stale.preview.migration.files[0].after='0'
 assert.throws(()=>stale.stage(),/confirm/)
 assert.ok(!existsSync(target))
 const stage=p.stage()
 assert.equal(stage.sourceRevision,p.inv.revision)
 assert.equal(stage.preserved.documents,3)
 assert.equal(project(target).model.screens[0].id,'S1')
 assert.equal(readFileSync(join(room,'INDEX.md'),'utf8'),'# Archive\n')
 assert.equal(project(room).model.schemaVersion,undefined)
})
test('a JSON model may already be structured and a repeated stage has no owner edits',t=>{
 const {room,plan,put}=fixture(t)
 put(join(room,'INDEX.md'),'# Example')
 put(join(room,'studio.json'),JSON.stringify({schemaVersion:1,id:'P',capabilities:[],screens:[]}))
 const preview=plan(room).preview
 assert.equal(preview.migration.from.storage,'studio.json')
 assert.equal(preview.migration.from.format,'structured')
 assert.equal(preview.migration.status,'unchanged')
 assert.deepEqual(preview.migration.files,[])
})
