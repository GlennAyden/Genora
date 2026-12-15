import test from 'node:test'
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {changePages} from './change-pages.mjs'
import {validate} from './validate.mjs'
import {lookup} from './content-index.mjs'
import {changeScope} from './change-scope.mjs'
const root=resolve('sample','.room')
function compile(paths,events=[],historyPaths=[],body='Brief'){
 const docs=paths.map((path,i)=>({path,id:'DOC-'+i,url:'doc-'+i+'.html',file:path.split('/').at(-1),title:'Brief'}))
 const m={schemaVersion:1,id:'PRJ-01',capabilities:[],screens:[],docs,events,history:historyPaths.map(()=> 'Decision')}
 const inv=validate(m,docs)
 inv.entries=events.map(e=>({id:e.id,source:paths[1]}))
 const pages=docs.map(d=>({...d,root,file:join(root,d.path),tokens:[]}))
 return changePages(m,pages,root,{inv,historyPaths,sections:p=>[{label:'Pengantar',blocks:[{type:'text',text:body}]}]})
}
test('one change per folder including partial packages without grouping root domain documents',()=>{
 const paths=['INDEX.md','changes/CHG-001/01-proposal.md','changes/CHG-001/02-plan.md','changes/CHG-001/03-review.md','changes/Small fix.md','delivery.md']
 const events=['02','01'].map(d=>({id:'CHG-'+d,at:'2026-12-'+d+'T10:00:00Z',affectedIds:[],name:'Fix'}))
 const {items,unassigned}=compile(paths,events,[paths[3],'legacy'])
 assert.equal(items.length,2)
 assert.equal(items[0].id,'CHG-001')
 assert.deepEqual(items[0].docs,['DOC-1','DOC-2','DOC-3'])
 assert.deepEqual(items[0].events,['CHG-01','CHG-02'])
 assert.deepEqual(items[0].history,[0]);assert.deepEqual(unassigned,[1])
 assert.equal(items[1].id,'Small fix')
})
test('standalone seven files map to existing sections, foundation pack is not a change',()=>{
 const result=compile(['01-brief.md','02-requirements.md','03-investigation.md','04-design.md','05-plan.md','06-validation.md','07-summary.md'])
 assert.deepEqual(result.items[0].parts.map(x=>x.section),['proposal','proposal','impact','plan','plan','validation','review'])
 assert.equal(compile(['01-brief.md','05-flows.md']).items.length,0)
})
test('shared API, service and module reach both platform implementations and related cases and docs',()=>{
 const m={schemaVersion:1,architectureVersion:1,standardsVersion:1,id:'PRJ-01',capabilities:['web','mobile','api'],screens:[],
  features:[{id:'FEAT-001',name:'Loan'}],services:[{id:'SVC-001',name:'Shared'}],
  modules:[{id:'MOD-001',name:'Rules'}],
  endpoints:[{id:'API-001',kind:'api',name:'Post',serviceId:'SVC-001'}],targets:[],implementations:[],cases:[]}
 const docs=[]
 for(const [i,platform] of ['web','android'].entries()){
  const id='TGT-'+i
  m.targets.push({id,name:platform,platform,technology:'Example'})
  docs.push({id:'DOC-'+i,path:'engineering/'+platform+'.md'})
  m.implementations.push({id:'IMP-'+i,name:platform,featureId:'FEAT-001',platformId:id,endpointIds:['API-001'],moduleIds:['MOD-001'],docId:'DOC-'+i})
  m.cases.push({id:'TC-'+i,name:'Test',targetId:'IMP-'+i,criterionIds:[],expected:'OK',targets:[{targetId:id,environment:'staging',device:'Mobile'}]})
 }
 const inv=validate(m,docs)
 inv.entries=[...inv.nodes].map(([id,node])=>({id,type:node.type}))
 for(const root of ['API-001','SVC-001','MOD-001']){
  const impact=changeScope(m,inv,[root])
  for(const k of ['targets','implementations','cases','documents'])assert.equal(impact[k].length,2,root+' '+k)
  assert.ok(lookup(inv,root).related.some(x=>x.id==='TC-1'))
 }
 const specific=changeScope(m,inv,['IMP-0'])
 assert.deepEqual(specific.implementations,['IMP-0'])
 m.implementations[0].storage={location:'SQLite',offline:'cached',sync:'retry'}
 assert.ok(validate(m,docs).warnings.some(s=>s.includes('konflik')))
 m.implementations[0].screenIds=['SCR-404']
 assert.throws(()=>validate(m,docs),/screenIds/)
})

test('release status uses deployment vocabulary, independent of task status',()=>{
 const m={schemaVersion:1,standardsVersion:1,id:'PRJ-1',screens:[],capabilities:['mobile'],
  releases:[{id:'REL-1',name:'APK',environment:'staging',status:'Planned'}]}
 assert.throws(()=>validate(m),/deployment/)
 m.releases[0].status='Pending'
 assert.doesNotThrow(()=>validate(m))
})

test('optional fields stay separate from prose and require no project migration',()=>{
 const {items:[g]}=compile(['changes/Fix.md'],[],[],'Skala: Kecil\nJenis perubahan: Bug fix\nPriority: High\nStatus: Planned\nKeep this sentence.')
 assert.equal(g.scale,'Kecil')
 assert.equal(g.type,'Bug fix')
 assert.equal(g.priority,'High')
 assert.equal(g.status,'Planned')
 assert.equal(g.summary,'Keep this sentence.')
 assert.equal(g.parts.length,1)
})

function legacyChange(ids,tokens=[],headings=[],file='02-plan.md'){
 const doc={id:'DOC-1',path:'changes/example/'+file,title:'Example',url:'plan.html'}
 const m={screens:[],docs:[doc],tasks:ids.map(id=>({id,name:'Example '+id,status:'To do'}))}
 const inv=validate(m,m.docs)
 inv.entries=[]
 const page={...doc,root,file:join(root,doc.path),tokens}
 const sections=()=>headings.map((label,i)=>({id:'heading-'+i,label,blocks:[{type:'text',text:'Content'}]}))
 return changePages(m,[page],root,{inv,sections}).items[0]
}
test('compact legacy ranges resolve once, restricted to visible exact references in this package',()=>{
 const ten=Array.from({length:10},(_,i)=>'T'+String(i+1).padStart(2,'0'))
 const g=legacyChange([...ten,'T11','T12','T13','login','BASE-T01'],[
  {type:'inline',content:'T01–T10, T01, T03 - T05. login BASE-T11'},
  {type:'fence',content:'T12'},
  {type:'inline',content:'[read](T13)',children:[{type:'text',content:'read'}]}
 ])
 assert.deepEqual(g.scope.tasks,ten)
 assert.equal(g.done,0)
 assert.equal(g.total,10)
 assert.equal(g.ambiguous,undefined)
 const other=legacyChange([...ten,'BASE-T01'],[{type:'inline',content:'BASE-T01 T09'}])
 assert.deepEqual(other.scope.tasks,['BASE-T01','T09'])
})
test('incomplete, reversed and mixed ranges preview candidates without inflating progress',()=>{
 const g=legacyChange(['T01','T03','U01','TASK-01','TASK-02'],[
  {type:'inline',content:'T01–T03 T01–T03 T03–T01 T01-U01 TASK-01—TASK-02'}
 ])
 assert.deepEqual(g.scope.tasks,['TASK-01','TASK-02'])
 assert.deepEqual(g.ambiguous,[
  {docId:'DOC-1',text:'T01–T03',candidates:['T01','T03']},
  {docId:'DOC-1',text:'T03–T01',candidates:['T03','T01']},
  {docId:'DOC-1',text:'T01-U01',candidates:['T01','U01']}
 ])
})
test('explicit sections override document role, research and goals are not test results',()=>{
 const g=legacyChange([],[],['Hasil yang diharapkan','Bukti untuk riset','Skenario pengguna','Bukti pengujian','[review] Hasil akhir'],'01-proposal.md')
 assert.deepEqual(g.parts.map(p=>p.section),['proposal','proposal','proposal','validation','review'])
 const plan=legacyChange([],[],['Hasil uji','[validation] Hasil uji','Task dan langkah'])
 assert.deepEqual(plan.parts.map(p=>p.section),['plan','validation','implementation'])
 assert.equal(plan.parts[2].planned,true)
})

test('a legacy impact document fills the third slot while an unrelated extra file cannot hide a real gap',async t=>{
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs')
 const {tmpdir}=await import('node:os')
 const {discover}=await import('./document-sources.mjs')
 const root=mkdtempSync(join(tmpdir(),'impact-package-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const names=['01-brief.md','02-requirements.md','03-impact.md','04-design.md','05-plan.md','06-validation.md','07-summary.md']
 for(const name of names)writeFileSync(join(root,name),'# Notes')
 assert.deepEqual(discover(root).warnings,[])
 assert.equal(discover(root).rows[2].packageRole,'change')
 assert.equal(compile(names).items[0].parts[2].section,'impact')
 rmSync(join(root,names[2]))
 writeFileSync(join(root,'03-unrelated.md'),'# Notes')
 assert.match(discover(root).warnings[0],/03-investigation/)
})
