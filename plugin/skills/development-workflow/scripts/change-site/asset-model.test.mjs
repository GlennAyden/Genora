import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {resourceUsage} from './resource-index.mjs'
import {integrityDetails,thumbnail,assetIndex,assetResults,defaults,assetDefaults,assetReset} from './asset-model.mjs'
import {prepareMedia} from './asset-media.mjs'

test('thumbnail retains the URL for image rendering and falls back after failure',()=>{
 const preview='assets/'+'a'.repeat(24)+'.png'
 assert.equal(thumbnail({preview},false),preview)
 assert.equal(thumbnail({preview},true),undefined)
 assert.equal(thumbnail({preview:true},false),undefined)
})
const hashes='f'.repeat(64)
function legacy(ambiguous=false){
 const components=[{name:'Header',image:'head.png'}]
 if(ambiguous)components.push({name:'Header',image:'else.png'})
 const m={components,screens:[{id:'home',name:'Beranda',components:['Header']}]}
 const links=[{field:'component',from:'project',to:'A'}]
 const assets=resourceUsage(m,{assets:[{id:'A',path:'head.png',hash:hashes},{id:'B',path:'other.png',hash:hashes}],nodes:new Map(),links})
 m.content={assets,registry:{links}}
 m.components[0].image='assets/'+hashes.slice(0,24)+'.png'
 return assetIndex(m)
}
test('legacy Beranda + Component includes Header through the original path, never through identical bytes',()=>{
 const index=legacy()
 const find=assetResults(index,{...defaults,screen:'home',usage:'Component',q:'Header Beranda'})
 assert.deepEqual(find.rows.map(x=>x.id),['A'])
 assert.equal(index.rows[1].used.length,0)
 assert.equal(index.rows[0].shared,false)
 assert.equal(index.rows[0].identical,2)
 assert.equal(legacy(true).rows[0].used.length,0)
 assert.equal(legacy(true).rows[0].flags.candidate,true)
})
test('layout, expanded page and sorting never narrow results; stale filters recover independently',()=>{
 const index=legacy()
 const sorted=assetResults(index,{...defaults,layout:'grid',sort:'size',limit:'80',group:'content'})
 assert.equal(sorted.grid,true)
 assert.equal(sorted.rows.length,2)
 assert.equal(sorted.sections.length,1)
 assert.equal(assetResults(index,{...defaults,screen:'gone'}).rows.length,0)
 assert.equal(assetResults(index,{...defaults,screen:'home'}).counts.duplicate,1)
 assert.equal(assetResults(index,{...defaults,status:'integrity'}).rows.length,2)
 assert.equal(assetResults(index,{...defaults,id:'B',q:'Header'}).selected,undefined)
})
test('review distinguishes missing bytes, dangling links, stale evidence, licenses and unknown usage',()=>{
 const index=assetIndex({content:{assets:[
  {id:'A',path:'a.wav',missing:true,owners:['lost'],license:'CC0'},
  {id:'B',path:'b.mp4',owners:['E'],license:'OFL'},
  {id:'C',path:'c.woff2',owners:[]}
 ],staleEvidence:['E'],registry:{entries:[{id:'E'}]}}})
 assert.deepEqual(index.rows.map(a=>a.issues),[['missing','broken'],['stale'],['candidate','license']])
 assert.equal(assetResults(index,{...defaults,tab:'integrity',status:'broken'}).rows.length,1)
})
test('sharing a view image does not cross-assign platform or feature ownership',()=>{
 const screens=['A','B'].map(id=>({id,platformId:'P'+id,views:[{id:'V'+id,actualAssetId:id,device:'Mobile'}]}))
 const assets=screens.map(({id})=>({id,hash:hashes,path:id+'.png',featureIds:['F'+id]}))
 const index=assetIndex({screens,content:{assets}})
 const found=assetResults(index,{...defaults,q:'VA FA',target:'PA'})
 assert.equal(found.rows.length,1)
 assert.equal(found.rows[0].shared,true)
 assert.deepEqual(found.rows[0].used.map(s=>s.id),['A'])
})
test('only opt-in, unchanged media can enter the offline bundle; SVG never becomes a navigable document',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-media-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 mkdirSync(join(root,'assets'))
 const hash=b=>createHash('sha256').update(b).digest('hex')
 const assets=['tone.wav','clip.mp4','font.woff2','mark.svg','other.png','unlisted.mp3','changed.mp4','note.pdf'].map((name,i)=>{
  const path='assets/'+name
  writeFileSync(join(root,path),name)
  return {id:'A'+i,path,hash:hash(i===6?'old':name),kind:['audio','video','font','icon','image','audio','video','other'][i]}
 })
 const m={content:{assets},resources:{entries:assets.map((a,i)=>({path:a.path,preview:i!==5}))}}
 prepareMedia(m,root,(data,ext)=>'assets/'+hash(data).slice(0,24)+'.'+ext,hash)
 const result=assetIndex(m).rows
 assert.deepEqual(result.map(a=>!!a.media),[true,true,true,true,true,false,false,false])
 assert.match(result[3].preview,/^data:image\/svg\+xml;base64,/)
 assets[0].media='https://example.org/a.wav'
 assert.equal(assetIndex(m).rows[0].media,undefined)
})

test('asset overview discloses integrity categories not shown by the four summary filters',()=>{
 assert.deepEqual(integrityDetails({used:93,missing:0,duplicate:0,candidate:0,license:93,integrity:93}),['license'])
 assert.deepEqual(integrityDetails({broken:1,missing:1,shared:2,stale:1,license:0}),['broken','shared','stale'])
 assert.deepEqual(integrityDetails({}),[])
})

test('topic reset keeps mapped usage or integrity review, clearing stale filters independently of the layout',()=>{
 const index=legacy()
 for(const [point,status,group] of [['10','',''],['11','used',''],['12','integrity','review']]){
  const initial=assetDefaults(point)
  const reset={...initial,layout:'grid',feature:'gone',q:'stale',tab:'integrity',sort:'size',...assetReset(initial)}
  assert.deepEqual(reset,{...defaults,layout:'grid',status,group})
  assert.equal(assetResults(index,reset).rows.length,point==='11'?1:2)
 }
 assert.equal(assetResults(index,assetDefaults('11')).grid,false)
 assert.deepEqual(assetDefaults('old'),defaults)
})

test('feature asset scope uses explicit IDs and keeps duplicate files and legacy owners distinct',()=>{
 const assets=[
  {id:'AST-A',path:'a/default.png',hash:hashes,featureIds:['F1'],duplicates:['AST-B']},
  {id:'AST-B',path:'b/default.png',hash:hashes,featureIds:['F2'],duplicates:['AST-A']}
 ]
 const index=assetIndex({features:[{id:'F1',name:'Home'}],content:{assets}})
 assert.deepEqual(assetResults(index,{...defaults,feature:'F1'}).rows.map(a=>a.id),['AST-A'])
 assert.equal(assetResults(index,{...defaults,feature:'gone'}).rows.length,0)
 assert.deepEqual(index.rows[0].features,['Home'])
 assert.notEqual(index.rows[0].identity,index.rows[1].identity)
 const exact=assetResults(index,{...assetDefaults('12'),q:' ast-b ',sort:'name'})
 assert.equal(exact.exact.id,'AST-B')
 assert.deepEqual(exact.sections.flatMap(g=>g.items.map(a=>a.id)),['AST-B','AST-A'])
 assert.equal(assetResults(index,{...defaults,feature:'F1',q:'AST-B'}).exact,undefined)
})

test('usage distinguishes direct owners, stable components and uncertain legacy names',()=>{
 const screens=[{id:'S1',name:'Home'},{id:'S2',name:'Loans',componentIds:['C']}]
 const components=[{id:'C',name:'Card'}]
 const assets=[{id:'A',path:'default.png',owners:['S1','S2','C']}]
 const index=assetIndex({screens,components,content:{assets,registry:{links:[{from:'S1',to:'A'}]}}})
 const row=assetResults(index,{...assetDefaults('11'),component:'C',screen:'S2'}).rows[0]
 assert.equal(row.title,'Home')
 assert.deepEqual(row.screenUsage.map(r=>r.source),['Direct','Via Card'])
 assert.deepEqual(legacy().rows[0].screenUsage.map(r=>r.source),['Via Header'])
 assert.equal(assetResults(legacy(true),{...defaults,component:'name:Header'}).rows.length,0)
 assert.equal(assets[0].screenUsage,undefined)
})

test('integrity shows one row per file, orders repairs first and keeps overlapping counts',()=>{
 const index=assetIndex({content:{assets:[
  {id:'A',path:'a.png',hash:hashes},
  {id:'B',path:'b.png',hash:hashes},
  {id:'C',path:'missing.png',missing:true},
  {id:'D',path:'icon.svg',owners:['S']}
 ]}})
 const result=assetResults(index,assetDefaults('12'))
 assert.deepEqual(result.sections.map(g=>g.items.map(a=>a.id)),[['C'],['A','B'],['D']])
 assert.equal(result.sections[1].key,'hash:'+hashes)
 assert.equal(result.counts.integrity,4)
 assert.equal(result.counts.duplicate,2)
 assert.equal(result.counts.candidate,3)
 assert.equal(result.counts.license,4)
 assert.equal(assetResults(assetIndex({}),assetDefaults('12')).sections.length,0)
})
