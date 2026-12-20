import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,mkdtempSync,readFileSync,rmSync,readdirSync,existsSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {scanSession} from './scan-incremental.mjs'
import {codeCommand} from './code-command.mjs'
import {scanInputs} from './project-workflow.mjs'
import {detectProject} from './project-entry.mjs'
import {importPlan} from './import-plan.mjs'
import {mappedAnalysis} from './contract-checks.mjs'
import {renderFlow} from './flow-export.mjs'
import {readCode} from './code-view.mjs'
import {fence} from './project.mjs'
function fixture(t){
 const base=realpathSync(mkdtempSync(join(tmpdir(),'genora-local-graph-')))
 t.after(()=>rmSync(base,{recursive:true,force:true,maxRetries:4}))
 const home=join(base,'profile'),root=join(base,'a','repo')
 mkdirSync(home,{mode:0o700})
 const put=(name,src,dir=root)=>{
  const file=join(dir,name)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,src)
 }
 const path='app/api/books/route.ts'
 put(path,'export function GET(){return Response.json({books:[]},{status:200})}')
 const storage={home}
 return {base,root,storage,home,put,path}
}
test('one owner supplies scan, import preview, query, mapped Studio and offline export without editing the project',async t=>{
 const {root,path,put,storage}=fixture(t)
 const doc=(name,data)=>put('.room/'+name+'.md','# '+name+'\n'+fence('data',data))
 doc('INDEX',{schemaVersion:1,id:'P',title:'Catalog',capabilities:['api']})
 doc('engineering',{endpoints:[{id:'API-001',kind:'api',name:'Books',method:'GET',path:'/api/books',source:path}]})
 const original=readFileSync(join(root,'.room/engineering.md'))
 const {opts,loaded}=scanInputs(detectProject(root))
 const session=scanSession(root,opts,storage)
 const scan=scanProject(root,{...opts,session,recordedInventory:loaded.inv})
 const preview=importPlan(loaded.input,loaded.inv,root,{products:['all']}).preview
 const hit=codeCommand(root,'API-001',{})
 const mapped=mappedAnalysis(opts.model,loaded.inv,true).flow
 const html=await renderFlow(mapped)
 const offline=JSON.parse(html.match(/id="flow-data">([\s\S]+?)<\/script>/)[1])
 for(const flow of [scan.flow,preview.scan.flow,mapped,offline])
  assert.ok(flow.nodes.some(n=>n.id==='API-001'&&n.source===path))
 assert.equal(hit.selected.id,'API-001')
 assert.equal(hit.selected.path,path)
 assert.equal(readCode(offline).revision,readCode(mapped).revision)
 assert.equal(loaded.inv.revision,preview.revision)
 assert.deepEqual(readFileSync(join(root,'.room/engineering.md')),original)
 assert.ok(!existsSync(join(root,'.genora')))
 loaded.inv.verifySource()
})

import {graphEnvelope,inspectEnvelope} from './graph-format.mjs'
const identity={project:'1'.repeat(64),scope:'2'.repeat(64),sources:'3'.repeat(64),engine:'4'.repeat(64),
 policy:'5'.repeat(64),parser:'example-1'}
const sampleCoverage={selected:3,inspected:2,partial:true}
const parts=()=>({catalog:{nodes:[],limits:[],analysis:sampleCoverage},relations:{edges:[],unresolved:[]},
 impact:{tests:[],relationships:[],flow:{nodes:[]},relationshipReview:{items:[]}}})
const envelope=()=>graphEnvelope(identity,'a'.repeat(64),sampleCoverage,parts())
test('only matching versioned sections and coverage are reusable',()=>{
 const data=envelope(),result=inspectEnvelope(data,identity)
 assert.equal(result.state,'ready')
 assert.deepEqual(result.header.coverage,{selected:3,inspected:2,partial:true})
 assert.deepEqual(result.loaded(),[])
 assert.deepEqual(result.read('catalog'),parts().catalog)
 for(const schema of [0,2,undefined]){
  const copy=envelope()
  copy.header.schema=schema
  assert.equal(inspectEnvelope(copy,identity).state,'unsupported version')
 }
 for(const field of ['identity','revision','coverage','inventory']){
  const copy=envelope()
  delete copy.header[field]
  assert.notEqual(inspectEnvelope(copy,identity).state,'ready')
 }
 for(const field of Object.keys(identity))assert.equal(inspectEnvelope(data,{...identity,[field]:field==='parser'?'parser-2':'e'.repeat(64)}).state,field+' changed')
 assert.equal(inspectEnvelope({modules:new Map()},identity).state,'missing format')
})

test('coverage cannot hide omitted files or accept a modified manifest',()=>{
 assert.throws(()=>graphEnvelope(identity,'a'.repeat(64),{selected:2,inspected:1,partial:false},{}),/identity/)
 const changed=envelope()
 changed.header.coverage.selected++
 assert.equal(inspectEnvelope(changed,identity).state,'invalid manifest')
 const bad=envelope()
 bad.parts.impact[0]^=1
 assert.equal(inspectEnvelope(bad,identity).state,'invalid section')
})

import {graphInputs} from './graph-identity.mjs'
test('canonical roots isolate same-name worktrees, products, source scope and manual revisions',t=>{
 const {base,root,put,path}=fixture(t)
 const other=join(base,'b','repo')
 put(path,readFileSync(join(root,path)),other)
 for(const dir of [root,other]){
  put('.git','gitdir: ../../common/worktrees/'+dir.split(/[\\/]/).at(-2),dir)
  put('apps/site/Home.ts','export function go(){}',dir)
  put('apps/admin/Home.ts','export function go(){}',dir)
 }
 const initial=graphInputs(root),second=graphInputs(other)
 assert.equal(initial.state,'ready')
 assert.equal(initial.identity.sources,second.identity.sources)
 assert.notEqual(initial.identity.project,second.identity.project)
 const site=graphInputs(root,{products:['apps/site']})
 const admin=graphInputs(root,{products:['apps/admin']})
 assert.notEqual(site.identity.scope,admin.identity.scope)
 assert.notEqual(site.identity.policy,admin.identity.policy)
 assert.ok(!Object.keys(site.hashes).includes('apps/admin/Home.ts'))
 assert.notEqual(graphInputs(root,{},'a').identity.scope,graphInputs(root,{},'b').identity.scope)
 assert.notEqual(initial.identity.scope,graphInputs(root,{scopeManifest:{digest:'b'}}).identity.scope)
 assert.ok(!JSON.stringify(initial.identity).includes('repo'))
})

test('shared hosting affects automatic HTML scope. Explicit product scope excludes the root declaration',t=>{
 const {root,put,path}=fixture(t)
 const model={screens:[{source:'apps/site/index.html'}]}
 put('apps/site/index.html','<body>OK</body>')
 put('vercel.json','{"outputDirectory":"apps/site"}')
 const read=()=>graphInputs(root,{model})
 const before=read()
 assert.ok(before.hashes['vercel.json'])
 assert.ok(!before.hashes[path])
 put('vercel.json','{"outputDirectory":"apps/demo"}')
 assert.notEqual(before.identity.sources,read().identity.sources)
 assert.equal(graphInputs(root,{model,products:['apps/site']}).hashes['vercel.json'],undefined)
 assert.notEqual(read().identity.scope,graphInputs(root,{model:{...model,id:'test'}}).identity.scope)
 put('apps/site/tokens.ts','throw Error()')
 assert.equal(read().state,'protected selection')
})

test('explicit test references and source evidence bind nonstandard file extensions',t=>{
 const {root,put}=fixture(t)
 const model={cases:[{testFile:'suite.feature'}],evidence:[{kind:'source',ref:'https://github.com/org/repo/blob/1234567/entry.txt'}]}
 put('suite.feature','case A');put('entry.txt','entry A')
 const a=graphInputs(root,{model})
 assert.ok(a.hashes['suite.feature']&&a.hashes['entry.txt'])
 put('entry.txt','entry B')
 const b=graphInputs(root,{model})
 assert.notEqual(a.identity.sources,b.identity.sources)
 put('suite.feature','case B')
 assert.notEqual(b.identity.sources,graphInputs(root,{model}).identity.sources)
})

import {graphProjection} from './graph-projection.mjs'
import {codeIndex} from './code-index.mjs'
import {loanExample} from './loan-fixture.mjs'
import {serialize} from 'node:v8'
test('derived graph excludes decisions, live evidence and test result records. Rebuild leaves decisions intact',t=>{
 const {root,put}=fixture(t)
 for(const [path,text] of Object.entries(loanExample))put(path,text)
 const source=scanProject(root),index=codeIndex(source)
 const prior=source.relationshipReview.items[0]
 const decisions=[{key:prior.key,fingerprint:prior.fingerprint,status:'accepted',actor:'Reviewer',reason:'Internal record'}]
 const before=JSON.stringify(decisions)
 const reviewed=scanProject(root,{decisions})
 assert.equal(graphProjection(identity,index,reviewed),undefined)
 source.tests.push({path:'tests/order.test.ts',run:{body:'PRIVATE_RUN'},actor:'PRIVATE_ACTOR'})
 const clean=graphProjection(identity,index,source)
 assert.equal(inspectEnvelope(clean,identity).state,'ready')
 for(const marker of ['PRIVATE_RUN','PRIVATE_ACTOR','Internal record'])assert.ok(!serialize(clean).includes(marker))
 assert.equal(graphProjection(identity,index,{...source,flow:{observations:{}}}),undefined)
 assert.equal(scanProject(root,{decisions}).relationshipReview.items[0].status,'accepted')
 assert.equal(JSON.stringify(decisions),before)
})

import {cacheStore} from './scan-cache-store.mjs'
import {readDecisions} from './scan-review.mjs'
test('clearing a persisted projection and rebuilding from scratch cannot modify external records',t=>{
 const {root,base,storage,put}=fixture(t)
 for(const [path,text] of Object.entries(loanExample))put(path,text)
 const clean=scanProject(root),{key,fingerprint}=clean.relationshipReview.items[0]
 put('decisions.json',JSON.stringify([{key,fingerprint,status:'rejected',actor:'Reviewer',reason:'Keep separate'}]),base)
 put('runs.json',JSON.stringify({result:'failed',evidenceId:'EV-01'}),base)
 const paths=['decisions.json','runs.json'].map(file=>join(base,file))
 const bytes=()=>paths.map(file=>readFileSync(file))
 const before=bytes()
 const cache=cacheStore(root,'cold-rebuild',storage)
 for(let i=0;i<2;i++){
  assert.equal(cache.load().state,'cold')
  const source=scanProject(root)
  assert.ok(cache.save(graphProjection(identity,codeIndex(source),source)))
  assert.equal(inspectEnvelope(cache.load().value,identity).state,'ready')
  const replay=scanProject(root,{decisions:readDecisions(paths[0])})
  assert.equal(replay.relationshipReview.items[0].status,'rejected')
  assert.ok(cache.clear())
  assert.deepEqual(bytes(),before)
 }
})

import {graphStore} from './graph-store.mjs'
test('private graph retention uses one encrypted slot and honors storage restrictions',t=>{
 const {root,storage,home}=fixture(t)
 const data=envelope(),store=options=>graphStore(root,{}, {...storage,...options})
 assert.equal(store({enabled:false}).load(identity).state,'disabled')
 assert.equal(store({enabled:false}).save(data,identity),false)
 assert.equal(store({maxBytes:8}).save(data,identity),false)
 assert.equal(existsSync(join(home,'.genora')),false)
 assert.equal(store({home:root}).save(data,identity),false)
 assert.equal(existsSync(join(root,'.genora')),false)
 assert.ok(store().save(data,identity))
 const dir=join(home,'.genora/scan-cache')
 const entry=()=>readdirSync(dir).filter(name=>name.endsWith('.bin'))
 const original=readFileSync(join(dir,entry()[0]))
 assert.ok(!original.includes(data.generation))
 const ro=store({readOnly:true})
 assert.equal(ro.load(identity).state,'ready')
 assert.ok(!ro.save(data,identity)&&!ro.clear())
 assert.deepEqual(readFileSync(join(dir,entry()[0])),original)
 const next=graphEnvelope(identity,'b'.repeat(64),data.header.coverage,parts())
 assert.ok(store().save(next,identity))
 assert.equal(entry().length,1)
 assert.ok(!store({maxBytes:8}).save(data,identity))
 assert.equal(store().load(identity).generation,next.generation)
 for(const when of ['created','written']){
  const failure=store({stage:name=>{if(name===when)throw Object.assign(Error('Space unavailable'),{code:'ENOSPC'})}})
  assert.ok(!failure.save(data,identity))
  assert.equal(store().load(identity).generation,next.generation)
  assert.ok(!readdirSync(dir).some(n=>n.endsWith('.tmp')))
 }
})

test('an interruption or truncated temporary file cannot select an incomplete generation',t=>{
 const {root,home,storage}=fixture(t),dir=join(home,'.genora','scan-cache')
 const old=envelope(),next=graphEnvelope(identity,'2'.repeat(64),old.header.coverage,parts())
 const store=graphStore(root,{},storage)
 assert.ok(store.save(old,identity))
 for(const step of ['encoded','created','written','flushed','verified','truncate']){
  const observed=[]
  const attempt=graphStore(root,{}, {...storage,stage:name=>{
   observed.push([name,store.load(identity).generation])
   if(step===name)throw Error('interruption')
   if(step==='truncate'&&name==='flushed'){
    const file=readdirSync(dir).find(f=>f.endsWith('.tmp'))
    writeFileSync(join(dir,file),'broken')
   }
  }})
  assert.equal(attempt.save(next,identity),false)
  assert.ok(observed.length&&observed.every(([,id])=>id===old.generation))
  assert.equal(store.load(identity).generation,old.generation)
  assert.ok(!readdirSync(dir).some(f=>f.endsWith('.tmp')))
 }
 assert.ok(store.save(next,identity))
 assert.equal(store.load(identity).generation,next.generation)
})

test('missing, substituted and semantically invalid sections cannot supersede usable evidence',t=>{
 const {root,storage}=fixture(t),store=graphStore(root,{},storage)
 const data=envelope()
 assert.ok(store.save(data,identity))
 for(const key of ['catalog','relations','impact']){
  const bad=envelope()
  const short=envelope()
  short.parts[key]=short.parts[key].subarray(0,1)
  assert.ok(!store.save(short,identity))
  delete bad.parts[key]
  assert.equal(inspectEnvelope(bad,identity).state,'invalid section')
  assert.ok(!store.save(bad,identity))
 }
 const other=parts()
 other.catalog.nodes.push({id:'a',label:'item',kind:'service'})
 const swapped=graphEnvelope({...identity,project:'d'.repeat(64)},'b'.repeat(64),sampleCoverage,other)
 const bad=envelope()
 bad.parts.catalog=swapped.parts.catalog
 assert.ok(!store.save(bad,identity))
 assert.equal(inspectEnvelope(swapped,identity).state,'project changed')
 other.relations.edges.push({from:'a',to:'missing',kind:'call',directed:true})
 assert.throws(()=>graphEnvelope(identity,'a'.repeat(64),sampleCoverage,other),/fresh scan/)
 other.relations.edges=[]
 other.catalog.nodes.push({...other.catalog.nodes[0]})
 assert.throws(()=>graphEnvelope(identity,'a'.repeat(64),sampleCoverage,other),/fresh scan/)
 assert.equal(store.load(identity).generation,data.generation)
})

test('malformed nested assertions, decisions and relationships are rejected before caching',()=>{
 for(const patch of [
  {tests:[{path:'x.ts',assertions:[null]}]},{tests:[{path:'x.ts',featureIds:{},assertions:[]}]},
  {tests:[{path:'x.ts',confirmedFeatureIds:['F1'],assertions:[]}]},{flow:{nodes:[null]}},{relationships:[null]},
  {relationshipReview:{items:[{status:'accepted',featureId:'FEAT-1'}]}},{decisions:[]}
 ]){
  const data=parts()
  Object.assign(data.impact,patch)
  assert.throws(()=>graphEnvelope(identity,'a'.repeat(64),sampleCoverage,data),/Invalid graph impact/)
 }
})

import {checksum} from './checkpoints.mjs'
test('a valid checksum for undecodable bytes still gives a recovery reason',()=>{
 const data=envelope()
 const bytes=data.parts.impact=Buffer.from('invalid')
 data.header.inventory.impact={bytes:bytes.length,hash:checksum(bytes)}
 data.generation=checksum(JSON.stringify(data.header))
 assert.throws(()=>inspectEnvelope(data,identity).read('impact'),/Invalid graph impact.*fresh scan/)
})

import {renameSync,statSync,utimesSync} from 'node:fs'
import {impactDelta} from './scan-invalidation.mjs'
test('moving across products, same-size edits with restored times and ambiguous copies preserve both inventories',t=>{
 const {root,put}=fixture(t)
 const from='apps/site/a.ts',to='apps/mobile/A.ts'
 const snapshot=()=>({hashes:graphInputs(root,{products:['all']}).hashes,edges:[]})
 put(from,'export const a=1')
 const before=snapshot(),file=join(root,from),stat=statSync(file)
 put(from,'export const a=2')
 utimesSync(file,stat.atime,stat.mtime)
 const edit=snapshot()
 assert.deepEqual(impactDelta({previous:before,current:edit}).changed,[from])
 mkdirSync(dirname(join(root,to)),{recursive:true})
 renameSync(file,join(root,to))
 const after=snapshot(),delta=impactDelta({previous:edit,current:after})
 assert.deepEqual(delta.added,[to])
 assert.deepEqual(delta.removed,[from])
 assert.deepEqual(delta.moved,[{from,to,basis:'unique identical bytes',confidence:'candidate'}])
 put('copy.ts','export const a=2')
 assert.deepEqual(impactDelta({previous:edit,current:snapshot()}).moved,[])
 assert.deepEqual(impactDelta({previous:snapshot(),current:edit}).moved,[])
 rmSync(join(root,'copy.ts'))
 const initial=snapshot(),changed=to.replace('A.ts','a.ts')
 renameSync(join(root,to),join(root,changed))
 const rename=impactDelta({previous:initial,current:snapshot()})
 assert.deepEqual(rename.added,[changed])
 assert.deepEqual(rename.removed,[to])
 assert.deepEqual(rename.moved.map(r=>[r.from,r.to]),[[to,changed]])
})

test('previous and current symbol and storage dependencies retain diamond callers, isolate independent files and stop cycles',t=>{
 const {root,storage,put}=fixture(t)
 for(const [file,source] of Object.entries(loanExample))put(file,source)
 put('independent.ts','export function other(){}')
 put('leaf.ts','export function unit(){return 7}')
 put('barrel.ts',"export {unit} from './leaf'")
 put('one.ts',"import {unit} from './barrel';export function one(){return unit()}")
 put('two.ts',"import {unit} from './leaf';import {join} from './top';export function two(){return unit()+join()}")
 put('top.ts',"import {one} from './one';import {two} from './two';export function join(){return one()+two()}")
 const run=()=>scanProject(root,{session:scanSession(root,{},storage)}).incremental
 assert.equal(run().stored,true)
 put('leaf.ts','export function unit(){return 8}')
 const edit=run().impact
 assert.deepEqual(edit.affected,['barrel.ts','leaf.ts','one.ts','top.ts','two.ts'])
 put('prisma/schema.prisma',loanExample['prisma/schema.prisma'].replace('bookId Int','bookId String'))
 const impact=run().impact
 for(const path of ['lib/loans.ts','app/api/loans/route.ts','app/books/page.tsx'])assert.ok(impact.affected.includes(path),path)
 assert.ok(!impact.affected.includes('independent.ts'))
 put('prisma/schema.prisma','model Book {\n id Int @id\n}')
 const gone=run().impact
 for(const path of ['lib/loans.ts','app/api/loans/route.ts','app/books/page.tsx'])assert.ok(gone.affected.includes(path),path)
 assert.deepEqual(run().impact.affected,[])
})

test('alias, deployment config and policy edits invalidate the appropriate baseline',t=>{
 const {root,storage,put}=fixture(t)
 put('one.ts','export function use(){return 1}')
 put('two.ts','export function use(){return 2}')
 put('app.ts',"import {use} from '@lib'; export function run(){return use()}")
 put('tests/run.test.ts',"import {run} from '../app';test('consumer',()=>run())")
 const cfg=name=>put('tsconfig.json',JSON.stringify({compilerOptions:{baseUrl:'.',paths:{'@lib':[name]}}}))
 const run=(model={})=>scanProject(root,{model,session:scanSession(root,{model},storage)})
 cfg('one.ts')
 put('vercel.json','{}')
 const first=run()
 const targets=x=>x.syntax.calls.map(c=>x.syntax.symbols.find(s=>s.id===c.to).path)
 assert.ok(targets(first).includes('one.ts'))
 assert.equal(run().incremental.mode,'incremental')
 cfg('two.ts')
 const changed=run()
 assert.equal(changed.incremental.reason,'configuration changed')
 assert.ok(changed.incremental.impact.affected.includes('app.ts'))
 assert.ok(changed.incremental.impact.tests.some(t=>t.path==='tests/run.test.ts'))
 assert.deepEqual(changed.syntax.calls,scanProject(root,{model:{}}).syntax.calls)
 assert.ok(targets(changed).includes('two.ts')&&!targets(changed).includes('one.ts'))
 put('vercel.json','{"redirects":[]}')
 const deployment=run()
 assert.equal(deployment.incremental.reason,'configuration changed')
 assert.ok(deployment.incremental.impact.affected.includes('app/api/books/route.ts'))
 const scoped=run({screens:[{id:'S',name:'Test',source:'app.ts',actions:[]}]})
 assert.equal(scoped.incremental.reason,'policy changed')
 assert.equal(scoped.incremental.metrics.modulesReused,0)
})

test('removing and restoring a target separates dangling sites from removed symbols and replays owner decisions',t=>{
 const {root,storage,put}=fixture(t)
 for(const [path,text] of Object.entries(loanExample))put(path,text)
 const run=decisions=>scanProject(root,{session:scanSession(root,{},storage),decisions})
 const initial=run(),s=initial.syntax.symbols.find(s=>s.name==='createLoan'&&s.path==='lib/loans.ts')
 const {key,fingerprint}=initial.relationshipReview.items[0]
 const decisions=[{key,fingerprint,status:'accepted',actor:'Owner',reason:'Verified path'}]
 put('lib/loans.ts','export const unavailable=true')
 const broken=run(decisions)
 assert.ok(!broken.syntax.calls.some(c=>c.to===s.id))
 assert.ok(broken.incremental.syntax.changes.some(c=>c.id===s.id&&['removed','not observed'].includes(c.kind)))
 assert.ok(broken.incremental.syntax.references.some(r=>r.previousTarget===s.id&&r.state==='unresolved'))
 const compare=scanProject(root,{previous:initial}).comparison.syntax
 assert.deepEqual(compare.references,broken.incremental.syntax.references)
 const loss=compare.references.find(r=>r.previousTarget===s.id)
 assert.equal(loss.targetPresent,compare.status==='partial'?null:false)
 assert.equal(broken.relationshipReview.counts.accepted,0)
 assert.ok(broken.relationshipReview.unmatched.includes(key)||broken.relationshipReview.counts.stale)
 put('lib/loans.ts',loanExample['lib/loans.ts'])
 const restored=run(decisions)
 assert.ok(restored.syntax.calls.some(c=>c.to===s.id))
 assert.equal(restored.relationshipReview.counts.accepted,1)
 const replay=restored.relationshipReview.items.find(item=>item.key===key)
 assert.equal(replay.fingerprint,fingerprint)
 assert.equal(replay.status,'accepted')
 assert.deepEqual(run(decisions).incremental.syntax.references,[])
})

test('nested calls sharing a start retain distinct ranges and deleting a call keeps its target',t=>{
 const {root,storage,put}=fixture(t)
 const run=()=>scanProject(root,{session:scanSession(root,{},storage)})
 const body='class A { run() {} } function make(){return new A()} function use(){make().run()}'
 put('chain.ts',body)
 const first=run(),target=first.syntax.symbols.find(s=>s.name==='run')
 assert.ok(first.syntax.calls.some(c=>c.to===target.id))
 assert.deepEqual(run().incremental.syntax.references,[])
 put('chain.ts',body.replace('make().run()','make()'))
 const changed=run().incremental.syntax.references
 assert.ok(changed.some(x=>x.previousTarget===target.id&&x.state==='site absent'&&x.targetPresent===true))
})

import {scopeKey} from './scan-incremental.mjs'
test('old or invalid metadata and broad edits explain full scans and preserve the real change list',t=>{
 const {root,put,storage}=fixture(t)
 const store=cacheStore(root,scopeKey({}),storage)
 const run=()=>scanProject(root,{session:scanSession(root,{},storage)}).incremental
 for(let i=0;i<32;i++)put('lib/f'+i+'.ts','export const x='+i)
 assert.equal(run().stored,true)
 assert.ok(store.save({legacy:true}))
 assert.equal(run().reason,'incompatible baseline')
 const prior=store.load().value
 prior.modules.set('fake.ts',{resolutions:[null]})
 assert.ok(store.save(prior))
 assert.equal(run().reason,'invalid')
 for(let i=0;i<20;i++)put('lib/f'+i+'.ts','export const x='+(i+100))
 const edit=run()
 assert.equal(edit.mode,'full')
 assert.equal(edit.reason,'broad change')
 assert.equal(edit.impact.changed.length,20)
 assert.equal(edit.metrics.modulesReused,0)
 assert.ok(edit.limits.some(l=>l.includes('Full scan')))
 assert.equal(run().mode,'incremental')
 put('huge.ts',' '.repeat(512*1024+1))
 const tooLarge=run()
 assert.equal(tooLarge.stored,false)
 assert.equal(tooLarge.reason,'incomplete')
 assert.ok(!Object.hasOwn(store.load().value.hashes,'huge.ts'))
})

import {spawnSync} from 'node:child_process'
function child(home,source,...args){
 const p=spawnSync(process.execPath,['--liftoff-only','--input-type=module','-e',source,...args],{cwd:import.meta.dirname,
  env:{...process.env,HOME:home,USERPROFILE:home,GENORA_GRAPH_CACHE:'on'},encoding:'utf8',timeout:45000,maxBuffer:16*1024*1024})
 assert.equal(p.status,0,p.stderr)
 return JSON.parse(p.stdout)
}
const publish=`import {projectCommand} from './project-workflow.mjs'
 const out=projectCommand(['rescan',process.argv[1]])
 console.log(JSON.stringify(out.scan.incremental))`
const query=`import Module from 'node:module'
 const old=Module._load
 let parsers=0
 Module._load=function(name,...rest){
  const mod=old.call(this,name,...rest)
  if(name!=='typescript')return mod
  return new Proxy(mod,{get(x,k){
   if(k!=='createSourceFile')return x[k]
   return (...args)=>{parsers++;return x[k](...args)}
  }})
 }
 const {codeCommand}=await import('./code-command.mjs')
 const [root,name,options]=process.argv.slice(1)
 const result=codeCommand(root,name,JSON.parse(options||'{}'))
 console.log(JSON.stringify({parsers,result}))`
test('a fresh process validates a previous graph, skips TypeScript parsing and falls back after a byte change',t=>{
 const {root,home,put}=fixture(t)
 put('calc.ts','export function calculate(){return 7}')
 const live=child(home,query,root,'calculate')
 assert.equal(live.result.lookup.source,'live scan')
 assert.ok(live.parsers>0)
 const saved=child(home,publish,root)
 assert.equal(saved.graph?.state,'stored',JSON.stringify(saved.limits))
 for(const name of [live.result.selected.id,'calc.ts::calculate','calculate']){
  const hit=child(home,query,root,name)
  assert.equal(hit.parsers,0)
  assert.equal(hit.result.lookup.source,'verified index')
  assert.equal(hit.result.revision,live.result.revision)
  assert.deepEqual(hit.result.selected,live.result.selected)
  const {lookup,...expected}=child(home,query,root,name,'{"no-index":true}').result
  const {lookup:source,...observed}=hit.result
  assert.deepEqual(observed,expected)
 }
 put('calc.ts','export function calculate(){return 8}')
 const changed=child(home,query,root,'calculate')
 assert.equal(changed.result.lookup.reason,'sources changed')
 assert.ok(changed.parsers>0)
 assert.notEqual(changed.result.revision,live.result.revision)
})

import {graphSession} from './graph-session.mjs'
import {searchCode} from './code-search.mjs'
test('a local symbol skips remote relation pages and an unresolved name skips all relation data',t=>{
 const {root,storage,put}=fixture(t)
 put('jobs.ts',Array.from({length:200},(_,i)=>'export function f'+i+'(){return f'+(i+1)+'()}').join('\n'))
 const opts={products:['all']},session=graphSession(root,opts,null,storage)
 const scan=scanProject(root,opts)
 assert.equal(session.publish(scan).state,'stored')
 const hit=session.load('f20')
 assert.deepEqual(hit.sections,['catalog','relations'])
 assert.ok(hit.pages.loaded>0&&hit.pages.loaded<hit.pages.total,JSON.stringify(hit.pages))
 const full=session.load('f20',{impact:true})
 assert.equal(full.pages.loaded,full.pages.total)
 assert.deepEqual(searchCode(hit.index,'f20'),searchCode(full.index,'f20'))
 const {lookup,...live}=codeCommand(root,'f20',{'no-index':true})
 assert.deepEqual(searchCode(hit.index,'f20'),live)
 assert.deepEqual(session.load('absent').sections,['catalog'])
 t.diagnostic(JSON.stringify({local:hit.pages,full:full.pages}))
})

const fallbackProbe=`
 const [root,mode]=process.argv.slice(1)
 const fs=await import('node:fs')
 if(mode==='off')process.env.GENORA_GRAPH_CACHE='off'
 if(mode==='denied'){
  const open=fs.default.openSync
  fs.default.openSync=(path,flags,...args)=>{
   if(String(path).includes('scan-cache')&&flags==='wx')throw Object.assign(Error('Denied'),{code:'EACCES'})
   return open(path,flags,...args)
  }
  ;(await import('node:module')).syncBuiltinESMExports()
 }
 const {projectCommand}=await import('./project-workflow.mjs')
 const {codeCommand}=await import('./code-command.mjs')
 const {renderFlow}=await import('./flow-export.mjs')
 const {lookup,...hit}=codeCommand(root,'calculate',{'no-index':mode==='direct'})
 const {scan}=projectCommand(['rescan',root])
 const html=await renderFlow(scan.flow)
 const flow=JSON.parse(html.split('id="flow-data">')[1].split('</script>')[0])
 console.log(JSON.stringify({hit,lookup,flow,stored:scan.incremental.stored,graph:scan.incremental.graph?.state}))
`
test('direct scans, queries and offline exports remain equivalent without usable local storage',t=>{
 const {root,put,home,base}=fixture(t)
 put('calc.ts','export function calculate(){return 71}')
 const probe=(mode,dir=home)=>child(dir,fallbackProbe,root,mode)
 const ref=probe('direct')
 assert.equal(ref.graph,'stored')
 assert.ok(ref.hit.selected.id&&ref.flow.nodes.length)
 const active=probe('active'),off=probe('off')
 assert.equal(active.lookup.source,'verified index')
 assert.equal(off.graph,'disabled')
 const dir=join(home,'.genora/scan-cache')
 for(const file of readdirSync(dir).filter(name=>name.endsWith('.bin')))writeFileSync(join(dir,file),'damaged')
 const damaged=probe('damaged')
 const other=join(base,'other')
 mkdirSync(other,{mode:0o700})
 const denied=probe('denied',other)
 assert.equal(denied.stored,false)
 for(const out of [off,damaged,denied])assert.equal(out.lookup.source,'live scan')
 for(const out of [active,off,damaged,denied]){
  assert.deepEqual(out.hit,ref.hit)
  assert.deepEqual(out.flow,ref.flow)
 }
 assert.ok(!existsSync(join(root,'.genora')))
})
