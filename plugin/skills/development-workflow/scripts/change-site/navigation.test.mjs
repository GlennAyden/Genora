import test from 'node:test'
import assert from 'node:assert/strict'
import {navState,project,tools,children,searchIndex,canvasModes,modesFor} from './navigation.mjs'
import {directory,selectedTool} from './directory.mjs'
import {readView,routeName} from './ui-labels.mjs'
const domains=['Product','Experience','Engineering','Delivery','Validation','Operations']
const m={review:{domains},screens:[],content:{hasUI:true,features:[{id:'A & B',name:'Example'}]}}
test('a single visible owner for every route and one Canvas entry for three views',()=>{
 const main=[...project,...domains,...tools]
 assert.equal(new Set(main).size,13)
 for(const mode of modesFor(domains)){
  const {active,parent,root}=navState(m,mode)
  assert.ok(main.includes(root),mode)
  const visible=[...main,...parent<0?[]:children(m,parent)]
  assert.equal(visible.filter(x=>x===active).length,1,mode)
  assert.equal(readView(new URL('https://example.org/?view='+routeName(mode)+(mode==='Paspor'?'&feature=A':'')),modesFor(domains)).mode,mode)
 }
 for(const mode of canvasModes)assert.equal(navState(m,mode).active,'Kanvas')
 for(const alias of ['Canvas','Kanvas','Wireflow'])assert.equal(readView(new URL('https://example.org/?view='+alias),modesFor(domains)).mode,'Wireflow')
 assert.deepEqual(children({...m,content:{hasUI:false}},1),['Aset'])
})
test('36 scoped targets match their owner and preserve drill-down IDs',()=>{
 const all=directory.flatMap(g=>g.items)
 assert.equal(new Set(all.map(x=>x.href)).size,36)
 for(const x of all){
  const params=new URLSearchParams(x.href)
  assert.equal(selectedTool(x.view,params),x)
  assert.equal(selectedTool('Overview',params),undefined)
 }
 const items=searchIndex(m)
 assert.equal(items.length,new Set(items.map(x=>x.href)).size)
 assert.ok(items.some(x=>x.href==='?view=FeaturePassport&feature=A%20%26%20B'))
 for(const term of ['canvas','kanvas','token usage','technical','feature passport','user flow','screen map','checklist','simulation','relationships'])assert.ok(items.some(x=>x.keywords.includes(term)),term)
})

test('Review owns its shell route and the search index exposes each scoped topic and review',()=>{
 const entries=searchIndex(m)
 assert.equal(navState(m,'Review').active,'Review')
 assert.ok(modesFor(domains).includes('Review'))
 assert.equal(entries.filter(x=>x.href==='?view=Review').length,1)
 for(const d of domains)assert.ok(entries.some(x=>x.href==='?view=Review&domain='+d))
 for(const t of directory.flatMap(g=>g.items))assert.ok(entries.some(x=>x.href===t.href),t.name)
 assert.ok(entries.every(x=>!x.href.startsWith('review.html')))
})

import {selectedTool as resolveTopic} from './directory.mjs'
test('Explorer subjects stay scoped when returning from a feature passport',()=>{
 for(const point of ['07','08','09']){
  const params=new URLSearchParams({point})
  assert.equal(resolveTopic('Features',params),resolveTopic('Paspor',params))
  assert.equal(resolveTopic('Paspor',params).point,point)
  assert.equal(resolveTopic('Teknis',params),undefined)
 }
})

import {directResult} from './navigation.mjs'
test('headless direct canvas and design bookmarks retain their domain even when the menu is hidden',()=>{
 for(const view of ['Sitemap','User flow','Wireflow','Desain','Katalog','Peta layar','Prototipe'])
  assert.equal(navState({...m,content:{hasUI:false}},view).root,'Experience')
})
test('exact IDs route by type, not by format, without dumping the registry into search',()=>{
 for(const [type,view] of [['cases','Testing#case-'],['runs','Testing#run-'],['tasks','Tasks&task='],['endpoints','Integration&eng_tab=contracts&eng_id='],['requirements','Requirements&rq_id='],['unknown','Relationships&id=']]){
  const data={content:{registry:{entries:[{type,id:'A&B'}]}}}
  assert.equal(directResult(data,'a&b').href,'?view='+view+'A%26B')
  assert.equal(directResult(data,'A'),null)
 }
})

import {reviewIssues} from './navigation.mjs'
test('canonical Review links and feature lists preserve legacy context',()=>{
 assert.equal(reviewIssues(),'?view=Review&rv_status=needs-changes#review-list')
 assert.equal(reviewIssues('A & B'),'?view=Review&domain=A%20%26%20B&rv_status=needs-changes#review-list')
 for(const t of directory.flatMap(g=>g.items).filter(t=>t.view==='Paspor')){
  assert.equal(t.href,'?view=Features&point='+t.point)
  for(const old of ['Paspor','FeaturePassport']){
   const u=new URL('https://example.org/demo/studio.html?view='+old+'&point='+t.point+'&ft_focus=A%26B#part')
   assert.deepEqual(readView(u,modesFor(domains)),{mode:'Features',canonical:'/demo/studio.html'+t.href+'&ft_focus=A%26B#part'})
  }
 }
})

test('screen IDs discover the screen first, with dedicated design and prototype destinations',()=>{
 const screen={id:'A&B',name:'Checkout',type:'screens'}
 const data={...m,screens:[screen],content:{...m.content,registry:{entries:[screen]}}}
 const items=searchIndex(data)
 assert.equal(directResult(data,screen.id).href,'?view=ScreenMap&screen=A%26B')
 assert.deepEqual(items.filter(x=>x.name==='Checkout').map(x=>x.group),['Screens','Design','Prototype'])
 assert.deepEqual(items.filter(x=>x.name.startsWith('Canvas ·')).map(x=>x.name),['Canvas · Wireflow','Canvas · Sitemap','Canvas · User flow'])
})
