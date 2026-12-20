import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

test('Product keeps missing, deferred, empty and partly loaded sources distinct',()=>{
 assert.equal(workspaceData().product.state,'unavailable')
 const m={studioDetails:{requirements:'later'}}
 assert.equal(workspaceData(m).product.state,'pending')
 Object.assign(m,{requirements:[],roles:[],goals:[],inScope:[],outOfScope:[]})
 const empty=workspaceData(m).product
 assert.equal(empty.state,'empty')
 assert.equal(empty.availability.requirements,'empty')
 assert.equal(empty.availability.criteria,'unavailable')
 assert.deepEqual(empty.inScope,[])
 assert.deepEqual(empty.outOfScope,[])
 m.goals.push(null,{id:'G',name:'Batas waktu',target:0})
 const p=workspaceData(m).product
 assert.equal(p.availability.goals,'partial')
 assert.equal(p.goals[0].target,0)
 assert.equal(p.goals[0].current??null,null)
})

test('Product preserves source wording, legacy roles, zero results and scoped decisions',()=>{
 const m={version:'2',contentLanguage:'id',capabilities:['cli'],description:'Pencatatan stok',
  problem:'Sulit melacak barang',solution:'Catat pergerakan',inScope:['Gudang'],outOfScope:['Pembelian'],
  roles:['Peninjau',{id:'operator',name:'Pengelola'}],goals:[{id:'G',name:'Selisih',metric:'Unit',target:0,current:0}],
  features:[{id:'F',name:'Rekap',outcome:'Riwayat tercatat',roleIds:['operator']}],
  decisions:[{id:'D',status:'Superseded',rationale:'Menjaga urutan',affectedIds:['F'],
   history:[{at:'2026-01-01',status:'Proposed'}],alternatives:[{name:'Berkas',reason:'Sulit dicari'}]}],
  constraints:[{id:'K',key:'retensi',value:'7 hari',affectedIds:['F'],reason:'Ruang terbatas'}]}
 const before=JSON.stringify(m)
 const {product:p,project}=workspaceData(Object.freeze(m))
 assert.equal(p.description,m.description)
 assert.equal(p.solution,m.solution)
 assert.deepEqual(p.fields.find(f=>f.label==='Expected outcomes').values,['Riwayat tercatat'])
 assert.deepEqual(p.roles,[{id:null,name:'Peninjau'},{id:'operator',name:'Pengelola'}])
 assert.equal(p.goals[0].current,0)
 assert.equal(p.goals[0].target,0)
 assert.deepEqual(p.decisions[0].affectedIds,['F'])
 assert.equal(p.decisions[0].history[0].status,'Proposed')
 assert.equal(p.decisions[0].alternatives[0].reason,'Sulit dicari')
 assert.equal(p.constraints[0].value,'7 hari')
 assert.deepEqual(project.targets,[])
 assert.equal(JSON.stringify(m),before)
})

test('Product joins only explicit IDs across targets and uses evaluated criteria, never aggregate passes',()=>{
 const m={targets:[{id:'a',platform:'Linux'},{id:'b',platform:'Android'}],
  features:[{id:'F',name:'Simpan',targetIds:['a','b'],roleIds:['op'],verified:2},{id:'G',name:'Simpan'}],
  requirements:[{id:'R',featureId:'F',text:'Simpan'},{id:'unmapped',featureId:'Simpan',text:'Simpan'}],
  criteria:[{id:'C',requirementId:'R',text:'Tersimpan'},{id:'C2',requirementId:'R',text:'Utuh'},
   {id:'other',requirementId:'gone',text:'Kriteria lama'}],
  cases:[{id:'T',criterionIds:['C']}],content:{}}
 const first=workspaceData(m).product
 assert.equal(first.criteria[0].verified,null)
 assert.deepEqual(first.criteria[0].caseIds,['T'])
 assert.equal(first.requirements[1].linked,false)
 assert.deepEqual(first.requirements[0].targetIds,['a','b'])
 assert.deepEqual(first.requirements[0].roleIds,['op'])
 assert.deepEqual(first.requirements[0].criterionIds,['C','C2'])
 assert.equal(first.criteria[2].linked,false)
 assert.equal(first.criteria[2].text,'Kriteria lama')
 assert.equal(first.state,'partial')
 m.content.verifiedCriteria=['C']
 const {product,features}=workspaceData(m)
 assert.deepEqual(product.criteria.map(c=>c.verified),[true,false,false])
 assert.deepEqual(features.items.find(f=>f.id==='F').criterionIds,product.requirements[0].criterionIds)
})

test('Product reports ambiguous identities without assigning criteria or evidence by position',()=>{
 const {product:p}=workspaceData({features:[{id:'F'},{id:'F'},{id:'G'}],
  requirements:[{id:'one',featureId:'F'},{id:'R',featureId:'G'},{id:'R',featureId:'G'},{id:'two',featureId:'G'}],
  criteria:[{id:'C',requirementId:'R'},{id:'D',requirementId:'two'},{id:'D',requirementId:'two'}],
  content:{verifiedCriteria:['D']}})
 assert.equal(p.requirements[0].linked,false)
 assert.deepEqual(p.requirements.map(r=>r.ambiguous),[false,true,true,false])
 assert.ok(p.requirements.every(r=>!r.criterionIds.length))
 assert.ok(p.criteria.every(c=>!c.linked))
 assert.equal(p.criteria[1].verified,null)
 assert.equal(p.availability.criteria,'partial')
})

test('Product search distinguishes unusable requirement IDs from missing feature links',()=>{
 const {product:p}=workspaceData({features:[{id:'F'}],requirements:[
  {featureId:'F'},{id:'C:/Users/private/brief.md',featureId:'F'},{id:'orphan'},{id:'other',featureId:'missing'}]})
 assert.deepEqual(p.requirements.map(r=>r.id),[null,null,'orphan','other'])
 assert.deepEqual(p.requirements.map(r=>r.ambiguous),[true,true,false,false])
 assert.ok(p.requirements.every(r=>!r.linked))
})

test('Product retains explicit measurement fields and role descriptions without inventing observed results or grants',()=>{
 const m={goals:[{id:'G',name:'Ketepatan',baseline:0,target:100,unit:'%',description:'Baris yang cocok',method:'Audit bulanan'},
  {id:'private',description:'someone@example.invalid',method:'token=private-value',unit:{raw:'private-value'}}],
  roles:[{id:'R',name:'Pemeriksa',description:'Menilai hasil',access:'Boleh melihat rekap'},
   {id:'S',name:'Staf',access:'C:/Users/private/log'}],
  screens:[{id:'Screen',roleIds:['R'],actions:[{id:'A',label:'Rekap'}]}],
  implementations:[{id:'native',permissions:[{name:'Files',denied:'Keep in memory'}]}],
  controls:[{id:'security',area:'access',affectedIds:['R'],result:'passed'}]}
 const p=workspaceData(m).product
 assert.equal(p.goals[0].baseline,0)
 assert.equal(p.goals[0].unit,'%')
 assert.equal(p.goals[0].method,'Audit bulanan')
 assert.equal(p.goals[0].description,'Baris yang cocok')
 assert.equal(p.goals[0].current??null,null)
 assert.equal(p.roles[0].description,'Menilai hasil')
 assert.equal(p.roles[0].access,'Boleh melihat rekap')
 assert.doesNotMatch(JSON.stringify(p),/private-value|@example|C:\/Users/)
 assert.equal(p.availability.permissions,'unavailable')
 assert.deepEqual(p.permissions,[])
})

test('Product reads optional explicit role-action decisions only, preserving denials and withholding conflicts',()=>{
 const model={id:'project',roles:[
  {id:'editor',permissions:[{action:'Ekspor',allowed:true},{action:'Sunting',allowed:true},
   {action:'Hapus',allowed:false,reason:'Harus ditinjau'},{action:'Publikasi',allowed:true},{action:'Publikasi',allowed:true}]},
  {id:'reader',permissions:[{action:'Baca',allowed:'yes'},{roleId:'editor',action:'Sunting',allowed:true}]},
  {id:'duplicate'},{id:'duplicate'}],permissions:[
   {roleId:'editor',action:'Sunting',allowed:false},
   {roleId:'reader',action:'Ekspor',allowed:false,actionId:'download',reason:'token=private-value'},
   {roleId:'duplicate',action:'Hapus',allowed:true},{roleId:'absent',action:'Ekspor',allowed:true}]}
 const before=JSON.stringify(model)
 const p=workspaceData(model).product
 assert.equal(p.availability.permissions,'partial')
 assert.deepEqual(p.permissions.map(r=>[r.roleId,r.action,r.allowed]),[
  ['reader','Ekspor',false],['editor','Ekspor',true],['editor','Hapus',false]])
 assert.equal(p.permissions[0].actionId,'download')
 assert.equal(p.permissions[0].reason,null)
 assert.equal(p.permissions[2].reason,'Harus ditinjau')
 assert.equal(JSON.stringify(model),before)
 assert.equal(workspaceData({roles:[{id:'R',permissions:[]}]}).product.availability.permissions,'empty')
 const explicit=workspaceData({roles:[{id:'R',permissions:[{actionId:'A',allowed:false}]}]}).product
 assert.equal(explicit.availability.permissions,'ready')
 assert.equal(explicit.permissions[0].allowed,false)
})

test('Product excludes raw bodies, external links, personal details and split settings',()=>{
 const m={description:'someone@example.invalid',problem:'token=hidden-value',scope:'C:/Users/private/brief.md',
  constraints:[{id:'K',key:'API_KEY',value:'hidden-value'}],roles:['Reader','someone@example.invalid'],
  decisions:[{id:'D',context:{log:'hidden-value'},history:[{status:'Accepted',log:'hidden-value'}]}],
  review:{domains:['Product'],groups:[[]],docs:[
   {key:'product',title:'Dokumen',url:'brief.html',sections:[{id:'a',label:'Tujuan',blocks:[{type:'text',text:'hidden-value'}]}]},
   {key:'product',title:'Lampiran',url:'https://private.invalid/brief.html'},{key:'delivery',url:'other.html'}]}}
 const {product:p}=workspaceData(m)
 assert.deepEqual(p.documents.map(d=>d.url),['brief.html',null])
 assert.equal(p.documents[0].sections[0].label,'Tujuan')
 assert.equal(p.availability.documents,'partial')
 assert.equal(p.constraints[0].value,null)
 assert.equal(p.roles.length,1)
 assert.doesNotMatch(JSON.stringify(p),/hidden-value|@example|private\.invalid|C:\/Users/)
})

test('Product retains all requirements and their exact ID order at scale',()=>{
 const requirements=Array.from({length:1200},(_,i)=>({id:'R-'+i,featureId:'F',text:'Nomor '+i}))
 const criteria=requirements.map((r,i)=>({id:'C-'+i,requirementId:r.id,text:'Syarat '+i}))
 const {product:p,features}=workspaceData({features:[{id:'F'}],requirements,criteria})
 assert.deepEqual(p.requirements.map(r=>r.id),features.items[0].requirementIds)
 assert.equal(p.requirements.length,requirements.length)
 assert.equal(p.criteria.length,criteria.length)
 assert.deepEqual(p.requirements.at(-1).criterionIds,['C-1199'])
})
