import test from 'node:test'
import assert from 'node:assert/strict'
import {routeName,readView,viewLabel,statusLabel,diagnostic} from './ui-labels.mjs'
import {reviewData} from './review-state.mjs'

test('English routes preserve old deep links, source IDs and fragments',()=>{
 const pairs={Jelajah:'Explore',Relasi:'Relationships',Paspor:'FeaturePassport',Perubahan:'Changes',Dokumen:'Documents',Desain:'Design',Memori:'Memory',Teknis:'Technical',Simulasi:'Simulation',Validasi:'Testing',Validation:'Validation',Tugas:'Tasks',Kesehatan:'Health','Peta layar':'ScreenMap','User flow':'UserFlow',Aset:'Assets',Ringkasan:'Requirements',Prototipe:'Prototype',Katalog:'Catalog',Integrasi:'Integration',Usage:'TokenUsage',Wireflow:'Wireflow'}
 for(const [mode,slug] of Object.entries(pairs)){
  const u=new URL('https://example.org/folder/studio.html?view='+encodeURIComponent(mode)+'&change=CHG-001&section=plan&screen=LAYAR-1&state=Sedang+memuat#tujuan')
  const {canonical}=readView(u,Object.keys(pairs))
  assert.equal(routeName(mode),slug)
  const active=new URL(canonical||u.href,u)
  assert.equal(active.searchParams.get('view'),slug)
  assert.equal(active.searchParams.get('state'),'Sedang memuat')
  assert.equal(active.pathname,'/folder/studio.html')
  assert.equal(active.hash,'#tujuan')
  assert.equal(active.searchParams.get('change'),'CHG-001')
  assert.deepEqual(readView(active,Object.keys(pairs)),{mode})
 }
 const old=new URL('https://example.org/site/studio.html?view=Summary&rq_id=R1#details')
 assert.deepEqual(readView(old,Object.keys(pairs)),{mode:'Ringkasan',canonical:'/site/studio.html?view=Requirements&rq_id=R1#details'})
 assert.equal(viewLabel('Paspor'),'Feature Passport')
 assert.equal(viewLabel('Kanvas'),'Canvas')
})
test('display labels never change persisted review state or authored text',()=>{
 const record={state:'Lulus',note:'Tinjau bagian Perubahan dan Dokumen',revision:'r1'}
 const saved=reviewData({schema:1,project:'A',checks:{X:record}},{id:'A'},new Set(['X']))
 assert.equal(statusLabel(saved.X.state),'Passed')
 assert.deepEqual(saved.X,record)
 assert.equal(diagnostic(record.note),record.note)
 assert.equal(statusLabel('Status internal'),'Status internal')
})

test('Canvas aliases normalize inside the site prefix without losing the screen or anchor',()=>{
 for(const view of ['Kanvas','Canvas']){
  const url=new URL('https://example.org/site/studio.html?view='+view+'&screen=home#map')
  assert.deepEqual(readView(url,['Wireflow']),{mode:'Wireflow',canonical:'/site/studio.html?view=Wireflow&screen=home#map'})
 }
})
