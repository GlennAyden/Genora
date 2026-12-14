export const fields={backend:'Backend',database:'Database',dependencies:'Dependensi',config:'Konfigurasi',decisions:'Keputusan terbuka'}
export const contracts={
 persistence:{title:'Database dan penyimpanan',domain:'Engineering',items:{schema:'Skema dan relasi',constraints:'Integritas dan akses',queries:'Kueri dan indeks',migration:'Migrasi',restore:'Pemulihan data'}},
 quality:{title:'Kualitas kode',domain:'Validation',items:{conventions:'Konvensi',commands:'Perintah pemeriksaan',coverage:'Cakupan dan risiko',evidence:'Bukti terakhir'}},
 release:{title:'Deployment',domain:'Delivery',items:{target:'Target',build:'Build dan artefak',configuration:'Konfigurasi',pipeline:'Pipeline',sequence:'Urutan rilis',smoke:'Uji setelah rilis',rollback:'Rollback'}},
 recovery:{title:'Operasional',domain:'Operations',items:{health:'Kesehatan layanan',alerts:'Peringatan dan pemilik',runbook:'Panduan pemulihan'}}
}
export const labels={kind:'Jenis',handler:'Handler UI',api:'Endpoint',service:'Layanan',contract:'Kontrak',data:'Data',access:'Hak akses',errors:'Kegagalan',dependencies:'Dependensi',result:'Hasil',proof:'Rujukan bukti',pending:'Belum diputuskan'}
const known=v=>typeof v==='string'&&v.trim()&&!/^(belum|tbd|unknown|—|\?)/i.test(v.trim())
export function handoff(m,rows=m.screens){
 const architecture=m.architecture||{}
 const screens=rows.map(s=>{
  const operations=[...(s.actions||[]),...(s.operations||[])].map(a=>{
   const required=!known(a.kind)?['kind']:a.kind==='navigation'?['to']:a.kind==='local'?['handler','data','errors']:['handler','api','contract','data','access','errors']
   const missing=required.filter(k=>!known(a[k]))
   const details=Object.fromEntries(Object.keys(labels).filter(k=>typeof a[k]==='string').map(k=>[k,a[k]]))
   return {label:a.label,to:a.to,...details,missing}
  })
  return {id:s.id,name:s.name,route:s.route,source:s.source,requirement:s.requirement,operations}
 })
 const needsBackend=screens.some(s=>s.operations.some(a=>['api','mock','planned'].includes(a.kind)))
 const profile=m.capabilities||[]
 const hasStorage=!m.schemaVersion||profile.includes('database')||!!m.persistence||!!m.entities?.length
 const readiness=Object.fromEntries(Object.entries(contracts).filter(([k])=>k!=='persistence'||hasStorage).map(([k,c])=>{
  const data=m[k]||{}
  return [k,{data,missing:Object.keys(c.items).filter(prop=>!known(data[prop]))}]
 }))
 return {architecture,readiness,missing:(needsBackend||m.endpoints?.length)?['backend','database','dependencies'].filter(k=>(k!=='database'||hasStorage)&&!known(architecture[k])):[],screens}
}
