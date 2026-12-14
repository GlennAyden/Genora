import {PNG} from 'pngjs'
import {basename,dirname,join} from 'node:path'
import {existsSync,readFileSync,realpathSync,readdirSync,statSync,lstatSync} from 'node:fs'
import {project,replace} from './project.mjs'
import {inventory,digest} from './inventory.mjs'
import {inspectIndex,persist} from './content-index.mjs'
import {assetPlan} from './selection-assets.mjs'
import {validate} from './validate.mjs'
import {variantKey} from './platform-views.mjs'

const read=file=>readFileSync(file,'utf8')
const ids=['A','B','C']
function verifyPicture(file){
 const bytes=readFileSync(file)
 if(/\.png$/i.test(file)){PNG.sync.read(bytes);return}
 if(/\.webp$/i.test(file)&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.length>=20)return
 if(/\.jpe?g$/i.test(file)&&bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217)return
 throw Error('Periksa format gambar yang dipilih.')
}
const valid=id=>typeof id==='string'&&/^[\w-]+$/.test(id)
export function load(target){
 const file=realpathSync(target)
 if(statSync(file).isDirectory())return project(file)
 if(!/\.json$/i.test(file))throw Error('Gunakan folder proyek atau berkas model JSON')
 return project(dirname(file),file,[])
}
export function optionsFor(target){
 return load(target).model.screens.filter(a=>a.options?.length)
}
export function transaction(input){
 if(input.hasCanvas)return input.prepareScreens()
 if(!input.legacy)throw Error('Kanvas tidak tersedia')
 const file=realpathSync(input.legacy),original=read(file)
 const raw=JSON.parse(original.replace(/^\uFEFF/,''))
 raw.screens=input.model.screens
 const next=(original.startsWith('\uFEFF')?'\uFEFF':'')+JSON.stringify(raw,null,2).replaceAll('\n',original.includes('\r\n')?'\r\n':'\n')+(original.endsWith('\n')?original.includes('\r\n')?'\r\n':'\n':'')
 return {file,original,next}
}
// Never delete when the source scope cannot be audited. Include notes and old project metadata.
function references(input,source,extras){
 const texts=[]
 const visit=dir=>{
  for(const f of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,f.name)
   if(f.isSymbolicLink()||/^(?:\.git|\.genora|\.env.*|secrets|credentials|node_modules|dist|build)$/i.test(f.name))continue
   if(f.isDirectory())visit(path)
   else if(f.isFile()&&/\.(md|mdx|txt|html|json|canvas|ya?ml|css|jsx?|tsx?)$/i.test(path)){
    if(path===source){if(input.hasCanvas)texts.push(input.outsideCanvas(path))}
    else texts.push(read(path))
   }
  }
 }
 visit(input.root)
 for(const extra of extras){
  const path=realpathSync(extra)
  if(statSync(path).isDirectory())visit(path)
  else texts.push(read(path))
 }
 return texts
}
function selectScreen(a,optionId,m,assets,reason){
 if(!Array.isArray(a.options)||a.options.length!==3||!ids.every(k=>a.options.some(o=>o.id===k)))throw Error(a.id+' · perlu opsi A/B/C')
 if(a.explorationId!==undefined&&!valid(a.explorationId))throw Error('ID eksplorasi tidak sah')
 const active=a.views??=[]
 const key=v=>m.targets?.length?variantKey(v):JSON.stringify([v.device,v.state])
 const selected=a.options.find(o=>o.id===optionId)
 const previous=active.filter(x=>x.design).map(({id,design,designAssetId,designRevision})=>({id,design,designAssetId,designRevision}))
 if(a.decision||a.approval||previous.length)(a.designHistory??=[]).push({decision:a.decision,approval:a.approval,designs:previous})
 const existing=new Map(active.map(v=>[key(v),v]))
 const alternatives=new Map()
 for(const o of a.options){
  const fallback=active.length===1?active[0]:{device:'Desktop',state:'Default'}
  const rows=o.views?.length?o.views:[{...fallback,design:o.image}]
  if(!rows.every(t=>t.device&&t.state&&t.design)||new Set(rows.map(key)).size!==rows.length)throw Error(a.id+' · variasi tidak lengkap atau ganda pada '+o.id)
  alternatives.set(o.id,rows)
  if(o!==selected)for(const src of new Set([o.image,...rows.map(x=>x.design)].filter(Boolean)))assets.discard(a,o,src)
 }
 const rows=alternatives.get(optionId)
 if(selected.image&&!rows.some(t=>t.design===selected.image))assets.discard(a,{...selected,managed:false},selected.image)
 if(a.explorationId){
  const expected=rows.map(key).sort().join('\n')
  for(const variants of alternatives.values())if(variants.map(key).sort().join('\n')!==expected)throw Error(a.id+' · peta variasi A/B/C berbeda')
  if(active.length&&active.some(v=>!rows.some(t=>key(t)===key(v))))throw Error(a.id+' · pilihan belum mencakup semua variasi layar')
 }
 for(const t of rows){
  let v=existing.get(key(t))
  if(!v){
   v=JSON.parse(JSON.stringify({device:t.device,state:t.state,orientation:t.orientation,theme:t.theme,width:t.width,height:t.height}))
   if(m.schemaVersion)v.id='VIEW-'+digest([a.id,key(t)]).slice(0,20)
   active.push(v)
  }
  Object.assign(v,assets.promote(a,v,selected,t.design))
 }
 a.views=active
 a.designStatus='Approved'
 a.decision='Dipilih '+optionId+(selected.name?' · '+selected.name:'')
 if(a.codePrototype){
  a.prototypeHistory??=[]
  a.prototypeHistory.push(a.codePrototype)
  delete a.codePrototype
 }
 a.approval={optionId,...(m.schemaVersion?{workflow:'hybrid'}:{}),...(a.explorationId?{explorationId:a.explorationId}:{}),...(selected.image?{source:selected.image}:{}),reason,at:new Date().toISOString()}
 delete a.options
 return {id:a.id,name:a.name,optionId,explorationId:a.explorationId}
}

export function planSelection(target,payload,extras=[]){
 const {choices,reason}=payload
 if(!Array.isArray(choices)||!choices.length||typeof reason!=='string'||!reason.trim()||reason.length>500)throw Error('Pilih layar dan isi alasan hingga 500 karakter')
 const input=load(target),m=input.model
 const initial=inventory(input,input.render())
 const assets=assetPlan(input.root)
 const idsUsed=new Set()
 let group
 const screens=choices.map(({screenId,optionId})=>{
  if(!valid(screenId)||!ids.includes(optionId)||idsUsed.has(screenId))throw Error('Layar ganda atau pilihan tidak valid')
  const a=m.screens.find(x=>x.id===screenId)
  if(!a?.options?.length)throw Error('Tidak ada alternatif aktif · '+screenId)
  group??=a.explorationId
  if(choices.length>1&&(!group||a.explorationId!==group))throw Error('Gunakan satu eksplorasi per konfirmasi')
  idsUsed.add(screenId)
  return selectScreen(a,optionId,m,assets,reason.trim())
 })
 const location=transaction(input)
 if(lstatSync(location.file).nlink!==1||realpathSync(location.file)!==location.file)throw Error('Sumber kanvas bersama atau tidak aman')
 const texts=references(input,location.file,extras)
 const {hash,...report}=assets.finish(m,texts)
 const revisions=new Map(report.promotions.map(x=>[x.to,x.hash]))
 for(const a of m.screens)if(idsUsed.has(a.id))for(const v of a.views)if(revisions.has(v.design))v.designRevision=revisions.get(v.design)
 validate(input.render(),initial.docs)
 const tx=transaction(input)
 const signature=digest([initial.revision,digest(tx.original),reason.trim(),screens,hash,report,texts.map(digest)])
 const preview={screens,...report}
 return {preview,signature,commit(){
  commitCanvas(target,input,tx,assets,report)
  let skipped=report.remove
  try{
   const final=load(target)
   const refs=references(final,tx.file,extras)
   const current=inventory(final,final.render())
   if(read(tx.file)===tx.next&&(!final.model.schemaVersion||inspectIndex(final.root,current).report.state==='Healthy'))skipped=assets.cleanup(final.model,refs)
  }catch{/* Retain unused files if the reference audit cannot be completed. */}
  return {saved:true,screens,skipped}
 }}
}
export function commitSelection(target,payload,expected,extras=[]){
 const current=planSelection(target,payload,extras)
 if(!expected||current.signature!==expected)throw Error('Pratinjau berubah. Tinjau ulang pilihan.')
 return current.commit()
}

// The canvas and derived index are committed together for both approval gates.
export function commitCanvas(target,input,tx,assets,report,guard){
 const m=input.model
 if(lstatSync(tx.file).nlink!==1||realpathSync(tx.file)!==tx.file)throw Error('Sumber kanvas bersama atau tidak aman')
  const checkIndex=m.schemaVersion&&basename(input.root)==='.room'&&input.hasCanvas
  if(checkIndex){
   const {report}=inspectIndex(input.root,inventory(input,input.render()),m.id)
   if(report.blocked)throw Error(report.issues.join(' · '))
  }
  let saved=false
  try{
   if(read(tx.file)!==tx.original)throw Error('Dokumen berubah')
   assets.stage()
   for(const {to} of report.promotions)verifyPicture(join(input.root,to))
   guard?.(input)
   inventory(input,input.render())
   assets.verify()
   replace(tx.file,tx.original,tx.next)
   saved=true
   const updated=load(target)
   guard?.(updated)
   const inv=inventory(updated,updated.render())
   if(read(tx.file)!==tx.next)throw Error('Kanvas berubah sebelum sinkronisasi')
   assets.verify()
   if(checkIndex)persist(input.root,inv,m.id)
  }catch(error){
   if(saved){
    try{replace(tx.file,tx.next,tx.original)}
    catch{throw Error('Kanvas juga berubah dari luar. Aset dipertahankan. Periksa sumber dan indeks.')}
   }
   assets.rollback()
   throw error
  }
}
