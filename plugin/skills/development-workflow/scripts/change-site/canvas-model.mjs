import {variantKey} from './platform-views.mjs'
export {variantLabel} from './platform-views.mjs'

// These are generated prototype diagnostics. Keep author notes and approval reasons verbatim.
const prototypeMessages=new Map([
 ['Buat satu prototipe dari desain terpilih.','Create one prototype from the selected design.'],
 ['Pilihan visual atau cakupan layar berubah.','The design selection or screen scope changed.'],
 ['Variasi prototipe berbeda dari layar aktif.','The prototype variants differ from the active screen.'],
 ['Tampilan prototipe telah berubah.','The prototype view changed.'],
 ['Kode berubah. Daftarkan revisi baru sebelum persetujuan berikutnya.','The code changed. Register a new revision before approving again.'],
 ['Tinjau interaksi dan semua variasi sebelum menyetujui.','Review interactions and all variants before approval.'],
 ['Revisi berbeda dari keputusan yang disetujui.','This revision differs from the approved version.'],
 ['Prototipe disetujui. Periksa izin dan lingkup sebelum implementasi.','Prototype approved. Check permissions and scope before implementation.'],
 ['Berkas prototipe tidak tersedia. Periksa revisi dan lokasi.','Prototype file unavailable. Check the revision and file path.'],
 ['Target prototipe tidak ditemukan.','Prototype target not found.'],
 ['Pratinjau web tidak mewakili runtime native.','A web preview cannot verify the native runtime.'],
 ['Gunakan alamat HTTP lokal tanpa kredensial, query atau fragmen.','Use a local HTTP address without credentials, query parameters or fragments.'],
 ['Cantumkan petunjuk perangkat dan runtime yang sesuai.','Provide instructions for the device and runtime.'],
 ['Berkas prototipe ganda.','Duplicate prototype file.'],
 ['Gunakan lokasi kode relatif di dalam proyek.','Use a relative path inside the project.'],
 ['Periksa lokasi kode prototipe.','Check the prototype source path.'],
 ['Berkas kode kosong.','The code file is empty.'],
 ['Pilih desain aktif dahulu.','Select the active design first.'],
 ['Periksa ID dan revisi desain aktif.','Check the ID and revision of the active design.']
])
export const prototypeMessage=text=>prototypeMessages.get(text)??text
export const unique = xs => [...new Set(xs.filter(Boolean))]
export const views = a => a.views || []
export const variants = (a,d,s) => views(a).filter(x=>x.device===d&&x.state===s)
export function photo(a,d,s,selected){
 const options=variants(a,d,s)
 if(selected&&typeof selected==='object')return options.find(x=>variantKey(x)===variantKey(selected))
 return (selected&&options.find(x=>x.id===selected))||options[0]
}
export const named = (rows,id) => rows?.find(x=>x.id===id)?.name || id
export const names = (rows,ids) => (ids||[]).map(id=>named(rows,id)).join(', ')
export const devices = a => unique([...views(a).map(x=>x.device),...(a.actions||[]).map(x=>x.device)])
const deviceActions=(a,d)=>(a.actions||[]).filter(t=>!t.device||t.device===d)
export function states(a,d){
 const device=views(a).filter(x=>x.device===d).map(x=>x.state)
 // States with actions but no picture must remain usable from the text controls.
 return unique([...device,...deviceActions(a,d).map(x=>x.state)])
}
export function initialState(a,d){
 const values=states(a,d)
 return values.find(x=>x.toLowerCase()==='default')||values[0]||'Default'
}
export const allowed = (screen,role) => !role || !screen.roles?.length || screen.roles.includes(role)
export function targets(list){
 return new Set(list.map(a=>a.id))
}
export function transitions(a,state,ids,flow,device){
 return deviceActions(a,device).filter(t=>ids.has(t.to)&&(!t.state||t.state===state)&&(!flow||flow.actionIds?.includes(t.id)))
}
export function visibleScreens(screens,role,flow){
 const scoped=screens.filter(a=>allowed(a,role))
 if(!flow)return scoped
 const include=new Set([flow.startId])
 const actions=new Set(flow.actionIds)
 for(const a of scoped)for(const t of a.actions||[])if(actions.has(t.id)){
  include.add(a.id)
  include.add(t.to)
 }
 return scoped.filter(a=>include.has(a.id))
}
export function specLink(docs,ref){
 if(!ref)return null
 const direct=docs.find(x=>x.id===ref||x.path===ref)
 if(direct)return direct.url
 const options=docs.filter(x=>x.file===ref)
 return options.length===1?options[0].url:null
}
