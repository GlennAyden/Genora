import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogVariants,catalogDefaults,catalogIndex,catalogResults,tokenSample} from './catalog-model.mjs'
const model={
 tokens:{brand:'#2ea3bb',gap:{type:'spacing',value:8,unit:'px'},Judul:'Segoe UI 32 / 700'},
 components:[{id:'CMP-1',name:'Button',category:'Control',source:['src/Button.ts','src/base.ts'],tokenNames:['brand','unknown']},
  {id:'CMP-2',name:'Button',tokenNames:['brand']},{name:'Header',category:'Layout'},{name:'Drawer'}],
 screens:[{id:'a',name:'A',componentIds:['CMP-1','bad']},{id:'b',name:'B',components:['Button','Header','Absent']},
  {id:'c',name:'C',components:['Header']}]
}
const index=catalogIndex(model,x=>x.startsWith('#'))
const result=patch=>catalogResults(index,{...catalogDefaults,...patch})
test('catalog derives links from stable IDs and excludes ambiguous names from usage',()=>{
 const x=result({key:'brand'})
 assert.equal(x.linked.length,2)
 assert.deepEqual(x.linkedScreens.map(s=>s.id),['a'])
 assert.equal(index.components[1].usage,'ambiguous')
 assert.equal(result({use:'unmapped'}).rows[0].c.name,'Drawer')
 assert.equal(index.components[2].mapping.get(model.screens[1]),'Legacy name')
 assert.deepEqual(index.missing,['unknown'])
 assert.deepEqual(index.unresolved.map(x=>x.ref),['bad','Absent'])
})
test('catalog identifies impossible legacy filters and respects unrelated filters',()=>{
 assert.equal(result({use:'unmapped',screen:'a'}).conflict,true)
 assert.equal(result({screen:'a',category:'Control',use:'used'}).rows.length,1)
 assert.equal(result({screen:'removed'}).rows.length,0)
 assert.equal(result({screen:'a',token:'Spacing'}).visible.length,1)
})
test('catalog prefers matches and supports old filters, IDs, names and code search',()=>{
 assert.equal(result({q:'Segoe UI'}).tokenMode,true)
 assert.equal(result({q:'src/base'}).rows.length,1)
 assert.equal(result({token:'Colors'}).tokenMode,true)
 assert.equal(result({name:'Header'}).selected.c.name,'Header')
 assert.equal(result({id:'CMP-2'}).selected.c.id,'CMP-2')
 assert.equal(result({name:'Button'}).selected,undefined)
 assert.equal(result({tab:'tokens',key:'brand'}).selected.value,'#2ea3bb')
})
test('one row per component, stable ordering and safe token samples',()=>{
 assert.equal(result({sort:'usage'}).rows[0].c.name,'Header')
 assert.equal(result({group:'source'}).sections.flatMap(([,items])=>items).length,4)
 assert.equal(result({}).rows[0].c.id,'CMP-1')
 assert.equal(tokenSample(index.tokens[1]).width,'min(100%, 8px)')
 assert.equal(tokenSample(index.tokens[2]).fontFamily,'Segoe UI')
 assert.equal(tokenSample({group:'Radius',value:'12'}),undefined)
 assert.equal(tokenSample({group:'Spacing',value:'url(http://invalid.test)'}),undefined)
 assert.equal(catalogIndex({tokens:{a:4}},()=>false).components.length,0)
 assert.equal(catalogResults(catalogIndex({tokens:{a:4}},()=>false),catalogDefaults).tokenMode,true)
})

test('legacy Catalog links keep unique device and state without inventing or shadowing a variant ID',()=>{
 const a={device:'Tablet',state:'Loading'}
 const b={device:'Mobile',state:'Loading'}
 const key=JSON.stringify(['Tablet','Loading'])
 const result=catalogVariants([a,b,{id:'v-1',...b},{device:'Desktop'}])
 assert.deepEqual(result.map(o=>o.value),[key,'','v-1',''])
 assert.equal(result[0].view,a)
 assert.equal(a.id,undefined)
 assert.deepEqual(catalogVariants([a,{id:key,...b}]).map(o=>o.value),['',key])
})
