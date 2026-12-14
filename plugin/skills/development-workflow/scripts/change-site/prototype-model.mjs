import {previewURL} from './prototype-player.mjs'
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync,lstatSync} from 'node:fs'
import {basename,dirname,join} from 'node:path'

const hash=data=>createHash('sha256').update(data).digest('hex')
export const stamp=value=>hash(JSON.stringify(value))
export const hybrid=a=>a.approval?.workflow==='hybrid'||!!a.codePrototype
const safe=s=>typeof s==='string'&&/^[\w-]+$/.test(s)
const clean=s=>typeof s==='string'&&s.trim()&&s.length<=500
const same=(x,y)=>(x??null)===(y??null)
export const screenViews=a=>(a.views||[]).filter(v=>v.design)
export const identity=(a,v)=>({screenId:a.id,platformId:a.platformId,viewId:v.id,device:v.device,state:v.state,theme:v.theme,orientation:v.orientation,designRevision:v.designRevision})
export function runtime(m,a,p){
 const target=m.targets?.find(t=>t.id===a.platformId)
 if(a.platformId&&!target)throw Error('Target prototipe tidak ditemukan.')
 if(p.runtime==='web'){
  if(target&&target.platform!=='web')throw Error('Pratinjau web tidak mewakili runtime native.')
  if(!previewURL(p.url))
   throw Error('Gunakan alamat HTTP lokal tanpa kredensial, query atau fragmen.')
  return 'browser'
 }
 if(p.runtime!=='native'||p.url!=null||!clean(p.instructions)||target?.platform==='web')
  throw Error('Cantumkan petunjuk perangkat dan runtime yang sesuai.')
 return 'native'
}
// Only declared files are fingerprinted. Neither code nor commands are published or run.
export function sourceStamp(root,p,watch){
 const base=basename(root)==='.room'?dirname(root):root
 const files=[p.source,...p.files||[]]
 if(new Set(files).size!==files.length)throw Error('Berkas prototipe ganda.')
 return stamp(files.map(path=>{
  if(typeof path!=='string'||path.split('/').some(x=>!x||x.startsWith('.')||/[\\:*?"<>|\x00-\x1f]|[. ]$/.test(x)||/^(node_modules|secrets|credentials)$/i.test(x)))
   throw Error('Gunakan lokasi kode relatif di dalam proyek.')
  const full=join(base,path)
  if(realpathSync(full)!==full||!lstatSync(full).isFile())throw Error('Periksa lokasi kode prototipe.')
  const bytes=readFileSync(full)
  if(!bytes.length)throw Error('Berkas kode kosong.')
  watch?.add(full)
  return [path,hash(bytes)]
 }))
}
export function binding(p){
 const {approval,...fields}=p
 return stamp(fields)
}
export function checkVisual(a,read){
 if(a.options?.length||a.designStatus!=='Approved'||!a.approval?.at||!screenViews(a).length)throw Error('Pilih desain aktif dahulu.')
 for(const v of screenViews(a)){
  if(!safe(v.id)||!v.designRevision||hash(read(v.design))!==v.designRevision)throw Error('Periksa ID dan revisi desain aktif.')
 }
}
export function inspectPrototype(m,a,root,read,watch){
 const p=a.codePrototype
 if(!p)return {prototypeState:'missing',prototypeReason:'Buat satu prototipe dari desain terpilih.'}
 const stale=prototypeReason=>({prototypeState:'stale',prototypeReason})
 try{
  const kind=runtime(m,a,p)
  checkVisual(a,read)
  if(!safe(p.id)||!clean(p.revision)||p.visualAt!==a.approval.at||p.views.length!==screenViews(a).length)return stale('Pilihan visual atau cakupan layar berubah.')
  for(const v of screenViews(a)){
   const t=p.views.find(x=>x.viewId===v.id)
   if(!t||![t.width,t.height].every(n=>Number.isInteger(n)&&n>0)||t.captureKind!==kind||!Object.entries(identity(a,v)).every(([k,value])=>same(t[k],value))||
    (v.width&&v.width!==t.width)||(v.height&&v.height!==t.height))return stale('Variasi prototipe berbeda dari layar aktif.')
   if(!t.image.startsWith('assets/prototypes/')||hash(read(t.image))!==t.sha256)return stale('Tampilan prototipe telah berubah.')
  }
  const current=sourceStamp(root,p,watch)
  if(current!==p.codeHash)return {...stale('Kode berubah. Daftarkan revisi baru sebelum persetujuan berikutnya.'),current}
  if(!p.approval)return {prototypeState:'review',prototypeReason:'Tinjau interaksi dan semua variasi sebelum menyetujui.'}
  if(!clean(p.approval.reason)||!(Date.parse(p.approval.at)>=Date.parse(p.visualAt))||p.approval.fingerprint!==binding(p))
   return stale('Revisi berbeda dari keputusan yang disetujui.')
  return {prototypeState:'approved',prototypeReason:'Prototipe disetujui. Periksa izin dan lingkup sebelum implementasi.'}
 }catch(e){return stale(e.code?'Berkas prototipe tidak tersedia. Periksa revisi dan lokasi.':e.message)}
}
