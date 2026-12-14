import {readFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import {load,transaction,commitCanvas} from './selection.mjs'
import {assetPlan} from './selection-assets.mjs'
import {inventory} from './inventory.mjs'
import {local} from './studio.mjs'
import {stamp,runtime,checkVisual,sourceStamp,binding,identity,screenViews,inspectPrototype} from './prototype-model.mjs'

function scope(target,screenId){
 const input=load(target),m=input.model,a=m.screens.find(x=>x.id===screenId)
 if(!a)throw Error('Pilih satu ID layar.')
 const inv=inventory(input,input.render())
 const read=file=>readFileSync(local(input.root,file))
 checkVisual(a,read)
 return {a,m,input,inv,read,assets:assetPlan(input.root)}
}

function save(target,input,a,assets,expected,report=assets.finish(input.model)){
 const guard=next=>{
  const screen=next.model.screens.find(x=>x.id===a.id)
  const report=inspectPrototype(next.model,screen,next.root,file=>readFileSync(local(next.root,file)))
  if(report.prototypeState!==expected)throw Error(report.prototypeReason)
 }
 commitCanvas(target,input,transaction(input),assets,report,guard)
 return {saved:true,screenId:a.id,revision:a.codePrototype.revision,views:a.codePrototype.views.length}
}

// Register one runnable revision, without launching it or granting approval.
export function registerPrototype(target,{screenId,revision,source,files=[],url,native,views}){
 const {a,m,input,read,assets}=scope(target,screenId)
 if(!/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,119}$/.test(revision||'')||
    [a.codePrototype,...a.prototypeHistory||[]].some(p=>p?.revision===revision))
  throw Error('Gunakan revisi kode baru yang dapat ditelusuri.')
 if((url!==undefined)===(native!==undefined))throw Error('Pilih tepat satu runtime web atau native.')
 const p={id:'PRT-'+stamp([a.id,a.platformId,revision]).slice(0,20),revision,source,files,visualAt:a.approval.at,
  ...(url!==undefined?{runtime:'web',url}:{runtime:'native',instructions:native}),views:[]}
 const captureKind=runtime(m,a,p)
 p.codeHash=sourceStamp(input.root,p)
 const active=screenViews(a)
 if(!Array.isArray(views)||views.length!==active.length||new Set(views.map(x=>x.image)).size!==active.length)
  throw Error('Lampirkan satu PNG unik per variasi desain aktif.')
 for(const v of active){
  const image=views.find(x=>x.viewId===v.id)?.image
  if(typeof image!=='string'||!/^assets\/captures\/(?:[\w.-]+\/)*[\w.-]+\.png$/.test(image)||image===v.actual||image===v.design)
   throw Error('Gunakan PNG prototipe tersendiri di assets/captures untuk '+v.id)
  const shot=assets.promote(a,v,null,image,true)
  const {width,height}=PNG.sync.read(read(image))
  const info={...identity(a,v),captureKind,image:shot.design,assetId:shot.designAssetId,width,height}
  p.views.push(JSON.parse(JSON.stringify(info)))
 }
 const report=assets.finish(m)
 for(const t of p.views)t.sha256=report.promotions.find(x=>x.to===t.image).hash
 if(a.codePrototype)(a.prototypeHistory??=[]).push(a.codePrototype)
 a.codePrototype=p
 return save(target,input,a,assets,'review',report)
}

export function planPrototype(target,{screenId,reason}){
 if(typeof reason!=='string'||!reason.trim()||reason.length>500)throw Error('Tulis alasan persetujuan hingga 500 karakter.')
 const {a,input,inv,assets}=scope(target,screenId)
 const state=inv.prototypes.get(screenId),p=a.codePrototype
 if(!p||state?.prototypeState!=='review')throw Error(state?.prototypeReason||'Daftarkan prototipe dahulu.')
 const fingerprint=binding(p)
 const signature=stamp(['prototype',screenId,inv.revision,transaction(input).original,fingerprint,reason.trim()])
 return {preview:{screenId,revision:p.revision,views:p.views.length},signature,commit(){
  p.approval={at:new Date().toISOString(),reason:reason.trim(),fingerprint}
  return save(target,input,a,assets,'approved')
 }}
}
export function commitPrototype(target,payload,ticket){
 const plan=planPrototype(target,payload)
 if(!ticket||ticket!==plan.signature)throw Error('Pratinjau prototipe berubah. Tinjau kembali.')
 return plan.commit()
}
