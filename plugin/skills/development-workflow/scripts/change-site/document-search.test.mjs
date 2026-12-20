import test from 'node:test'
import assert from 'node:assert/strict'
import {documentIndex} from './document-index.mjs'
import {activeSection,documentLinks} from './reader.js'
import {productReturn,outgoing} from './product-return.mjs'
import {documentHealthURL,readerContext,searchDocuments,groupDocuments,prepare,libraryURL,readerURL,readState,relations} from './document-search.mjs'

const inline=(text,children=[])=>({type:'inline',children:[{type:'text',content:text},...children]})
const docs=['INDEX','02-plan','misc'].map((name,i)=>({id:'DOC-'+i,file:name+'.md',path:name+'.md',url:i?'doc-'+i+'.html':'index.html',title:i===1?'Rencana':name,hash:'0123456789abcdef'}))
const pages=[
 {tokens:[inline('Plan',[{type:'link_open',attrGet:k=>k==='href'?'doc-1.html#solusi':null}])]},
 {headings:new Map([['solusi','Rancangan solusi']]),tokens:[{type:'heading_open',attrGet:()=>'solusi'},inline('Rancangan solusi'),inline('Gunakan idéntitas permintaan yang sama.'),{type:'fence',info:'genora-data',content:'data-not-for-search'}],front:'---\nupdatedAt: 2026-12-12T12:00:00Z\n---\n'},
 {tokens:[inline('Other',[{type:'link_open',attrGet:k=>k==='class'?'unavailable-reference':null}])]}
]
const model={docs,review:{domains:['Product'],docs:[{url:'index.html',key:'INDEX'}]},content:{
 changePages:{items:[{id:'CHG-001',title:'Pinjaman',docs:['DOC-1'],scope:{features:['FEAT-7']}}]},
 features:[{id:'FEAT-7',name:'Pinjam buku'}],health:{groups:[{name:'Documentation',items:[{id:'DOC-0',code:'empty',message:'Missing content'}]}]}
}}
const data=prepare(documentIndex(model,pages))
test('library and reader search visible text, heading anchors and explicit IDs only',()=>{
 for(const q of ['identitas permintaan','IDENTITAS PERMINTAAN','CHG-001 permintaan','solusi','02-plan.md','DOC-1','FEAT-7','Pinjam buku']){
  assert.deepEqual(searchDocuments(data.items,{q}).map(d=>d.id),['DOC-1'])
 }
 const [r]=searchDocuments(data.items,{q:'identitas permintaan'})
 assert.equal(r.anchor,'solusi')
 assert.match(r.snippet,/Gunakan/)
 assert.equal(searchDocuments(data.items,{q:'data-not-for-search'}).length,0)
 assert.equal(new URL(readerURL(r,{q:'identitas permintaan'}),'https://test.invalid').hash,'#solusi')
})
test('filters, scroll and focus survive a return URL with special characters',()=>{
 const state={q:'tugas & A+B#1',group:'domain',feature:'FEAT-7',sort:'title'}
 const p=new URLSearchParams(libraryURL(state,'DOC-1',587))
 for(const [k,v] of Object.entries(state))assert.equal(readState(p)[k],v)
 assert.equal(p.get('doc_y'),'587')
 assert.equal(p.get('doc_focus'),'DOC-1')
})
test('Reader counts only Mermaid fences rendered by Studio and excludes their source from search',()=>{
 const tokens=[inline('mermaid'),{type:'fence',info:'mermaid title',content:'graph LR; A-->B'},
  {type:'fence',info:'genora-data',content:'mermaid'},{type:'code_block',info:'mermaid',content:'not a diagram'}]
 const index=documentIndex(model,[{tokens},...pages.slice(1)])
 assert.deepEqual(index.items.map(d=>d.diagramCount),[1,0,0])
 assert.equal(index.items[0].sections[0].text,'mermaid')
})
test('collections are disjoint, feature and backlink use explicit sources',()=>{
 assert.deepEqual(data.items.map(d=>d.collection),['Project','Changes','Other'])
 assert.equal(groupDocuments(data.items).length,3)
 assert.deepEqual(data.items[1].referencedBy,['DOC-0'])
 assert.deepEqual(relations(data.items[1],data).map(x=>x[0]),['Change','Feature','Referenced by'])
 assert.equal(searchDocuments(data.items,{feature:'FEAT-7',collection:'Project'}).length,0)
 assert.equal(searchDocuments(data.items,{feature:'FEAT-7',collection:'Changes'}).length,1)
})
test('distinguish broken, incomplete and unknown from approval and dates from build times',()=>{
 assert.deepEqual(data.items.map(d=>d.health),['Incomplete','Unknown','Broken reference'])
 assert.equal(data.items[0].updated,undefined)
 assert.equal(data.items[1].updated,'2026-12-12')
 assert.equal(searchDocuments(data.items,{sort:'updated'})[0].id,'DOC-1')
 assert.equal(searchDocuments(data.items,{updated:'2026-12-12'}).length,1)
})

test('package identity takes precedence over repeated file path matches',()=>{
 const rows=searchDocuments(data.items,{q:'CHG-001'})
 assert.equal(rows[0].reason,'Change')
 assert.equal(groupDocuments(rows)[0].change.id,'CHG-001')
 assert.equal(groupDocuments(rows,'type')[0].change,null)
})

test('scope Health to the indexed document, with no dead destination for local-only findings',()=>{
 assert.equal(documentHealthURL(data.items[0]),'?view=Health&area=Documentation&q=DOC-0')
 assert.equal(documentHealthURL(data.items[1]),null)
 assert.equal(documentHealthURL(data.items[2]),null)
 assert.equal(new URLSearchParams(documentHealthURL({...data.items[0],id:'A & B+#'})).get('q'),'A & B+#')
})
test('reader retains independent searches, return position and authored anchors across local pages',()=>{
 const current=new URL('https://example.test/project/'+readerURL(docs[1],{q:'Feature A+B'},120))
 current.searchParams.set('reader_q','Reader A&B')
 current.searchParams.set('unrelated','ignore')
 const {link}=readerContext(current,docs)
 const target=new URL(link('./doc-2.html?note=7#first'))
 assert.equal(target.hash,'#first')
 assert.equal(target.searchParams.get('note'),'7')
 assert.equal(target.searchParams.get('doc_focus'),'DOC-1')
 assert.equal(target.searchParams.get('doc_q'),'Feature A+B')
 assert.equal(target.searchParams.get('doc_y'),'120')
 assert.equal(target.searchParams.get('reader_q'),'Reader A&B')
 assert.equal(target.searchParams.has('unrelated'),false)
 assert.equal(new URL(link(target.href,'')).searchParams.has('reader_q'),false)
 for(const href of ['#intro','studio.html','../index.html','https://other.example/project/index.html','mailto:test@example.test','https://[']){
  assert.equal(link(href),href)
 }
})
test('Product and nested Requirements survive reader navigation including legacy pages',()=>{
 const product=new URL('https://example.test/project/studio.html?view=Product&pb_section=details')
 const req=new URL(outgoing('Product',product,'?view=Requirements&rq_q=title',2,36).destination)
 for(const file of ['referensi-1.html','02-requirements.html','change-1-3.html','doc-1.html']){
  const reader=new URL(outgoing('Requirements',req,file,1,17).destination)
  const origin=productReturn(reader.searchParams)
  const next=new URL(readerContext(reader,docs,origin).link('index.html','topic'))
  const back=productReturn(next.searchParams)
  assert.equal(back.href,origin.href)
  const restored=new URL(back.href,reader)
  assert.equal(restored.searchParams.get('rq_q'),'title')
  assert.equal(productReturn(restored.searchParams).href,'studio.html?view=Product&pb_section=details&product_focus=2&product_y=36')
 }
 assert.equal(outgoing('Product',product,'../index.html',0,0),undefined)
 assert.equal(outgoing('Product',product,'unknown.html',0,0),undefined)
})

test('reader keeps the selected section when multiple headings fit at the end',()=>{
 const rows=[124,294,440].map((top,i)=>[{hash:'#s'+i},{getBoundingClientRect:()=>({top})}])
 assert.equal(activeSection(rows,'#s1',110,680,true),rows[1][0])
 assert.equal(activeSection(rows,'#s0',110,680,false),rows[0][0])
 assert.equal(activeSection(rows,'#s0',230,680,true),rows[2][0])
 assert.equal(activeSection(rows,'#s2',270,400,false),rows[1][0])
})
test('index layout accepts local document lists only and preserves mixed Markdown',()=>{
 const {includes}=readerContext(new URL('https://example.test/site/index.html'),docs)
 function row(href,text=''){
  const link={tagName:'A',textContent:'Doc',childElementCount:0,getAttribute:()=>href}
  return {firstElementChild:link,childElementCount:1,childNodes:[link,{textContent:text}]}
 }
 const a=row('doc-1.html#start'),b=row('doc-2.html')
 assert.deepEqual(documentLinks({children:[a,b]},includes),[a.firstElementChild,b.firstElementChild])
 for(const children of [[a],[a,row('doc-2.html','description')],[a,row('#heading')],[a,row('https://example.org')],[a,{...b,childElementCount:2}]]){
  assert.equal(documentLinks({children},includes),undefined)
 }
})

import {libraryReturn} from './document-search.mjs'
test('reader carries scoped results across chapters, keeping the library and product separate',()=>{
 const origin={href:'studio.html?view=Product',label:'Product',query:'view=Product'}
 assert.equal(libraryReturn(new URLSearchParams(),origin),origin)
 const url=new URL('https://example.org/docs/index.html?doc_q=A%26B&doc_domain=Product&reader_q=inside&doc_y=781')
 const next=new URL(readerContext(url,[{url:'doc-1.html'}]).link('doc-1.html'))
 assert.equal(libraryReturn(next.searchParams).href,'studio.html?view=Documents&doc_q=A%26B&doc_domain=Product')
})
