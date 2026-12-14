import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readdirSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {managedRoot,locate,installation} from './runtime-check.mjs'
import {installGeneration,publishSources} from './studio-runtime.mjs'
function temp(t){
 const root=mkdtempSync(join(tmpdir(),'genora-recovery-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 return root
}
test('platform paths separate targets and refuse a marker without modules',t=>{
 const spec=installation(import.meta.dirname,temp(t))
 const target=managedRoot(spec)
 assert.notEqual(target,managedRoot({...spec,target:'other-abi'}))
 const path=join(target,'release-1000000000000-01')
 mkdirSync(path,{recursive:true})
 writeFileSync(join(path,'.ready'),'{}')
 assert.equal(locate(spec).state,'invalid')
 assert.throws(()=>installGeneration(spec,()=>{}),/not activated/)
 assert.deepEqual(readdirSync(target),['release-1000000000000-01'])
})
test('a damaged source copy recovers into a new path, retained and reused',t=>{
 const root=temp(t),folder=join(root,'source')
 mkdirSync(folder)
 writeFileSync(join(folder,'a.mjs'),'export default true')
 const a=publishSources(root,folder,folder)
 writeFileSync(join(a,'a.mjs'),'broken')
 const b=publishSources(root,folder,folder)
 assert.notEqual(a,b)
 assert.equal(readFileSync(join(a,'a.mjs'),'utf8'),'broken')
 assert.equal(publishSources(root,folder,folder),b)
})
