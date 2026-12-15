import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {scanScope} from './scan-scope.mjs'
import {architectureProfile} from './scan-architecture.mjs'

function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-tool-tests-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,text] of Object.entries(files)){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,text)
 }
 return root
}
const declaration="test('sample',()=>{throw Error('Never execute')})"
const manifest=command=>JSON.stringify({scripts:{test:command},devDependencies:{vite:'^1'},dependencies:{'@supabase/supabase-js':'^2'}})
const inputs="export default {build:{rollupOptions:{input:['index.html','panel/index.html']}}}"
const files={
 'package.json':manifest('node --test tools/first.test.mjs "./tools/second.test.mjs"'),
 'vite.config.js':inputs,'index.html':'','panel/index.html':'','templates/part.html':'',
 'tools/first.test.mjs':declaration,'tools/second.test.mjs':declaration,
 'tools/extra.test.mjs':declaration,'tools/admin/other.test.mjs':declaration,
 'tools/local.js':'','scripts/ignored.test.mjs':declaration,'examples/ignored.test.mjs':declaration
}

test('literal root Node tests include sibling test files without turning tool products into applications',t=>{
 const root=fixture(t,files),scan=scanProject(root)
 assert.deepEqual(scan.tests.map(row=>row.path),['tools/extra.test.mjs','tools/first.test.mjs','tools/second.test.mjs'])
 assert.deepEqual(scan.products.toolTests,{listed:2,candidates:3})
 assert.equal(scan.testBudget.filesSeen,3)
 assert.equal(scan.testBudget.filesRead,3)
 assert.ok(scan.tests.every(t=>!t.caseIds.length&&t.signals.declarations===1))
 assert.ok(scan.products.boundaries.some(b=>b.root==='tools/admin'&&!b.included))
 assert.ok(scan.products.boundaries.some(b=>b.root==='tools'&&!b.included))
 assert.ok(!scan.architecture.roles.includes('tool'))
 assert.doesNotMatch(JSON.stringify(scan),/node --test|Never execute/)
 const mapped=scanProject(root,{model:{screens:[{id:'S',source:'index.html',route:'/',name:'Home'}]}})
 assert.deepEqual(mapped.tests.map(t=>t.path),scan.tests.map(t=>t.path))
})

test('an explicit product, another recorded application or an independent tooling package retains its own test scope',t=>{
 const project={...files,'apps/site/index.html':'','apps/site/auth.test.ts':declaration}
 const root=fixture(t,project),paths=Object.keys(project)
 const explicit=scanScope(paths,{},['apps/site'],root)
 assert.deepEqual(explicit.files.sort(),['apps/site/auth.test.ts','apps/site/index.html'])
 assert.equal(scanScope(paths,{},['.'],root).include('tools/extra.test.mjs'),false)
 const other=scanScope(paths,{screens:[{source:'apps/site/index.html'}]},[],root)
 assert.equal(other.include('tools/first.test.mjs'),false)
 const all=scanScope(paths,{},['all'],root)
 assert.ok(all.include('tools/admin/other.test.mjs'))
 assert.equal(all.owner('tools/extra.test.mjs'),'tools')
 const independent={...files,'tools/package.json':'{}'}
 const isolated=scanScope(Object.keys(independent),{},[],fixture(t,independent))
 assert.equal(isolated.report.toolTests,undefined)
 assert.equal(isolated.owner('tools/first.test.mjs'),'tools')
})

test('missing, computed, chained, excluded and over-budget declarations cannot widen the default inventory',t=>{
 const root=fixture(t,files),paths=Object.keys(files)
 for(const command of [
  'node --test tools/not-here.test.mjs','node --test tools/*.test.mjs',
  'node --test tools/first.test.mjs && node local.js','node --test ../tools/first.test.mjs',
  'node --test tools/admin/other.test.mjs','node --test examples/ignored.test.mjs',
  'node --test $TEST','node --test tools/first.test.mjs'+' '.repeat(140000)
 ]){
  writeFileSync(join(root,'package.json'),manifest(command))
  assert.ok(!scanScope(paths,{},[],root).include('tools/first.test.mjs'))
 }
 writeFileSync(join(root,'package.json'),files['package.json'])
 assert.ok(!scanScope(paths.filter(p=>p!=='package.json'),{},[],root).include('tools/first.test.mjs'))
 assert.ok(!scanScope(paths,{}).include('tools/first.test.mjs'))
})

test('Vite profile uses existing build inputs and retains only independent static roots',()=>{
 const sources={...files,'public/guide.html':'','apps/other/package.json':'{}','apps/other/example.html':''}
 const limits=new Set()
 const profile=architectureProfile(Object.keys(sources),path=>sources[path],limits)
 assert.deepEqual(profile.technologies,['Supabase','Vite'])
 assert.deepEqual(profile.viteInputs,['index.html','panel/index.html'])
 assert.deepEqual(profile.roots.web,['.'])
 assert.deepEqual(profile.roots.static,['apps/other','public'])
 assert.ok(!profile.capabilities.includes('database'))
 assert.ok(!profile.codeLayout?.roots.web)
 const dynamic=architectureProfile(['vite.config.ts','views/live.html'],path=>path==='vite.config.ts'?
  'export default {build:{rollupOptions:{input: entries()}}}':'',limits)
 assert.equal(dynamic.viteInputs,undefined)
 assert.deepEqual(dynamic.roots.static,['views'])
 assert.ok([...limits].some(v=>v.includes('not fully static')))
})
