import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {scanProject} from './scan-project.mjs'
import {createResolver} from './scan-dependencies.mjs'
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'genora-workspaces-')),files=new Set()
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const put=(name,v)=>{
  mkdirSync(dirname(join(root,name)),{recursive:true})
  files.add(name)
  writeFileSync(join(root,name),typeof v==='string'?v:JSON.stringify(v))
 }
 for(const [scope,n] of [['one',1],['two',2]]){
  put(scope+'/package.json',{workspaces:['packages/*','apps/*']})
  put(scope+'/packages/lib/package.json',{name:'@local/lib',version:n+'.0.0',main:'./index.ts'})
  put(scope+'/packages/lib/index.ts','export function sum(){return '+n+'}')
  put(scope+'/apps/site/package.json',{dependencies:{short:'npm:@local/lib@'+n+'.0.0',ghost:'workspace:*'}})
  put(scope+'/apps/site/main.ts',"import {sum} from 'short';export function read(){return sum()}")
 }
 return {root,put,files,lookup:()=>createResolver(root,[...files]).resolve}
}
test('workspace alias resolves to its own version, never a different tree',t=>{
 const {root,lookup}=fixture(t)
 const resolve=lookup()
 for(const [dir,n] of [['one',1],['two',2]]){
  const from=dir+'/apps/site/main.ts',match=resolve(from,'short')
  assert.equal(match.path,dir+'/packages/lib/index.ts')
  assert.equal(match.localPackage.version,n+'.0.0')
  assert.equal(resolve(from,'ghost').status,'missing')
 }
 const scan=scanProject(root,{products:['all']})
 const names=new Map(scan.syntax.symbols.map(s=>[s.id,s.path]))
 const pairs=scan.syntax.calls.map(c=>[names.get(c.from),names.get(c.to)])
 assert.equal(pairs.length,2)
 assert.ok(pairs.every(([x,y])=>x.split('/')[0]===y.split('/')[0]))
 assert.equal(scan.dependencies.diagnostics.filter(d=>d.localPackage).length,2)
})

test('an excluded workspace manifest cannot fall through to a parent alias',t=>{
 const {root,put,files}=fixture(t)
 put('package.json',{dependencies:{short:'file:two/packages/lib'}})
 const resolve=createResolver(root,[...files],{include:p=>p!=='one/apps/site/package.json'}).resolve
 assert.equal(resolve('one/apps/site/main.ts','short').path,undefined)
})

test('optional, mismatched, missing and dynamic dependencies keep distinct evidence',t=>{
 const {put,root,lookup}=fixture(t)
 const p='one/apps/site/main.ts'
 put('one/apps/site/package.json',{dependencies:{bad:'npm:@local/lib@2.0.0',missing:'workspace:*',ok:'npm:@local/lib@1.0.0'},
  optionalDependencies:{maybe:'npm:@local/lib@1.0.0'}})
 put(p,"import {sum} from 'maybe';export function open(name:string){return import(name)}")
 const resolve=lookup()
 assert.deepEqual(['ok','bad','missing','maybe'].map(dep=>resolve(p,dep).certainty),
  ['resolved','versionMismatch','unknown','candidate'])
 assert.ok(!resolve(p,'bad').path)
 const scan=scanProject(root,{products:['all']})
 assert.equal(scan.structure.groupProfile.links.some(l=>l.kinds.includes('import')&&
  [l.a,l.b].some(id=>scan.syntax.symbols.find(s=>s.id===id)?.path===p)),false)
 assert.equal(scan.syntax.imports.find(e=>e.path===p).confidence,'candidate')
 assert.equal(scan.dependencies.dynamicImports.count,1)
 assert.equal(scan.dependencies.dynamicImports.sites[0].path,p)
 assert.deepEqual(scan.discoveryScope.dependencies,scan.dependencies.classification)
})

test('the diagnostic display cap never upgrades later optional dependencies',t=>{
 const {root,put,files}=fixture(t)
 const from='one/apps/site/main.ts'
 put('one/apps/site/package.json',{optionalDependencies:{maybe:'npm:@local/lib@1.0.0'}})
 const resolver=createResolver(root,[...files])
 for(let i=0;i<510;i++)resolver.resolve(from,'./missing'+i)
 const target=resolver.resolve(from,'maybe')
 assert.equal(resolver.report().truncated,true)
 assert.equal(resolver.report().diagnostics.length,500)
 assert.equal(resolver.resolve(from,'maybe').certainty,'candidate')
 assert.ok(target.localPackage.optional)
 put('one/apps/site/package.json',{optionalDependencies:{maybe:'npm:@local/lib@1.0.0'},dependencies:{ok:'npm:@local/lib@1.0.0'}})
 put(from,"import {sum as a} from 'ok';\nimport {sum as b} from 'maybe';\nexport function load(){return a()+b()}")
 const {syntax}=scanProject(root,{products:['all']})
 for(const items of [syntax.calls,syntax.imports]){
  const rows=items.filter(x=>x.path===from).sort((a,b)=>a.line-b.line||a.column-b.column)
  assert.deepEqual(rows.map(x=>x.confidence==='candidate'),[false,true])
 }
})
