import test from 'node:test'
import assert from 'node:assert/strict'
import {pages,link,readRoute,safeMedia,sidebarLink} from './workspace-route.mjs'
import {readView} from './ui-labels.mjs'
import {timelineGroups} from './workspace-timeline.mjs'

test('Workspace sidebar routes preserve the Health entry point from Releases and Operations',()=>{
 for(const from of pages){
  for(const to of pages){
   const {page,tab}=readRoute(sidebarLink(from,to))
   assert.equal(page,to)
   assert.equal(tab,to==='Quality'&&['Releases','Operations'].includes(from)?'Health':null)
  }
 }
})

test('every Workspace page retains scope without changing classic Studio routing',()=>{
 assert.equal(new Set(pages).size,10)
 for(const page of pages){
  const url=link(page,'Cases & evidence','TEST-12',{target:'native',env:'qa + 1',flag:0,empty:'',skip:null})
  const route=readRoute(url)
  assert.equal(route.page,page)
  assert.equal(route.item,'TEST-12')
  assert.equal(route.tab,'Cases & evidence')
  assert.equal(route.params.get('env'),'qa + 1')
  assert.equal(route.params.get('flag'),'0')
  assert.equal(route.params.has('skip')||route.params.has('empty'),false)
 }
 assert.equal(readRoute('?workspace=unknown').page,'Overview')
 assert.equal(readRoute('?workspace=ARCHITECTURE').page,'Architecture')
 const classic=new URL('http://localhost/studio.html?view=Tasks#releases')
 assert.equal(readView(classic,['Tugas','Releases']).mode,'Releases')
})
test('timeline groups versioned builds but keeps unversioned or undated records distinct',()=>{
 const recent={name:'Bundle',version:'1.0',at:'2026-04-04',id:'one'}
 const rows=[recent,{...recent,id:'two'},{...recent,id:'three',version:null},{...recent,id:'four',at:null}]
 assert.deepEqual(timelineGroups(rows).map(group=>group.map(row=>row.id)),[['four'],['three'],['one','two']])
})
test('reused filters cannot replace destination or recreate an old selection',()=>{
 const origin=new URLSearchParams('workspace=quality&tab=Review&item=OLD&target=mobile&view=Review')
 const next=readRoute(link('Releases','Readiness',null,origin))
 assert.equal(next.page,'Releases')
 assert.equal(next.tab,'Readiness')
 assert.equal(next.item,null)
 assert.equal(next.params.get('target'),'mobile')
 assert.ok(!next.params.has('view'))
})
test('only local project image assets are eligible for Workspace previews',()=>{
 for(const path of ['assets/a.png','assets/a-b/one.webp','./assets/a.jpg'])assert.equal(safeMedia(path),path)
 for(const path of ['assets/../secret.png','https://example.org/file.png','assets/b.svg','assets/b.png?query','//example.org/a.png',null])assert.equal(safeMedia(path),null)
})
