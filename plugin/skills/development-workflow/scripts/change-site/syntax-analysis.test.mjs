import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {syntaxAnalysis,syntaxDiff,syntaxSnapshot} from './syntax-analysis.mjs'
import {scanProject} from './scan-project.mjs'
import {scanSession} from './scan-incremental.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'genora-syntax-')),root=join(dir,'project'),home=join(dir,'home')
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
 mkdirSync(home)
 const put=(path,text)=>{
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,text)
 }
 put('tsconfig.json',JSON.stringify({compilerOptions:{baseUrl:'.',paths:{'@app/*':['src/*']}}}))
 put('src/price.ts','export function price(amount:number){if(amount<0)throw new Error("PRIVATE_TEXT");return amount*2}')
 put('src/one.ts',"import {price as calculate} from '@app/price';export function one(){return calculate(3)}")
 put('src/two.ts',"import {price} from './price'; export function two(){return price(1)}")
 put('src/other.ts','function orphan(){return true}; export const constant=1')
 return {root,put,home}
}
test('rescan exposes a shared dependency with two actual call sites and bounded static evidence',t=>{
 const {root,put}=fixture(t)
 put('src/more.rb','class Unavailable; end')
 put('src/other.py','def other(): pass')
 put('.env','SAMPLE_CREDENTIAL')
 put('src/bad.ts','function bad({syntax ')
 const scope=scanProject(root,{products:['all']}).syntax
 const target=scope.symbols.find(x=>x.name==='price'&&x.kind==='function')
 assert.ok(target,JSON.stringify(scope.limits))
 assert.ok(target.branches.some(b=>b.kind==='if'))
 assert.ok(target.outcomes.some(o=>o.kind==='throw'))
 assert.deepEqual(scope.shared.find(x=>x.id===target.id)?.consumers,['src/one.ts','src/two.ts'])
 assert.ok(scope.unusedCandidates.includes(scope.symbols.find(s=>s.name==='orphan').id))
 assert.equal(scope.coverage.skipped,1)
 assert.equal(scope.coverage.unsupported,1)
 assert.equal(scope.coverage.inspected,5)
 assert.ok(scope.symbols.some(x=>x.name==='other'&&x.language==='python'))
 assert.doesNotMatch(JSON.stringify(scope),/PRIVATE_TEXT|SAMPLE_CREDENTIAL|\.env|function bad/)
})
test('syntax comparison distinguishes comments, potential refactors, changed behavior and missing baselines',t=>{
 const {root,put,home}=fixture(t)
 const rescan=()=>scanProject(root,{session:scanSession(root,{}, {home})})
 const initial=rescan()
 assert.equal(initial.incremental.syntax.status,'unavailable')
 const id=initial.syntax.symbols.find(s=>s.name==='price'&&s.kind==='function').id
 put('src/price.ts','// editorial\nexport function price(amount:number){if(amount<0)throw new Error("PRIVATE_TEXT");return amount*2}')
 const comment=rescan()
 assert.deepEqual(comment.incremental.syntax.changes.map(x=>x.kind),['format or comments'])
 put('src/price.ts','export function price(value:number){if(value<0)throw new Error("PRIVATE_TEXT");return value*2}')
 const rename=rescan()
 assert.equal(rename.incremental.syntax.changes.find(x=>x.id===id)?.kind,'possible refactor')
 put('src/price.ts','export function price(value:number){if(value<0)throw new Error("PRIVATE_TEXT");return value*3}')
 const latest=scanProject(root,{previous:initial})
 assert.equal(latest.comparison.syntax.changes.find(x=>x.id===id)?.kind,'behavior review')
 const invalid={...syntaxSnapshot(initial.syntax),symbols:[{id:'SYM-untrusted',path:'../private.ts'}]}
 assert.equal(syntaxDiff(invalid,latest.syntax).status,'unavailable')
 assert.doesNotMatch(JSON.stringify(latest.comparison.syntax),/PRIVATE_TEXT/)
})
test('an incomplete syntax tree cannot establish symbol removal or a successful scan',t=>{
 const {root,put}=fixture(t)
 const run=()=>syntaxAnalysis(root,['src/price.ts'])
 const before=run()
 put('src/price.ts','export function price( {')
 const after=run(),result=syntaxDiff(before,after)
 assert.equal(result.status,'partial')
 assert.ok(result.changes.length>0)
 assert.ok(result.changes.every(c=>c.kind==='not observed'))
 assert.equal(after.symbols.length,0)
})

test('an explicit route keeps its direct helper within a bounded AST scan on a large checkout',t=>{
 const {root,put}=fixture(t)
 const source='app/api/items/route.ts',helper='src/zzz-reply.ts'
 put(source,"import {reply} from '../../../src/zzz-reply';export function GET(){return reply()}")
 put(helper,'export function reply(){return Response.json({available:true})}')
 for(let i=0;i<301;i++)put('src/a'+i+'.ts','export const row='+i)
 const model={endpoints:[{id:'READ',source,kind:'api',path:'/api/items',method:'GET'}]}
 const {syntax}=scanProject(root,{model})
 assert.equal(syntax.coverage.inspected,307)
 assert.equal(syntax.coverage.skipped,0)
 assert.ok(syntax.symbols.some(s=>s.path===source&&s.name==='GET'))
 assert.ok(syntax.symbols.some(s=>s.path===helper&&s.name==='reply'))
})

import {symbolGraph} from './symbol-graph.mjs'
test('scanner preserves actual branches and static imports separately from calls',t=>{
 const {root,put}=fixture(t)
 put('src/one.ts',"import {price} from './price'; export function one(x:boolean){if(x)price(1);else price(2)}")
 const scan=scanProject(root,{products:['all']})
 const graph=symbolGraph(scan.syntax)
 const links=graph.edges.filter(e=>graph.nodes.get(e.from).name==='one'&&e.kind==='call')
 assert.deepEqual(graph.summary,scan.structure)
 assert.equal(scan.flow.analysis.relations,graph.edges.length)
 assert.equal(links.length,2)
 assert.ok(links.every(e=>e.condition?.length))
 assert.notDeepEqual(links[0].condition,links[1].condition)
 assert.ok(graph.edges.some(e=>e.kind==='import'&&graph.nodes.get(e.from).path==='src/one.ts'&&graph.nodes.get(e.to).path==='src/price.ts'))
})

test('one status per selected structural source including unavailable and deferred files',t=>{
 const {root,put}=fixture(t)
 put('other.rb','class Demo; end')
 put('big.ts',' '.repeat(524289))
 put('bad.ts','function bad( {')
 put('binary.ts','\0not a script')
 put('unknown.ts','export function f(a){return eval(a)}')
 const paths=['other.rb','src/one.ts','big.ts','absent.ts','bad.ts','binary.ts','unknown.ts']
 const {coverage:c}=syntaxAnalysis(root,[...paths,'src/one.ts','.env','../bad.ts','private.ts'])
 assert.deepEqual(c.files.map(x=>x.path),paths.sort())
 assert.equal(c.selected,paths.length)
 assert.deepEqual(c.counts,{complete:1,partial:1,failed:3,unsupported:1,deferred:1})
 assert.equal(c.inspected,c.counts.complete+c.counts.partial)
 assert.equal(c.skipped,c.counts.failed+c.counts.deferred)
 assert.equal(c.files.find(x=>x.path==='absent.ts').reason,'unavailable')
 assert.equal(c.files.find(x=>x.path==='binary.ts').reason,'binary')
 assert.equal(c.files.find(x=>x.path==='big.ts').reason,'FILE_LIMIT')
 assert.equal(c.files.find(x=>x.path==='src/one.ts').status,'complete')
})

test('resource events retain trigger, limit, measurement and scope across simultaneous caps',t=>{
 const {root,put}=fixture(t)
 const files=['one.ts','two.ts']
 put(files[0],'export function one(){};one();one()')
 put(files[1],'export function two(){}')
 put('one.py','def f(): pass\nf()\nf()\n')
 const run=(budget,paths=files)=>syntaxAnalysis(root,paths,{budget}).coverage.budget.events
 for(const resource of ['files','bytes','symbols','calls']){
  const [e]=run({[resource]:1})
  assert.equal(e.resource,resource)
  assert.equal(e.limit,1)
  assert.ok(Number.isInteger(e.used)&&e.affected>0&&files.includes(e.firstPath))
  assert.equal(e.scope,['files','bytes'].includes(resource)?'inventory':'scripts')
 }
 assert.deepEqual(run({files:1,calls:1}).map(e=>e.resource),['files','calls'])
 assert.equal(run({workerMs:1},['one.py'])[0].resource,'workerMs')
 assert.deepEqual(run({calls:1},['one.py']).map(e=>e.resource),['calls'])
 assert.throws(()=>run({files:Infinity}),RangeError)
 put('exact.ts','//\u00e9')
 assert.deepEqual(run({fileBytes:4},['exact.ts']),[])
 assert.deepEqual(run({fileBytes:3},['exact.ts']),[
  {scope:'inventory',resource:'fileBytes',limit:3,used:4,affected:1,firstPath:'exact.ts'}
 ])
})

test('raw sites, resolved calls, file-level language caps and unresolved calls have distinct events',t=>{
 const {root,put}=fixture(t)
 put('a.ts','function f(){};f();f();f()')
 put('a.py','def f(): pass\ng()\ng()\n')
 const run=(path,budget)=>syntaxAnalysis(root,[path],{budget})
 const events=(path,budget)=>run(path,budget).coverage.budget.events.map(e=>[e.resource,e.used,e.limit])
 assert.deepEqual(events('a.ts',{calls:1,unresolved:1}),[['pending',2,2],['calls',1,1]])
 assert.deepEqual(events('a.py',{fileSymbols:1}),[['fileSymbols',1,1]])
 assert.deepEqual(events('a.py',{fileCalls:1}),[['fileCalls',1,1]])
 const py=run('a.py',{unresolved:1})
 assert.equal(py.unresolved.length,1)
 assert.equal(py.coverage.budget.events[0].resource,'unresolved')
})

test('source groups honor exact byte and count boundaries while oversized files leave room for smaller ones',t=>{
 const {root,put}=fixture(t)
 const paths=['a.ts','b.ts','c.ts','d.ts','e.ts','f.ts','g.ts']
 for(const [i,n]of [9,3,4,2,8,2,2].entries())put(paths[i],'/'.repeat(n))
 const {coverage:c}=syntaxAnalysis(root,paths,{budget:{groupBytes:8,groupFiles:2,files:6,bytes:21}})
 assert.equal(c.bytes,21)
 assert.equal(c.inspected,6)
 assert.deepEqual(c.batches,{groups:4,peakFiles:2,peakBytes:8,peakActive:1,bufferedGroups:0,compilerGroups:1,peakCompilerFiles:6})
 assert.equal(c.files[0].reason,'groupBytes')
 assert.equal(c.files.at(-1).status,'complete')
 assert.equal(c.budget.events[0].used,9)
 const strict=syntaxAnalysis(root,paths.slice(0,2),{budget:{groupBytes:8,bytes:9,files:1}})
 assert.equal(strict.coverage.bytes,3)
 assert.equal(strict.coverage.files[1].status,'complete')
 assert.equal(syntaxAnalysis(root,paths.slice(0,1),{budget:{groupBytes:4,fileBytes:5}}).coverage.files[0].reason,'FILE_LIMIT')
})

test('cancelled scans defer unstarted files and a retry contains no duplicate symbols',t=>{
 const {root}=fixture(t)
 const paths=['src/two.ts','src/price.ts']
 const cancelled=syntaxAnalysis(root,paths,{signal:AbortSignal.abort()})
 assert.equal(cancelled.coverage.counts.deferred,2)
 assert.equal(cancelled.coverage.bytes,0)
 const scanned=syntaxAnalysis(root,paths)
 assert.equal(scanned.calls.length,1)
 assert.equal(scanned.symbols.length,new Set(scanned.symbols.map(s=>s.id)).size)
})

test('invalid UTF-8 expanding past the group cap cannot discard neighboring Python groups',t=>{
 const {root,put}=fixture(t)
 put('a.py','def a(): pass\n')
 put('b.py',Buffer.alloc(8,255))
 put('c.py','def c(): pass\n')
 const {coverage:c,symbols}=syntaxAnalysis(root,['a.py','b.py','c.py'],{budget:{groupFiles:1,groupBytes:16}})
 assert.deepEqual(c.files.map(f=>f.status),['complete','deferred','complete'])
 assert.equal(c.budget.events[0].used,24)
 assert.deepEqual(symbols.filter(s=>s.kind==='function').map(s=>s.name),['a','c'])
})

test('a missing file or unsupported parser does not disable grouping of independent scripts',t=>{
 const {root,put}=fixture(t)
 put('other.rb','class Demo; end')
 const sources=['other.rb','missing.ts']
 for(let i=0;i<16;i++){
  const path='module'+i+'.ts'
  put(path,'export function run(){return 1}')
  sources.push(path)
 }
 const {coverage}=syntaxAnalysis(root,sources,{budget:{groupFiles:4}})
 assert.equal(coverage.counts.failed,1)
 assert.equal(coverage.counts.unsupported,1)
 assert.equal(coverage.batches.compilerGroups,4)
 assert.equal(coverage.batches.peakCompilerFiles,4)
})

test('CommonJS modules can be released, but a comment does not detach a global script',t=>{
 const {root,put}=fixture(t)
 const paths=['shared.js','user.js','first.js','second.js']
 put(paths[0],'// export\nfunction foo(){}')
 put(paths[1],'foo()')
 put(paths[2],'module.exports = function f(){}')
 put(paths[3],'exports.main = function f(){}')
 const {coverage}=syntaxAnalysis(root,paths,{budget:{groupFiles:1}})
 assert.equal(coverage.batches.peakCompilerFiles,2)
 assert.equal(coverage.batches.compilerGroups,3)
})

test('late imports across queue boundaries retain targets independent of caller order',t=>{
 const {root,put}=fixture(t)
 const paths=['a.ts','filler.ts','reexport.ts','z.ts']
 put(paths[0],"import {value as cost} from './reexport';export function total(){return cost()}")
 put(paths[1],"export function value(){return 100}")
 put(paths[2],"export {value} from './z'")
 put(paths[3],"export function value(){return 1}")
 const identities=[]
 for(const priority of [paths,paths.slice().reverse()]){
  const graph=syntaxAnalysis(root,paths,{priority,budget:{groupFiles:1}})
  assert.equal(graph.coverage.batches.groups,4)
  assert.equal(graph.coverage.batches.compilerGroups,2)
  assert.equal(graph.calls.length,1)
  assert.equal(graph.calls[0].path,'a.ts')
  assert.equal(graph.symbols.find(s=>s.id===graph.calls[0].to).path,'z.ts')
  identities.push(graph.calls[0])
 }
 assert.deepEqual(identities[0],identities[1])
})

test('mutual calls survive cyclic imports while export-only cycles and missing targets stay unresolved',t=>{
 const {root,put}=fixture(t)
 const files={
  'a.ts':"import {b} from './b';export function a(n:number):number{return n?b(n-1):0}",
  'b.ts':"import {a} from './a';export function b(n:number):number{return n?a(n-1):0}",
  'c.ts':"export {ghost} from './d'",
  'd.ts':"export {ghost} from './c'",
  'client.ts':"import {ghost} from './c';import {lost} from './absent';export function test(){ghost();lost()}",
  'decoy.ts':"export function ghost(){};export function lost(){}"
 }
 for(const [path,text]of Object.entries(files))put(path,text)
 const paths=Object.keys(files)
 const graphs=[paths,paths.slice().reverse()].map(priority=>{
  const result=syntaxAnalysis(root,paths,{priority,budget:{groupFiles:1}})
  const graph=symbolGraph(result)
  const edges=graph.edges.filter(e=>e.kind==='call')
  assert.deepEqual(edges.map(e=>graph.nodes.get(e.from).name+graph.nodes.get(e.to).name).sort(),['ab','ba'])
  assert.deepEqual(result.unresolved.map(e=>e.path),['client.ts','client.ts'])
  return graph.edges
 })
 assert.deepEqual(graphs[0],graphs[1])
})

test('one-group and split graphs preserve same-line ranges and distinct callers across groups',t=>{
 const {root,put}=fixture(t)
 const src="import {target} from './z';export function go(){target(1);target(2)}"
 const paths=['a.ts','b.ts','other.ts','z.ts']
 put('a.ts',src)
 put('b.ts',src)
 put('other.ts','export function target(){}')
 put('z.ts','export function target(n:number){}')
 const [one,many]=[128,1].map(groupFiles=>symbolGraph(syntaxAnalysis(root,paths,{budget:{groupFiles}})))
 assert.deepEqual(one.edges,many.edges)
 const calls=one.edges.filter(e=>e.kind==='call')
 assert.equal(calls.length,2)
 assert.deepEqual(calls.map(e=>e.evidence[0].path).sort(),['a.ts','b.ts'])
 for(const edge of calls){
  assert.equal(one.nodes.get(edge.to).path,'z.ts')
  assert.deepEqual(edge.evidence.map(e=>src.slice(e.column-1,e.endColumn-1)),['target(1)','target(2)'])
 }
})

test('three group sizes and two language worker counts give one graph including unresolved sites',t=>{
 const {root,put}=fixture(t)
 const files={
  'a.py':'from b import cost as price\ndef run(): return price()\n',
  'b.py':'def cost(): return 42\n','c.py':'missing()\n',
  'd.kt':'package mod\nfun price()=42\n','e.kt':'package mod\nfun buy()=price()\n',
  'f.ts':"import {x} from './z';export function main(){x();unknown()}",
  'g.ts':'export function x(){}','z.ts':'export function x(){}'
 }
 for(const [path,body]of Object.entries(files))put(path,body)
 let reference
 for(const groupFiles of [1,2,4])for(const workers of [1,2]){
  const s=syntaxAnalysis(root,Object.keys(files),{budget:{groupFiles},workers})
  const graph=symbolGraph(s)
  assert.equal(s.coverage.batches.peakLanguageWorkers,workers)
  assert.equal(s.calls.length,3)
  assert.equal(s.unresolved.length,2)
  const value={edges:graph.edges,uncertainty:s.unresolved,limits:s.limits,nodes:[...graph.nodes.keys()].sort()}
  reference??=value
  assert.deepEqual(value,reference)
  t.diagnostic(JSON.stringify({groupFiles,workers,calls:s.calls.length,unresolved:s.unresolved.length}))
 }
})

test('language matrix distinguishes discovery, parsing, declarations, calls and framework scope',t=>{
 const {root,put}=fixture(t)
 put('a.js','function foo(){}; foo()')
 put('no.rb','def f;end')
 put('invalid.ts','function bad({')
 const info=syntaxAnalysis(root,['no.rb','a.js','src/price.ts','invalid.ts']).coverage.languages
 assert.deepEqual(info.map(({name,selected,parsed,declarations,calls})=>[name,selected,parsed,declarations,calls]),[
  ['JavaScript',1,1,1,1],['rb',1,0,null,null],['TypeScript',2,1,1,0]
 ])
 assert.equal(info[0].framework,'static web patterns')
 assert.equal(info[1].framework,'not evaluated')
})
