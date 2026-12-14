import test from 'node:test'
import assert from 'node:assert/strict'
import {localPackages,preflight,toggle} from './export-model.mjs'

const a={id:'A',path:'private/path.md',hash:'h1',packageId:'P',assets:[
 {id:'png',hash:'img',path:'photo.png',kind:'png'},{id:'pdf',hash:'pdf',kind:'pdf'}
],links:[{id:'L',host:'example.invalid',query:true}]}
const b={...a,id:'B',hash:'h2',external:true}
const other={id:'C',hash:'h3',issues:[{line:1,category:'Private',blocking:true}]}
const docs=[a,b,other]

test('Package selection excludes external sources and keeps inputs unchanged',()=>{
 const packages=localPackages(docs),selected=new Set()
 assert.deepEqual(packages,[['P',['A']]])
 const batch=toggle(selected,packages[0][1],true)
 assert.equal(selected.size,0)
 assert.deepEqual(preflight(docs,batch,new Set(),new Set()).plan,{
  version:1,profile:'public',documents:[{id:'A',hash:'h1',external:false}],assets:[],links:[]
 })
 assert.equal(preflight(docs,toggle(batch,['A'],false),new Set(),new Set()).plan,null)
})
test('A public plan deduplicates approved references, drops paths, ignores unrelated choices and blocks unresolved findings',()=>{
 const selected=new Set(['A','B']),images=new Set(['png','pdf']),links=new Set(['L','unknown'])
 assert.deepEqual(preflight(docs,selected,images,links).plan,{
  version:1,profile:'public',documents:[{id:'A',hash:'h1',external:false},{id:'B',hash:'h2',external:true}],
  assets:[{id:'png',hash:'img'}],links:['L']
 })
 selected.add('C')
 const result=preflight(docs,selected,images,links)
 assert.equal(result.plan,null)
 assert.equal(result.blocked,1)
})
