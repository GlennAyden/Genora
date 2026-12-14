import test from 'node:test'
import assert from 'node:assert/strict'
import {assetRows,componentRows,groupResources,matches,screenLink,tokenRows} from './experience-resources.mjs'

test('catalog disambiguates component IDs, supports legacy names, and finds mapped code',()=>{
 const screens=[{id:'SCR-1',componentIds:['CMP-1'],components:['Button']},{id:'legacy',components:['Button']}]
 const m={components:[{id:'CMP-1',name:'Button'},{id:'CMP-2',name:'Button'}],screens,
  content:{registry:{entries:[{id:'CMP-1',codeFiles:['src/Loan.tsx']}]}}}
 const [a,b]=componentRows(m)
 assert.deepEqual(a.used,screens)
 assert.deepEqual(b.used,[screens[1]])
 assert.ok(matches('LOAN',a.search))
 assert.equal(screenLink('legacy'),'studio.html?view=ScreenMap&screen=legacy')
 assert.deepEqual(componentRows({screens,components:[{name:'Button'}]})[0].used,screens)
})
test('token groups are derived only from available values and keep authored theme, unit and unknowns',()=>{
 const rows=tokenRows({main:'#226655',gap:{value:4,type:'spacing',unit:'px',theme:'dark'},odd:{name:'other'}},v=>v.startsWith('#'))
 assert.deepEqual(rows.map(t=>t.group),['Colors','Spacing','Other'])
 assert.equal(rows[1].theme,'dark')
 assert.equal(rows[1].unit,'px')
 assert.equal(rows[2].value,'{"name":"other"}')
})
test('asset library uses only bundled image previews and keeps platform ownership distinct from content identity',()=>{
 const hash='f'.repeat(64),actual='assets/'+hash.slice(0,24)+'.png'
 const m={screens:[{id:'SCR-W',views:[{actual}]},{id:'SCR-A'}],
  content:{assets:[
   {id:'A',path:'ui/item.png',hash,owners:['SCR-W']},
   {id:'B',path:'assets/designs/SCR-A/ui.png',hash,owners:['SCR-A']},
   {id:'C',path:'assets/evidence/inaccessible.png',missing:true},
   {id:'D',path:'assets/evidence/another.png',missing:true},
   {id:'E',path:'resources/uncopied.png',hash:'a'.repeat(64)}
  ],registry:{links:[{field:'actual',to:'A'}]}}}
 const rows=assetRows(m)
 assert.deepEqual(rows.map(x=>x.preview),[actual,actual,undefined,undefined,undefined])
 assert.deepEqual(rows.map(x=>x.usage[0]),['Capture','Design','Evidence','Evidence','Other'])
 assert.deepEqual(rows.slice(0,2).map(x=>x.used[0].id),['SCR-W','SCR-A'])
 assert.deepEqual(groupResources(rows,'content').map(x=>x.items.map(a=>a.id)),[['A','B'],['C','D','E']])
 assert.deepEqual(groupResources(rows,'usage').map(x=>x.items.length),[1,1,2,1])
 assert.equal(groupResources(rows,'')[0].items.length,rows.length)
 m.screens[0].views[0].actual='https://example.org/'+actual
 assert.equal(assetRows(m)[0].preview,undefined)
})

test('component previews only use exported rasters and resolve authored tokens without inventing states',()=>{
 const image='assets/'+'1'.repeat(24)+'.png'
 const m={components:[{name:'Button',image,states:['Idle',{name:'Pending'}],variants:['Large'],tokenNames:['accent','unknown']},
  {name:'Text',image:'https://example.org/'+image},{name:'Legacy'},{name:'Other',image:'assets/../preview.svg'}]}
 const token={name:'accent',value:'#ff8844',color:true}
 const [button,...other]=componentRows(m,new Map([['accent',token]]))
 assert.equal(button.preview,image)
 assert.deepEqual(button.states,['Idle','Pending'])
 assert.deepEqual(button.variants,['Large'])
 assert.deepEqual(button.tokenDetails,[token,{name:'unknown'}])
 assert.ok(matches('ff8844',button.search))
 assert.ok(other.every(x=>!x.preview&&!x.states.length&&!x.tokenDetails.length))
})
test('asset context is resolved by view identity, never inferred from equal pixels or screen siblings',()=>{
 const hash='1'.repeat(64)
 const views=['light','dark'].map(theme=>({id:'VIEW-'+theme,theme,device:'Mobile',state:'Default',orientation:'portrait'}))
 const m={targets:[{id:'WEB',name:'Portal Web'}],screens:[{id:'S',platformId:'WEB',views,
  codePrototype:{views:[{assetId:'P',viewId:'VIEW-dark'}]}}],
  content:{assets:['A','B','C','P'].map(id=>({id,path:id+'.png',hash})),registry:{links:[{from:'VIEW-dark',to:'B',field:'actual'}]}}}
 m.content.assets[0].owners=['S','VIEW-light']
 m.content.assets[2].owners=['S']
 const [a,b,c,p]=assetRows(m)
 assert.deepEqual(a.contexts.map(x=>x.label),['Portal Web · Mobile · Default · portrait · light'])
 assert.deepEqual(b.contexts.map(x=>x.theme),['dark'])
 assert.equal(new URLSearchParams(b.contexts[0].href).get('variant'),'VIEW-dark')
 assert.equal(b.used[0].id,'S')
 assert.deepEqual(c.contexts.map(x=>x.label),['Portal Web'])
 assert.deepEqual(p.contexts,b.contexts)
})
