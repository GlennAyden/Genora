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
 assert.equal(scope.coverage.inspected,4)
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
 assert.equal(syntax.coverage.inspected,300)
 assert.ok(syntax.coverage.skipped>0)
 assert.ok(syntax.symbols.some(s=>s.path===source&&s.name==='GET'))
 assert.ok(syntax.symbols.some(s=>s.path===helper&&s.name==='reply'))
})
