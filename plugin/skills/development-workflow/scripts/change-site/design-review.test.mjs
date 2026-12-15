import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {PNG} from 'pngjs'
import {compareView,phase,stages,screenEvidence} from './design-review.mjs'

const hash=b=>createHash('sha256').update(b).digest('hex')
function png(width=50,height=50,changed=false){
 const frame=new PNG({width,height})
 frame.data.fill(255)
 if(changed)frame.data[0]=0
 return PNG.sync.write(frame)
}
const design=png(),actual=png(50,50,true)
function sample(){
 const common={revision:'source-v1',platformId:'TGT-WEB',device:'Mobile',environment:'local',at:'2026-12-13T11:00:00Z'}
 const captureMeta={screenId:'SCR-1',platformId:common.platformId,viewId:'VIEW-1',device:'Mobile',state:'Default',theme:'light',orientation:'portrait',
  designRevision:hash(design),sha256:hash(actual),revision:common.revision,captureKind:'browser'}
 const v={id:'VIEW-1',device:'Mobile',state:'Default',theme:'light',orientation:'portrait',design:'design.png',actual:'actual.png',
  designRevision:hash(design),captureMeta,captured:'2026-12-13T10:00:00Z'}
 const a={id:'SCR-1',platformId:'TGT-WEB',designStatus:'Approved',approval:{at:'2026-12-13T09:00:00Z'},status:'Done',views:[v],evidenceIds:['EVD-1']}
 const m={schemaVersion:1,targets:[{id:'TGT-WEB',platform:'web'}],
  evidence:[{...common,id:'EVD-1',targetId:a.id,kind:'source'},{...common,id:'EVD-2',targetId:v.id,kind:'visual'}],
  cases:[{id:'TC-1',kind:'visual',targetId:v.id}],runs:[{...common,id:'RUN-1',caseId:'TC-1',evidenceIds:['EVD-2'],result:'passed'}],
  content:{evidenceState:{'EVD-1':'Valid','EVD-2':'Valid'},environmentResults:[{caseId:'TC-1',runId:'RUN-1',result:'passed',required:true}]}}
 const files={'design.png':design,'actual.png':actual}
 const compare=()=>compareView(m,a,v,{read:file=>files[file],save:img=>hash(img)+'.png',hash})
 return {m,a,v,files,compare}
}
test('mapped source counts screens once without promoting imported code or tests to completed work',()=>{
 const evidence=[
  ['E1','SCR-A','source','Valid'],['E2','SCR-A','source','Valid'],
  ['E3','SCR-B','source','Outdated'],['E4','SCR-C','source','Missing'],
  ['E5','TC-1','source','Valid'],['E6','SCR-D','visual','Valid']
 ]
 const m={schemaVersion:1,screens:[{id:'SCR-A'},...['SCR-B','SCR-C','SCR-D'].map(id=>({id,status:'Done',source:'file.ts',route:'/page'}))],
  evidence:evidence.map(([id,targetId,kind])=>({id,targetId,kind})),
  content:{evidenceState:Object.fromEntries(evidence.map(([id,,,state])=>[id,state]))}}
 const expected={screens:4,sourceMapped:1,code:0,design:0,prototype:0,implemented:0,runtime:0,visual:0}
 assert.deepEqual(screenEvidence(m),expected)
 m.screens[0].status='Done'
 assert.deepEqual(screenEvidence(m),{...expected,code:1})
})
test('stage comes from current design, code and visual evidence independently',()=>{
 const {m,a,v,compare}=sample()
 const journey=[]
 journey.push(phase(m,{}),phase(m,{options:[{id:'A'}]}))
 journey.push(phase(m,{options:['A','B','C'].map(id=>({id,image:id+'.png'}))}))
 journey.push(phase(m,{...a,status:'Planned'}),phase(m,{...a,status:'In Progress'}),phase(m,a))
 assert.ok(compare().verified)
 assert.equal(v.exact,1)
 assert.ok(v.crop&&v.diff&&v.region)
 journey.push(phase(m,a))
 assert.deepEqual(journey,stages)
 m.content.evidenceState['EVD-1']='Outdated'
 assert.equal(compare().verified,false)
 assert.equal(phase(m,a),'Approved')
})
test('every capture identity field must match and stale results are cleared',()=>{
 for(const key of ['screenId','platformId','viewId','device','state','theme','orientation']){
  const {v,compare}=sample()
  compare()
  v.captureMeta[key]='other'
  assert.equal(compare().state,'incompatible',key)
  assert.equal(v.diff,undefined)
  assert.equal(v.crop,undefined)
  assert.equal(v.exact,undefined)
 }
})
test('compare detects dimensions, timestamps, source revision and file replacements',()=>{
 const {v,files,compare}=sample()
 files['actual.png']=png(55,50)
 assert.equal(compare().state,'stale')
 v.captureMeta.sha256=hash(files['actual.png'])
 assert.equal(compare().state,'incompatible')
 for(const change of [
  f=>{f.v.captureMeta.revision='old'},f=>{f.v.captured='2026-12-13T01:00:00Z'},
  f=>{f.files['design.png']=actual},f=>{f.v.captureMeta.designRevision='old'}
 ]){
  const f=sample()
  change(f)
  assert.equal(f.compare().state,'stale')
  assert.equal(f.v.diff,undefined)
 }
})
test('a legacy comparison is provisional, never a decision or proof of compliance',()=>{
 const {m,a,v,compare}=sample()
 delete a.approval;delete a.designStatus;delete v.captureMeta;delete v.designRevision
 assert.equal(compare().state,'provisional')
 assert.ok(v.diff)
 assert.equal(phase(m,a),'Draft')
 delete v.actual
 assert.equal(compare().state,'missing')
 assert.equal(v.diff,undefined)
})
test('matching pixels alone cannot certify a screen',()=>{
 for(const adjust of [
  f=>{f.m.content.environmentResults[0].result='failed'},
  f=>{f.m.content.evidenceState['EVD-2']='Outdated'},
  f=>{f.m.runs[0].device='Desktop'},
  f=>{f.m.evidence[1].platformId='TGT-ANDROID'},
  f=>{f.m.runs[0].at='2026-12-13T07:00:00Z'},
  f=>{f.m.content.findings=[{state:'Open',blocking:true,targetId:f.v.id}]}
 ]){
  const f=sample()
  f.files['actual.png']=design
  f.v.captureMeta.sha256=hash(design)
  adjust(f)
  assert.equal(f.compare().verified,false)
  assert.equal(f.v.exact,0)
  assert.equal(phase(f.m,f.a),'Implemented')
 }
})

function hybridSample(){
 const f=sample()
 const {v,a,files}=f
 a.approval.workflow='hybrid'
 a.prototypeState='approved'
 v.prototypeImage='prototype.png'
 files[v.prototypeImage]=actual
 const {screenId,platformId,viewId,device,state,theme,orientation,designRevision,captureKind}=v.captureMeta
 const reference={screenId,platformId,viewId,device,state,theme,orientation,designRevision,captureKind,
  image:v.prototypeImage,sha256:hash(actual),width:50,height:50}
 a.codePrototype={id:'PT-1',revision:'preview-v1',source:'src/preview.tsx',runtime:'web',views:[reference],
  approval:{at:'2026-12-13T09:30:00Z',reason:'Alur sesuai'}}
 v.captureMeta.prototypeRevision=a.codePrototype.revision
 return {...f,reference}
}

test('hybrid approval uses separate visual and prototype comparisons',()=>{
 const {m,a,v,compare}=hybridSample()
 assert.ok(compare().verified)
 assert.equal(v.prototypeComparison.state,'ready')
 assert.equal(v.prototypeComparison.delta,0)
 assert.equal(v.prototypeComparison.pixelCount,2500)
 assert.equal(v.prototypeComparison.exact,0)
 assert.equal(v.pixelCount,2500)
 assert.ok(v.region)
 assert.equal(v.exact,1)
 assert.ok(v.prototypeDiff&&v.diff&&v.prototypeDiff!==v.diff)
 assert.equal(phase(m,a),'Verified')
 m.content.environmentResults[0].result='failed'
 assert.equal(compare().verified,false)
 assert.equal(phase(m,a),'Implemented')
 m.evidence[0].at='2026-12-13T09:10:00Z'
 assert.equal(compare().verified,false)
 assert.equal(phase(m,a),'Approved')
})

test('new visual approval alone or stale prototype cannot promote existing code evidence',()=>{
 for(const amend of [
  f=>{delete f.a.codePrototype},
  f=>{delete f.a.codePrototype.approval;f.a.prototypeState='review'},
  f=>{f.a.prototypeState='stale'},
  f=>{f.a.codePrototype.approval.at='2026-12-13T08:00:00Z'}
 ]){
  const f=hybridSample()
  f.compare()
  amend(f)
  assert.equal(f.compare().verified,false)
  assert.equal(f.v.prototypeDiff,undefined)
  assert.equal(phase(f.m,f.a),'Approved')
 }
})

test('prototype comparison rejects stale, missing and incompatible references independently',()=>{
 for(const [state,amend] of [
  ['missing',f=>{delete f.v.captureMeta.prototypeRevision}],
  ['missing',f=>{delete f.v.prototypeImage}],
  ['stale',f=>{f.files['prototype.png']=design}],
  ['stale',f=>{f.v.captureMeta.prototypeRevision='preview-old'}],
  ['stale',f=>{f.v.captured='2026-12-13T09:15:00Z'}],
  ['stale',f=>{f.reference.designRevision='old'}],
  ['incompatible',f=>{f.reference.width=51}],
  ['incompatible',f=>{f.reference.theme='dark'}],
  ['incompatible',f=>{f.reference.platformId='TGT-ANDROID'}],
  ['incompatible',f=>{f.reference.device='Desktop'}]
 ]){
  const f=hybridSample()
  f.compare()
  amend(f)
  assert.equal(f.compare().verified,false)
  assert.equal(f.v.prototypeComparison.state,state)
  assert.equal(f.v.prototypeDiff,undefined)
  assert.ok(f.v.diff)
 }
})

test('native prototype and implementation each require independent native captures',()=>{
 const {m,a,v,compare,reference}=hybridSample()
 m.targets[0].platform='android'
 a.codePrototype.runtime='native'
 assert.equal(compare().state,'incompatible')
 assert.equal(v.diff,undefined)
 v.captureMeta.captureKind='native'
 assert.equal(compare().state,'incompatible')
 reference.captureKind='native'
 assert.ok(compare().verified)
 delete v.captureMeta.captureKind
 assert.equal(compare().state,'incompatible')
 assert.equal(v.prototypeDiff,undefined)
})

import {pixelCache} from './pixel-cache.mjs'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
test('reuse only derived pixel bytes, always re-evaluate evidence and recover from damaged files',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-pixel-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const {m,a,v,files}=sample()
 let previous,signature
 function build(name){
  const out=join(root,name)
  mkdirSync(join(out,'assets'),{recursive:true})
  const cache=pixelCache(out,previous,signature)
  const save=bytes=>{
   const url='assets/'+hash(bytes).slice(0,24)+'.png'
   writeFileSync(join(out,url),bytes)
   return url
  }
  compareView(m,a,v,{read:x=>files[x],hash,save,reuse:cache.reuse})
  signature=cache.finish()
  previous=out
  return JSON.parse(readFileSync(join(out,'live-pixels.json'))).hits
 }
 assert.equal(build('cold'),0)
 assert.ok(v.comparison.verified)
 const diff=v.diff
 m.content.evidenceState['EVD-2']='Stale'
 assert.equal(build('warm'),1)
 assert.equal(v.diff,diff)
 assert.equal(v.comparison.verified,false)
 writeFileSync(join(previous,diff),'damaged')
 assert.equal(build('damaged'),0)
 files['actual.png']=design
 v.captureMeta.sha256=hash(design)
 assert.equal(build('changed'),0)
 assert.equal(v.exact,0)
 signature='invalid'
 assert.equal(build('untrusted'),0)
})

test('historical screen references survive conversion without overriding stale proof or verifying implementation',()=>{
 const legacy={evidence:'earlier source note',source:'src/router.tsx#Show',status:'Done'}
 const m={schemaVersion:1,screens:[{id:'A',...legacy},{id:'B',...legacy},{id:'C',...legacy,evidenceIds:['unavailable']}],
  evidence:[{id:'E',kind:'source',targetId:'B'}],content:{evidenceState:{E:'Outdated'}}}
 const result=screenEvidence(m)
 assert.equal(result.sourceMapped,1)
 assert.equal(result.code,0)
 assert.equal(result.runtime,0)
 assert.equal(result.visual,0)
})
