import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {project} from './project.mjs'
import {validate} from './validate.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {persist,diff,lookup,replaceIndex} from './content-index.mjs'
import {reviewData,reviewState,pendingReview} from './review-state.mjs'
import {recommend} from './version.mjs'
import {digest} from './inventory.mjs'
import {tokens} from './context-lib.mjs'
const task={id:'T',name:'Test',status:'To do'}
const first={id:'S',name:'Home',featureIds:['F'],views:[{id:'V',device:'Mobile',state:'Default'}],actions:[{id:'A',to:'D',label:'Open'}]}
const second={id:'D',name:'Detail',parent:'S',featureIds:['F']}
const sample={schemaVersion:1,id:'PRJ',capabilities:['mobile','api'],screens:[first,second],features:[{id:'F',name:'Read'}],tasks:[task]}
for(const [label,input] of [
 ['empty capabilities allowed',sample],
 ['new project without screens',{...sample,capabilities:[],screens:[]}],
 ['legacy data',{screens:[first,second],tasks:[{...task,status:'Mapped'}]}]
])test(label,()=>assert.doesNotThrow(()=>validate(input)))
for(const [label,fields] of [
 ['unsupported version',{schemaVersion:9}],['invalid capability',{capabilities:['typo']}],
 ['duplicate ID',{tasks:[task,task]}],['dependency missing',{tasks:[{...task,depends:['U']}]}],
 ['dependency cycle',{tasks:[{...task,depends:['T']}]}],['no screen malformed task',{screens:[],tasks:['wrong']}],
 ['invalid date',{events:[{id:'Z',name:'x',at:'now',affectedIds:['S']}]}],
 ['missing evidence',{tasks:[{...task,status:'Done'}]}],
 ['incorrect role target',{screens:[{...first,roleIds:['F']},second]}],
 ['cycle',{screens:[{...first,parent:'D'},second]}],
 ['unknown view target',{screens:[{...first,actions:[{id:'A',label:'open',to:'D',targetState:'Typo'}]},second]}],
 ['duplicate device and state',{screens:[{...first,views:[...first.views,{...first.views[0],id:'V2'}]},second]}],
 ['hotspot overflow',{screens:[{...first,actions:[{...first.actions[0],hotspot:{x:90,y:5,width:20,height:5}}]},second]}],
 ['wrong flow start',{flows:[{id:'L',name:'read',startId:'D',actionIds:['A']}]}],
 ['wrong action owner',{bindings:[{id:'B',screenId:'D',actionId:'A',source:'a.ts'}]}],
 ['empty legacy proof',{schemaVersion:undefined,features:[],screens:[{...second,parent:undefined,status:'Done',evidence:' '}]}]
])test(label,()=>assert.throws(()=>validate({...sample,...fields})))
test('version recommendation respects open iterations and highest impact',()=>{
 for(const [phase,kinds,version] of [['open',['breaking'],'4.0.9'],['next',['none'],'4.0.9'],['next',['fix'],'4.0.10'],['next',['feature','fix'],'4.1.0'],['next',['feature','breaking'],'5.0.0']])
  assert.equal(recommend('4.0.9',phase,...kinds).recommended,version)
 assert.throws(()=>recommend('4.0','open','fix'))
})
test('review import retains the revision of old evidence',()=>{
 const data=reviewData({schema:1,project:'previous',revision:'old',checks:{A:{state:'Lulus',note:'tested'}}},{id:'new',legacyId:'previous'},new Set(['A']))
 assert.equal(reviewState(data.A,'new'),pendingReview)
 assert.equal(reviewState(data.A,'old'),'Lulus')
})
const block=(v,key='data')=>'\n~~~genora-'+key+'\n'+JSON.stringify(v)+'\n~~~\n'
function temp(t){
 const p=mkdtempSync(join(tmpdir(),'genora-content-test-'))
 t.after(()=>rmSync(p,{recursive:true,force:true}))
 const root=join(p,'.room')
 mkdirSync(root)
 return {root,p,put:(k,v)=>writeFileSync(join(root,k+'.md'),'# '+k+block(v))}
}
test('ownership and legacy markers',t=>{
 const {root,put}=temp(t)
 put('product',{tasks:[]})
 assert.throws(()=>project(root),/Pemilik/)
 writeFileSync(join(root,'product.md'),block({scope:'v0'}).replace('genora-','gramework-'))
 assert.equal(project(root).model.scope,'v0')
})
test('assets, updates, document identity, feature scope and idempotence',t=>{
 const {root,put}=temp(t)
 put('INDEX',{id:'P',schemaVersion:1,capabilities:['mobile']})
 put('product',{features:sample.features})
 const screens=structuredClone(sample.screens)
 screens[0].views[0].design='image.png'
 screens[0].docId='DOC-1'
 writeFileSync(join(root,'image.png'),'sample bytes')
 writeFileSync(join(root,'experience.md'),'---\ngenoraId: DOC-1\n---\n# Screens\n'+block(screens,'canvas'))
 const p=project(root),m=p.render(),i=inventory(p,m)
 assert.equal(derive(m,i).content.features[0].screens.length,2)
 assert.equal(lookup(i,'A').source,'experience.md')
 assert.equal(existsSync(join(root,'.genora')),false)
 assert.equal(persist(root,i,'P'),4)
 assert.equal(persist(root,i,'P'),0)
 writeFileSync(join(root,'image.png'),'new bytes')
 const next=inventory(p,p.render())
 assert.notEqual(i.revision,next.revision)
 assert.ok(diff(root,next).impacted.includes('S'))
 const file=join(root,'.genora','index.json')
 writeFileSync(file,'{}')
 assert.throws(()=>persist(root,next,'P'))
 assert.equal(readFileSync(file,'utf8'),'{}')
})
test('API with no canvas, linked code, environment and stale evidence',t=>{
 const {root,p,put}=temp(t)
 put('INDEX',{id:'P',schemaVersion:1,capabilities:['api']})
 put('product',{features:sample.features,requirements:[{id:'R',featureId:'F',text:'Read'}],criteria:[{id:'C',requirementId:'R',text:'One result'}]})
 put('engineering',{endpoints:[{id:'OP',name:'Read',method:'GET',kind:'api',path:'/read',source:'code.ts',featureIds:['F'],criterionIds:['C']}]})
 const cases=[{id:'TC',name:'Check',targetId:'OP',criterionIds:['C'],expected:'data'}]
 put('validation',{cases})
 writeFileSync(join(p,'code.ts'),'v1')
 writeFileSync(join(root,'result.txt'),'ok')
 const load=()=>{const x=project(root),m=x.render();return derive(m,inventory(x,m)).content}
 const {fingerprints,hasUI}=load()
 assert.equal(hasUI,false)
 const common={revision:'r1',environment:'test',at:'2026-12-13T01:02:03Z'}
 const evidence=[{...common,id:'E',targetId:'OP',ref:'result.txt',sha256:digest('ok'),fingerprint:fingerprints.OP}]
 const runs=[{...common,id:'U',caseId:'TC',result:'passed',evidenceIds:['E']}]
 put('validation',{cases,evidence,runs})
 assert.equal(load().features[0].verified,1)
 writeFileSync(join(root,'result.txt'),'edited')
 assert.deepEqual(load().staleEvidence,['E'])
 writeFileSync(join(root,'result.txt'),'ok')
 writeFileSync(join(p,'code.ts'),'v2')
 assert.deepEqual(load().staleEvidence,['E'])
 assert.equal(load().features[0].verified,0)
 put('validation',{cases,evidence,runs:[{...runs[0],environment:'prod'}]})
 assert.throws(load,/lingkungan/)
})
test('lookup scopes output to an individual feature',t=>{
 const {root,put}=temp(t)
 put('INDEX',{schemaVersion:1,id:'P',capabilities:['job']})
 put('product',{features:Array.from({length:100},(_,i)=>({id:'F'+i,name:'Feature '+i}))})
 const input=project(root),m=input.render(),inv=inventory(input,m)
 const scoped=tokens(JSON.stringify(lookup(inv,'F42'))),total=tokens(JSON.stringify(m))
 assert.ok(scoped<total)
 console.log('Scoped tokens '+scoped+' / '+total)
})

test('job, CLI, library and documentation do not need fake screens',t=>{
 const {root,put}=temp(t)
 for(const profile of ['job','cli','library','docs','data','static']){
  put('INDEX',{schemaVersion:1,id:'P',capabilities:[profile]})
  const projectInput=project(root),m=projectInput.render()
  assert.equal(derive(m,inventory(projectInput,m)).content.hasUI,false)
 }
})
test('broken cross-domain actions and legacy invalid task lists are rejected',t=>{
 const {root,put}=temp(t)
 put('delivery',{tasks:['not a record']})
 assert.throws(()=>project(root).render(),/tugas/)
 put('delivery',{tasks:[]})
 writeFileSync(join(root,'experience.md'),block([{id:'X',name:'X',actions:[{to:'X',kind:'typo',label:'Save'}]}],'canvas'))
 assert.throws(()=>project(root).render(),/Jenis aksi/)
})

test('prototype save retries a Windows index sharing violation without deleting the old revision',t=>{
 const {root}=temp(t),file=join(root,'revisions.json'),tmp=file+'.tmp'
 const prior=JSON.stringify({generatedBy:'genora-content-v1',revision:'a'})
 writeFileSync(file,prior)
 writeFileSync(tmp,'new')
 let calls=0
 replaceIndex(tmp,file,prior,(from,to)=>{
  assert.equal(readFileSync(to,'utf8'),prior)
  if(++calls===1)throw Object.assign(Error('busy'),{code:'EPERM'})
  renameSync(from,to)
 },'win32')
 assert.equal(calls,2)
 assert.equal(readFileSync(file,'utf8'),'new')
})
test('a conflicting external update during a sharing violation is preserved',t=>{
 const {root}=temp(t),file=join(root,'revisions.json')
 let calls=0
 const changed=JSON.stringify({generatedBy:'genora-content-v1',revision:'external'})
 assert.throws(()=>replaceIndex(file+'.tmp',file,null,()=>{
  calls++
  writeFileSync(file,changed)
  throw Object.assign(Error('busy'),{code:'EBUSY'})
 },'win32'),/diubah/)
 assert.equal(calls,1)
 assert.equal(readFileSync(file,'utf8'),changed)
})
