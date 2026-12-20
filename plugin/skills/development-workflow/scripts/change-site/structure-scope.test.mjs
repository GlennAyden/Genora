import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,mkdtempSync,readFileSync,symlinkSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {scanScope} from './scan-scope.mjs'

test('one inventory scopes nested products and never visits an external junction',t=>{
 const dir=mkdtempSync(join(tmpdir(),'scope-genora-')),root=join(dir,'site')
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
 const files=new Map()
 function put(path,body){
  const f=join(root,path)
  mkdirSync(dirname(f),{recursive:true})
  writeFileSync(f,body)
  files.set(f,body)
 }
 put('apps/map/package.json','{}')
 put('apps/map/page.ts','export function here(){}')
 put('apps/map/nested/package.json','{}')
 put('apps/map/nested/page.ts','export function NOT_SCAN_NESTED(){}')
 put('apps/other/page.ts','export function NOT_SCAN_OTHER(){}')
 put('apps/map/secrets.ts','export function NOT_SCAN_SECRET(){}')
 put('apps/map/private.py','def NOT_SCAN_PRIVATE(): pass')
 put('apps/map/.tmp/x.py','def NOT_SCAN_HIDDEN(): pass')
 put('apps/map/large.ts',' '.repeat(1024*1024+1)+'NOT_SCAN_LARGE')
 put('apps/map/m.py','def checkout(): pass\n')
 put('apps/map/F.kt','fun calc()=1\n')
 put('../external/page.ts','export function NOT_SCAN_LINK(){}')
 symlinkSync(join(dir,'external'),join(root,'apps/map/linked'),'junction')
 const inventories=[]
 const s=scanProject(root,{products:['apps/map'],onInventory:paths=>inventories.push(paths)})
 assert.equal(inventories.length,1)
 assert.equal(inventories[0].length,new Set(inventories[0]).size)
 assert.deepEqual(s.products.inventory.byExtension,{'.kt':1,'.py':1,'.ts':2})
 assert.equal(s.routeBudget.omitted.links,1)
 assert.ok(s.products.boundaries.find(x=>x.root==='apps/map/nested'&&!x.included))
 assert.equal(s.products.inventory.structuralFiles,4)
 assert.ok(s.routeBudget.oversized>0)
 assert.doesNotMatch(JSON.stringify(s),/NOT_SCAN/)
 assert.ok(s.syntax.symbols.some(x=>x.name==='here'))
 for(const [f,data]of files)assert.equal(readFileSync(f,'utf8'),data)
 assert.equal(scanScope(['file.py','file.py'],{}).structure.length,1)
})

test('manifests under product and service roots exclude nested apps when selecting the parent',()=>{
 for(const parent of ['apps/map','services/api','extensions']){
  for(const file of ['package.json','pyproject.toml','pom.xml','pubspec.yaml','go.mod','Cargo.toml']){
   const parentFile=parent+'/page.ts',nested=parent+'/nested/',childFile=nested+'page.ts'
   const files=[parentFile,nested+file,childFile]
   const scope=scanScope(files,{},[parent])
   assert.equal(scope.owner(childFile),nested.slice(0,-1))
   assert.deepEqual(scope.structure,[parentFile])
   assert.equal(scope.include(childFile),false)
   assert.deepEqual(scanScope(files,{},[nested]).structure,[childFile])
  }
 }
})

test('selected product retains shared modules but no sources from other apps or vendor output',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-boundaries-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const sources=['apps/a/page.ts','apps/b/page.ts','packages/shared/utils.ts','apps/a/vendor/lib.ts','apps/a/dist/built.ts','apps/a/.ignored/hidden.ts']
 for(const [i,path] of sources.entries()){
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),'export function marker'+i+'(){return '+i+'}')
 }
 for(const [index,product]of ['apps/a','apps/b'].entries()){
  const inventory=[]
  const scan=scanProject(root,{products:[product],onInventory:paths=>inventory.push(...paths)})
  assert.deepEqual(inventory.sort(),[sources[index],sources[2]])
  const scope=scanScope(sources.slice(0,3),{},[product])
  assert.deepEqual(scope.files,[sources[index],sources[2]])
  assert.deepEqual(scope.files.map(scope.owner),[product,'packages/shared'])
  assert.equal(scan.products.selected,2)
  assert.equal(scan.products.excluded,1)
  assert.ok(scan.products.boundaries.some(b=>b.kind==='shared'&&b.included&&b.root==='packages/shared'))
  assert.deepEqual(scan.syntax.symbols.filter(x=>x.name.startsWith('marker')).map(x=>[x.name,x.product]).sort(),
   [['marker'+index,product],['marker2','packages/shared']])
 }
})

test('workspace-local configuration and same-named packages cannot admit an excluded sibling',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-packages-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(const name of ['a','b','excluded']){
  const dir=join(root,'apps',name)
  mkdirSync(join(dir,'lib'),{recursive:true})
  writeFileSync(join(dir,'package.json'),'{"name":"billing"}')
  writeFileSync(join(dir,'tsconfig.json'),JSON.stringify({compilerOptions:{paths:{'@billing/*':['lib/*']}}}))
  writeFileSync(join(dir,'lib','price.ts'),'export function price(){return 2}')
  writeFileSync(join(dir,'main.ts'),"import {price} from '@billing/price'; import {price as remote} from '../excluded/lib/price'; export function run(){price();remote()}")
  writeFileSync(join(dir,'Invoice.java'),'package market; class Invoice { static int price(){return 1;} int run(){return price();} }')
 }
 const scan=scanProject(root,{products:['apps/a','apps/b']})
 const {calls,symbols,unresolved}=scan.syntax
 const lookup=new Map(symbols.map(s=>[s.id,s]))
 assert.equal(calls.length,4)
 assert.equal(unresolved.length,2)
 assert.equal(symbols.some(s=>s.path.includes('excluded')),false)
 for(const e of calls){
  const a=lookup.get(e.from),b=lookup.get(e.to)
  assert.equal(a.product,b.product)
  assert.equal(a.name,'run')
  assert.equal(b.name,'price')
 }
})
