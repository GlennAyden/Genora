import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

const knowledge=(model,documentIndex)=>workspaceData(model,{documentIndex}).knowledge
function frozen(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.freeze(value)
  for(const item of Object.values(value))frozen(item)
 }
 return value
}

test('Knowledge distinguishes unavailable, deferred, empty and metadata-only inventories',()=>{
 assert.equal(knowledge(null).state,'unavailable')
 const model={studioDetails:{registry:'later',documentIndex:'later'},content:{}}
 const waiting=knowledge(model)
 assert.equal(waiting.availability.registry,'pending')
 assert.equal(waiting.availability.index,'pending')
 assert.equal(waiting.exportPlan.blocked,null)
 model.docs=[]
 model.content.registry={entries:[],links:[]}
 model.sharing={mode:'read-only',documents:[]}
 const empty=knowledge(model,{items:[]})
 assert.equal(empty.state,'empty')
 assert.equal(empty.exportPlan.findings,0)
 model.content.documents=[{id:'G',title:'Peta',path:'guide.md'}]
 const library=knowledge(model)
 assert.equal(library.documents[0].title,'Peta')
 assert.equal(library.documents[0].url,null)
 assert.equal(library.availability.documents,'partial')
})

test('Knowledge uses stable source order and only matching project, document and body revisions',()=>{
 const model=frozen({id:'app',content:{revision:'r2',documents:[{id:'D',hash:'frontmatter',path:'product.md'}]},
  docs:[{id:'D',title:'Aturan',url:'doc-01.html',hash:'abcdef0123456789',lang:'id'},
   {id:'E',title:'Aturan',url:'referensi-2.html',hash:'other'}]})
 const item={id:'D',revision:'abcdef012345',updated:'2026-03-02',domain:'Product',collection:'Project',type:'Domain',
  sections:[{anchor:'tujuan',heading:'Tujuan',text:'private-body'}],features:['F'],referencedBy:['E']}
 const catalog=frozen({projectId:'app',revision:'r2',items:[{id:'E',revision:'other',collection:'Other'},item]})
 const before=knowledge(model)
 assert.equal(before.availability.index,'unavailable')
 assert.deepEqual(before.documents[0].sections,[])
 const current=knowledge(model,catalog)
 assert.equal(current.availability.index,'ready')
 assert.deepEqual(current.documents.map(d=>d.id),['D','E'])
 assert.deepEqual(current.documents.map(d=>d.url),['doc-01.html','referensi-2.html'])
 assert.deepEqual(current.documents[0].sections,[{anchor:'tujuan',heading:'Tujuan'}])
 assert.equal(current.documents[0].updated,'2026-03-02')
 assert.equal(current.documents[0].path,'product.md')
 assert.equal(current.documents[0].lang,'id')
 assert.deepEqual(current.documents[0].referencedBy,['E'])
 assert.deepEqual(current.documents[0].featureIds,['F'])
 assert.deepEqual(current.domains,[{name:'Product',documentIds:['D'],total:1}])
 assert.doesNotMatch(JSON.stringify(current),/private-body/)
 for(const patch of [{projectId:'other'},{revision:'r1'},{items:[{...item,revision:'abcdef'}]},
  {items:[item,item]},{items:[{...item,url:'wrong.html'}]}]){
  const stale=knowledge(model,{...catalog,...patch})
  assert.equal(stale.availability.index,'partial')
  assert.deepEqual(stale.documents[0].sections,[])
  assert.equal(stale.documents[0].updated,null)
 }
})

test('Knowledge distinguishes explicit diagram counts from missing or stale metadata without parsing text',()=>{
 const model=frozen({id:'app',content:{revision:'current',documents:[{id:'inventory',diagramCount:4}]},
  docs:[{id:'plan',hash:'abcdef0123456789',url:'plan.html',diagramCount:1},
   {id:'guide',hash:'guide',url:'guide.html',diagramCount:3},
   {id:'old',hash:'old',url:'old.html',title:'Mermaid',sections:[{heading:'Diagram',anchor:'diagram',text:'graph TD'}]},
   {id:'inventory',hash:'source',url:'inventory.html'}]})
 const catalog=frozen({projectId:'app',revision:'current',items:[
  {id:'guide',revision:'guide',diagramCount:0},{id:'plan',revision:'abcdef012345',diagramCount:2},
  {id:'inventory',revision:'source'},{id:'old',revision:'old',sections:[{text:'mermaid'}]}]})
 const counts=index=>knowledge(model,index).documents.map(d=>d.diagramCount)
 assert.deepEqual(counts(),[1,3,null,4])
 assert.deepEqual(counts(catalog),[2,0,null,4])
 assert.deepEqual(counts({...catalog,projectId:'different'}),[1,3,null,4])
 assert.deepEqual(counts({items:[{id:'old',revision:'stale',diagramCount:6}]}),[1,3,null,4])
 for(const diagramCount of [-1,1.5,'3',true,null,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(counts({items:[{id:'old',revision:'old',diagramCount}]})[2],null)
 }
})

test('Knowledge excludes ambiguous inventory IDs before deriving registry links and Settings references',()=>{
 const model=frozen({docs:[{id:'D',url:'doc.html',diagramCount:2}],
  usage:{sources:[{name:'manual.md',docId:'D',domain:'Product',tokens:10}]},
  content:{documents:[{id:'D',path:'manual.md'},{id:'D',path:'other.md'}],
   registry:{entries:[{id:'D',type:'documents'},{id:'F',type:'features'}],links:[{from:'F',to:'D',field:'document'}]}}})
 const {knowledge:k,settings}=workspaceData(model)
 assert.equal(k.documents[0].diagramCount,null)
 assert.equal(k.documents[0].url,null)
 assert.deepEqual(k.registry.entries.map(r=>r.id),['F'])
 assert.deepEqual(k.registry.links,[])
 assert.equal(k.registry.unresolved[0].reason,'ambiguous')
 assert.deepEqual(k.handoff.duplicateIds,['D'])
 assert.equal(settings.usage.sources[0].docId,null)
})

test('Knowledge preserves legacy document links and distinguishes a note from a package and ambiguous documents',()=>{
 const docs=['a','b','c','d','d'].map((id,i)=>({id,title:'Catatan',url:'doc-'+i+'.html'}))
 const model=frozen({docs,content:{changePages:{items:[
  {id:'small',docs:['a'],scope:{features:['save']}},
  {id:'large',docs:['b','c'],scope:{features:['load']}}]}}})
 const k=knowledge(model)
 assert.equal(k.documents[0].type,'Note')
 assert.equal(k.documents[1].changeId,'large')
 assert.deepEqual(k.documents[2].featureIds,['load'])
 assert.deepEqual(k.collections[0],{name:'Changes',documentIds:['a','b','c'],total:3})
 assert.ok(k.documents.slice(3).every(d=>d.ambiguous&&d.url===null))
 assert.deepEqual(k.handoff.duplicateIds,['d'])
 assert.deepEqual(k.handoff.references.map(r=>r.id),['a','b','c'])
 const collision=knowledge({docs:[docs[0],docs[1],{...docs[2],url:docs[1].url}],
  content:{registry:{entries:[{id:'a',type:'features'}],links:[]}}})
 assert.deepEqual(collision.documents.map(d=>d.url),[null,null,null])
 assert.deepEqual(collision.handoff.duplicateIds,['a'])
})

test('Knowledge exposes recorded alternatives, replacements and regression references without exporting settings',()=>{
 const model={decisions:[{id:'old',name:'Awal',status:'Superseded',at:'2026-03-01'},
  {id:'new',name:'Baru',status:'Accepted',at:'2026-03-03',supersedes:'old',affectedIds:['F'],rationale:'Akses luring',
   history:[{at:'2026-03-02',status:'Proposed'}],alternatives:[{name:'Online',reason:'Koneksi lemah'}],
   key:'transport',value:'private-setting'}],constraints:[{id:'K',key:'transport',value:'other-setting'}],
  lessons:[{id:'L',findingId:'bug',lesson:'Uji jalur kedua'},{id:'X',findingId:'missing'}],
  findings:[{id:'bug',name:'Pemulihan',fix:'Coba kembali',regressionCaseId:'case'}],cases:[{id:'case'}]}
 const k=knowledge(frozen(model))
 assert.equal(k.memory.decisions[0].replacedBy,'new')
 assert.equal(k.memory.decisions[1].supersedes,'old')
 assert.deepEqual(k.memory.timeline.map(e=>e.status),['Accepted','Proposed','Superseded'])
 assert.equal(k.memory.alternatives[0].decisionId,'new')
 assert.equal(k.memory.lessons[0].regressionCaseId,'case')
 assert.equal(k.memory.lessons[1].missingFinding,true)
 assert.equal(k.availability.memory,'partial')
 assert.deepEqual(k.handoff.conflictIds,['new','K'])
 assert.ok(k.handoff.unavailableIds.includes('missing'))
 assert.doesNotMatch(JSON.stringify(k),/private-setting|other-setting/)
})

test('Knowledge keeps registry directions, separates broken and ambiguous edges and rejects stale graphs',()=>{
 const entries=Array.from({length:1200},(_,i)=>({id:'F'+i,type:'features',source:'product.md'}))
 const links=entries.slice(1).map((e,i)=>({from:e.id,to:entries[i].id,field:'dependsOn'}))
 const registry={revision:'r2',previous:'r1',entries:[...entries,{id:'Z'},{id:'Z'}],
  links:[...links,{from:'F0',to:'gone'},{from:'Z',to:'F0'}]}
 const model={content:{revision:'r2',registry}}
 const k=knowledge(model)
 assert.equal(k.registry.entries.length,1200)
 assert.deepEqual(k.registry.links,links)
 assert.equal(k.registry.previous,'r1')
 assert.deepEqual(k.registry.unresolved.map(r=>r.reason),['missing','ambiguous'])
 assert.equal(k.availability.registry,'partial')
 model.content.revision='r3'
 const stale=knowledge(model)
 assert.equal(stale.availability.registry,'partial')
 assert.ok(stale.registry.stale)
 assert.deepEqual(stale.registry.links,[])
 assert.deepEqual(stale.handoff.references,[])
})

test('Knowledge exposes an unselected sharing inventory without source bodies, links, paths or private notes',()=>{
 const hidden='private-data'
 const document={id:'P',title:'Pedoman',hash:'hash',external:false,packageId:'small',
  path:'C:/Users/'+hidden,issues:[{category:'Restricted source name',blocking:true,line:1,note:hidden},
   {category:'Reference omitted',blocking:false,line:2}],assets:[{id:'I',kind:'png',hash:'image',path:hidden}],
  links:[{id:'L',query:true,href:'https://'+hidden+'.invalid',host:hidden}]}
 const snapshot=frozen({sharing:{mode:'internal',documents:[document]},
  docs:[{...document,url:'https://'+hidden+'.invalid',sections:[{anchor:'hi',heading:'<b>'+hidden+'</b>'}]},
   {id:'A',path:'../'+hidden,url:'doc.html?token='+hidden,body:hidden}],
  content:{registry:{entries:[{id:'P',type:'documents',source:'/tmp/'+hidden}],links:[]},
   memory:{timeline:[{id:'D',note:hidden}],conflicts:[]}}})
 const k=knowledge(snapshot)
 assert.deepEqual(k.documents.map(d=>d.url),[null,null])
 assert.equal(k.exportPlan.blocked,1)
 assert.equal(k.exportPlan.findings,2)
 assert.equal(k.exportPlan.documents[0].blocked,true)
 assert.equal(k.exportPlan.documents[0].assets[0].kind,'png')
 assert.equal(k.exportPlan.documents[0].links[0].id,'L')
 assert.ok(!k.handoff.references.some(r=>r.id==='P'))
 assert.doesNotMatch(JSON.stringify(k),/private-data|https:|C:\/|<b>/)
})

test('Knowledge handoff respects explicit source permissions even when external reader and export IDs differ',()=>{
 const docs=['local','DOC-reader','unknown','ambiguous'].map(id=>({id,title:'Reference',url:id+'.html'}))
 const source={title:'Reference',issues:[],hash:'recorded'}
 const model=frozen({docs,content:{documents:[{id:'ambiguous'},{id:'ambiguous'}],
  registry:{entries:docs.map(d=>({id:d.id,type:'documents'})),links:[]}},
  sharing:{mode:'read-only',documents:[
   {...source,id:'local',external:false},{...source,id:'EXT-reference',external:true},
   {...source,id:'unknown'},{...source,id:'ambiguous',external:false}]}})
 const k=knowledge(model)
 assert.equal(k.availability.exportPlan,'partial')
 assert.ok(k.exportPlan.documents.find(d=>d.id==='unknown').blocked)
 assert.ok(k.exportPlan.documents.find(d=>d.id==='ambiguous').blocked)
 assert.deepEqual(k.handoff.references.map(r=>r.id),['local'])
 assert.ok(k.handoff.unavailableIds.includes('DOC-reader'))
 assert.equal(k.documents[1].url,'DOC-reader.html')
 assert.deepEqual(knowledge({docs}).handoff.references.map(r=>r.id),docs.map(d=>d.id))
 assert.deepEqual(knowledge({docs,sharing:{documents:[]}}).handoff.references,[])
})
