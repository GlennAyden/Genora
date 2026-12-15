import {prototypeMessage} from './canvas-model.mjs'
import {hybrid} from './prototype-model.mjs'
import {PNG} from 'pngjs'
import pixelmatch from 'pixelmatch'

export const stages=['Draft','Exploration','Awaiting Selection','Approved','Implementation','Implemented','Verified']
const hasDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))
const same=(a,b)=>(a??null)===(b??null)
const scoped=(item,a,v)=>same(item.platformId,a.platformId)&&(!a.platformId&&!item.device||item.device===v.device)
const valid=(m,e)=>e&&m.content?.evidenceState?.[e.id]==='Valid'
function prototypeApproved(a){
 const approval=a.codePrototype?.approval
 return a.prototypeState==='approved'&&!!a.codePrototype?.revision&&hasDate(approval?.at)&&
  hasDate(a.approval?.at)&&Date.parse(approval.at)>=Date.parse(a.approval.at)
}
function afterApproval(a,at){
 if(hybrid(a)&&(!prototypeApproved(a)||!(Date.parse(at)>Date.parse(a.codePrototype.approval.at))))return false
 return hasDate(at)&&hasDate(a.approval?.at)&&Date.parse(at)>=Date.parse(a.approval.at)
}
function implementationEvidence(m,a){
 if(a.status!=='Done'||!m.schemaVersion)return []
 return (m.evidence||[]).filter(e=>a.evidenceIds?.includes(e.id)&&e.targetId===a.id&&
  ['source','unit','integration','e2e'].includes(e.kind)&&valid(m,e)&&afterApproval(a,e.at)&&same(e.platformId,a.platformId))
}
function verified(m,a,v){
 if(!v.id||!implementationEvidence(m,a).some(e=>e.revision===v.captureMeta.revision))return false
 if(m.content.findings?.some(f=>f.state==='Open'&&f.blocking&&[a.id,v.id,...a.featureIds||[]].includes(f.targetId)&&
    (!f.platformId||f.platformId===a.platformId)&&(!f.device||f.device===v.device)))return false
 const cases=(m.cases||[]).filter(t=>t.kind==='visual'&&t.targetId===v.id)
 if(!cases.length)return false
 return cases.every(c=>{
  const rows=(m.content.environmentResults||[]).filter(r=>r.caseId===c.id&&r.required!==false)
  return rows.length>0&&rows.every(row=>{
   const run=m.runs?.find(r=>r.id===row.runId)
   if(row.result!=='passed'||!run||run.caseId!==c.id||run.result!=='passed'||!scoped(run,a,v)||
      run.revision!==v.captureMeta.revision||!(Date.parse(run.at)>=Date.parse(v.captured)))return false
   return run.evidenceIds?.some(id=>{
    const e=m.evidence.find(x=>x.id===id)
    return valid(m,e)&&e.kind==='visual'&&e.targetId===v.id&&e.revision===run.revision&&
     scoped(e,a,v)&&e.environment===run.environment&&Date.parse(e.at)>=Date.parse(v.captured)
   })
  })
 })
}

// This is a view over the current model and evidence, never another persisted workflow.
export function phase(m,a){
 if(a.options?.length){
  const complete=a.options.length===3&&['A','B','C'].every(id=>a.options.some(o=>o.id===id&&
   (o.image||o.views?.length&&o.views.every(v=>v.design))))
  return complete?'Awaiting Selection':'Exploration'
 }
 if(a.designStatus!=='Approved'||!a.views?.some(v=>v.design))return a.designStatus==='In Review'?'Exploration':'Draft'
 if(hybrid(a)&&!prototypeApproved(a))return 'Approved'
 if(implementationEvidence(m,a).length){
  const active=a.views.filter(v=>v.design)
  return active.every(v=>v.comparison?.verified)?'Verified':'Implemented'
 }
 return a.status==='In Progress'||a.status==='Blocked'?'Implementation':'Approved'
}

function difference(p,q,save){
 const {width,height}=p
 const diff=new PNG({width,height})
 const delta=pixelmatch(p.data,q.data,diff.data,width,height,{threshold:.1})
 return {delta,diff:save(PNG.sync.write(diff))}
}

// Bump the algorithm key for any change to thresholds, regions or image encoding.
function measure(p,q,left,right,{reuse,save}){
 const compute=write=>{
  const metrics={}
  pixelDiff(metrics,p,q,write)
  return metrics
 }
 return reuse?reuse(['pixel-v1',left,right,p.width,p.height],save,compute):compute(save)
}
function pixelDiff(v,p,q,save){
 const {width,height}=p
 v.pixelCount=width*height
 v.exact=0
 let l=width,t=height,r=0,b=0
 for(let i=0;i<p.data.length;i+=4)if(p.data.readUInt32LE(i)!==q.data.readUInt32LE(i)){
  v.exact++;const x=i/4%width,y=Math.floor(i/4/width)
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
 }
 if(v.exact){
  const x=Math.max(0,l-16),y=Math.max(0,t-16),w=Math.min(width,r+17)-x,h=Math.min(height,b+17)-y
  v.region={x,y,w,h}
  if(w*h<width*height*.85){
   const crop=new PNG({width:w,height:h})
   PNG.bitblt(q,crop,x,y,w,h,0,0)
   v.crop=save(PNG.sync.write(crop))
  }
 }
 Object.assign(v,difference(p,q,save),{size:width+' × '+height})
}

// Keep the design comparison available even when the prototype is absent or out of date.
function comparePrototype(a,v,identity,actual,right,io){
 const {read,hash}=io
 const result=(state,reason)=>({state,reason})
 const code=a.codePrototype,meta=v.captureMeta
 if(!prototypeApproved(a)){
  const stale=a.prototypeState==='stale'||code?.approval
  return result(stale?'stale':'missing',prototypeMessage(a.prototypeReason)||'No prototype approved for this design yet.')
 }
 if(Date.parse(v.captured)<Date.parse(code.approval.at))
  return result('stale','The implementation capture predates prototype approval.')
 if(!meta.prototypeRevision)return result('missing','The implementation capture is missing the prototype revision.')
 if(meta.prototypeRevision!==code.revision)return result('stale','The implementation capture references a different prototype revision.')
 const reference=code.views?.find(x=>x.viewId===v.id)
 if(!reference||!v.prototypeImage)return result('missing','No prototype image available for this variant.')
 const kind=code.runtime==='native'?'native':'browser'
 if(reference.captureKind!==kind||meta.captureKind!==kind)return result('incompatible','The capture source does not match the prototype runtime.')
 for(const [key,value] of Object.entries(identity)){
  if(!same(reference[key],value))return result('incompatible','Prototype mismatch in '+key+'.')
 }
 if(reference.designRevision!==v.designRevision)return result('stale','The prototype references a different design revision.')
 if(!/\.png$/i.test(v.prototypeImage))return result('incompatible','Prototype comparison requires a PNG image.')
 const bytes=read(v.prototypeImage)
 if(hash(bytes)!==reference.sha256)return result('stale','The prototype image changed after capture.')
 const frame=PNG.sync.read(bytes)
 if(frame.width!==reference.width||frame.height!==reference.height||frame.width!==actual.width||frame.height!==actual.height)
  return result('incompatible','The prototype and implementation dimensions differ.')
 const metrics=measure(frame,actual,reference.sha256,right,io)
 const {diff,...summary}=metrics
 v.prototypeDiff=diff
 return {state:'ready',reason:'This comparison uses the approved prototype revision.',...summary}
}

export function compareView(m,a,v,io){
 const {read,hash}=io
 const needsPrototype=hybrid(a)
 if(needsPrototype){
  delete v.prototypeDiff
  delete v.prototypeComparison
 }
 for(const key of ['pixelCount','crop','region','exact','diff','delta','warning','size','comparison'])delete v[key]
 const result=(state,reason,verified=false)=>{
  v.comparison={state,reason,verified}
  if(needsPrototype&&!v.prototypeComparison)v.prototypeComparison={state,reason}
  if(state!=='ready')v.warning=reason
  return v.comparison
 }
 if(!v.design||!v.actual)return result('missing',!v.design?'Design unavailable.':'Implementation capture unavailable.')
 if(![v.design,v.actual].every(f=>/\.png$/i.test(f)))return result('incompatible','Pixel comparison requires two PNG images.')
 const meta=v.captureMeta||{}
 const identity={screenId:a.id,platformId:a.platformId,viewId:v.id,device:v.device,state:v.state,theme:v.theme,orientation:v.orientation}
 const missing=[]
 for(const [key,value] of Object.entries(identity)){
  if(value!=null&&meta[key]==null){missing.push(key);continue}
  if(!same(meta[key],value))return result('incompatible','Capture mismatch in '+key+'.')
 }
 const target=m.targets?.find(x=>x.id===a.platformId)
 if(needsPrototype&&target){
  const expected=target.platform==='web'?'browser':'native'
  if(meta.captureKind!==expected)return result('incompatible','The capture source does not match the implementation platform.')
 }
 if(a.platformId&&meta.captureKind==='browser'&&target?.platform!=='web')
  return result('incompatible','A browser capture cannot verify a native screen.')
 if(a.approval?.at&&hasDate(v.captured)&&Date.parse(v.captured)<Date.parse(a.approval.at))
  return result('stale','The capture predates the latest design approval.')
 const design=read(v.design),actual=read(v.actual)
 const left=hash(design),right=hash(actual)
 if(v.designRevision&&left!==v.designRevision)return result('stale','The design changed after approval.')
 if(meta.designRevision&&meta.designRevision!==left)return result('stale','The capture references a previous design revision.')
 if(meta.sha256&&meta.sha256!==right)return result('stale','The capture file changed after recording.')
 const implemented=implementationEvidence(m,a)
 if(meta.revision&&implemented.length&&!implemented.some(e=>e.revision===meta.revision))
  return result('stale','The capture and implementation evidence reference different revisions.')
 const [p,q]=[design,actual].map(buf=>PNG.sync.read(buf))
 if(p.width!==q.width||p.height!==q.height)return result('incompatible','The PNG dimensions differ.')
 if((v.width&&p.width!==v.width)||(v.height&&p.height!==v.height))
  return result('incompatible','The PNG dimensions do not match this variant.')
 if(v.orientation&&p.width!==p.height&&((p.width>p.height)!==(v.orientation==='landscape')))
  return result('incompatible','The PNG orientation does not match this variant.')
 if(!hasDate(v.captured))missing.push('captured')
 if(!a.approval||!hasDate(a.approval.at)||a.designStatus!=='Approved')missing.push('approval')
 if(!v.designRevision||!meta.designRevision)missing.push('design revision')
 if(!meta.sha256)missing.push('capture hash')
 if(typeof meta.revision!=='string'||!meta.revision.trim())missing.push('code revision')
 Object.assign(v,measure(p,q,left,right,io))
 if(missing.length)return result('provisional','Provisional preview. Missing · '+missing.join(', ')+'.')
 if(needsPrototype){
  const review=comparePrototype(a,v,identity,q,right,io)
  v.prototypeComparison=review
  if(review.state!=='ready')return result(review.state,review.reason)
 }
 const confirmed=verified(m,a,v)
 if(confirmed)return result('ready','Visual checks passed for this revision and variant.',true)
 const outdated=m.cases?.some(c=>c.kind==='visual'&&c.targetId===v.id&&
  m.content?.environmentResults?.some(r=>r.caseId===c.id&&r.required!==false&&
   (r.result==='unverified'||r.runId&&m.runs?.some(run=>run.id===r.runId&&(run.revision!==meta.revision||Date.parse(run.at)<Date.parse(v.captured))))))
 return result('ready',outdated?'Previous evidence is outdated. Run the visual checks again.':
  'Pixel differences are available. Implementation evidence and visual checks are incomplete or have not passed.')
}

// Count independent facts per screen. Missing designs do not generate one issue per view.
// Legacy source notes survive staging as historical mapping. They can
// never override missing or outdated structured evidence for that screen.
export function historicalScreenSources(m){
 const structured=new Set((m.evidence||[]).filter(e=>e.kind==='source').map(e=>e.targetId))
 return new Set((m.screens||[]).filter(s=>!structured.has(s.id)&&(!m.schemaVersion||!s.evidenceIds?.length)&&typeof s.evidence==='string'&&s.evidence.trim()&&
  /\.(?:[cm]?[jt]sx?|vue|svelte|html?|dart|kt|swift|cs|py|rs)(?:#|:|$)/i.test(s.source||'')).map(s=>s.id))
}
export function screenEvidence(m){
 const screens=m.screens||[]
 const runs=new Map((m.runs||[]).map(r=>[r.id,r]))
 const targets=new Map((m.cases||[]).map(c=>[c.id,c.targetId]))
 const passed=new Set()
 for(const row of m.content?.environmentResults||[]){
  const run=runs.get(row.runId)
  if(row.result==='passed'&&run?.result==='passed'&&run.caseId===row.caseId&&
    ['browser','device','emulator','simulator'].includes(run.runtime)&&run.evidenceIds?.length&&
    run.evidenceIds.every(id=>m.content.evidenceState?.[id]==='Valid'))passed.add(targets.get(row.caseId))
 }
 const code=new Set((m.evidence||[]).filter(e=>e.kind==='source'&&valid(m,e)).map(e=>e.targetId))
 const historical=historicalScreenSources(m)
 const totals={screens:screens.length,sourceMapped:0,code:0,design:0,prototype:0,implemented:0,runtime:0,visual:0}
 for(const s of screens){
  const stage=phase(m,s)
  if(historical.has(s.id)||code.has(s.id)){
   totals.sourceMapped++
   if(s.status==='Done'&&(!m.schemaVersion||code.has(s.id)))totals.code++
  }
  if(stages.indexOf(stage)>=stages.indexOf('Approved'))totals.design++
  if(prototypeApproved(s))totals.prototype++
  if(stage==='Implemented'||stage==='Verified')totals.implemented++
  if(passed.has(s.id)||s.views?.some(v=>v.id&&passed.has(v.id)))totals.runtime++
  if(stage==='Verified')totals.visual++
 }
 return totals
}
