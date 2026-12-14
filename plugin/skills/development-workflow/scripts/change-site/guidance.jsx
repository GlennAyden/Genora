import {DomainHelp} from './domain-help.jsx'
import React,{useState} from 'react'
import {contracts} from './handoff.mjs'
// Keep the handoff keys and source values intact for existing projects and the CLI.
const fieldLabels=new Map(Object.entries({
 'Pisahkan rute App Router, komponen server, dan interaksi klien. Sesuaikan akar bila memakai Pages Router.':'Separate App Router routes, server components and client interactions. Adjust the root for Pages Router.',
 'Pisahkan widget bersama dari plugin dan platform channel. Uji setiap host yang dipakai.':'Keep shared widgets separate from plugins and platform channels. Test each host in use.',
 'Pisahkan komponen bersama, berkas khusus OS dan adapter modul native. Periksa resolusi Metro.':'Separate shared components, OS-specific files and native module adapters. Check Metro resolution.',
 'Cocokkan source set Gradle dengan modul Android. Pisahkan state Compose dari callback lifecycle.':'Match Gradle source sets to Android modules. Keep Compose state separate from lifecycle callbacks.',
 'Periksa keanggotaan target Xcode atau Swift Package dan isolasi state SwiftUI.':'Check Xcode target or Swift Package membership and isolate SwiftUI state.',
 'Pisahkan main, preload dan renderer. Batasi antarmuka IPC yang diekspos.':'Separate main, preload and renderer code. Limit exposed IPC interfaces.',
 'Pisahkan perintah Rust dari klien WebView dan tinjau kapabilitas tiap jendela.':'Separate Rust commands from the WebView client and review capabilities for each window.',
 'Tinjau referensi proyek, target framework dan adapter OS melalui solusi .NET.':'Review project references, target frameworks and OS adapters in the .NET solution.',
 'Tinjau batas paket, entry point dan dependensi opsional tiap platform.':'Review package boundaries, entry points and optional dependencies for each platform.',
 'Gunakan struktur dan alat yang ditetapkan paket pemilik. Periksa profil khusus secara manual.':'Follow the package structure and tools. Check custom profiles manually.',
 Dependensi:'Dependencies',Konfigurasi:'Configuration','Keputusan terbuka':'Open decisions',
 'Database dan penyimpanan':'Database and storage','Skema dan relasi':'Schema and relationships',
 'Integritas dan akses':'Integrity and access','Kueri dan indeks':'Queries and indexes',Migrasi:'Migration',
 'Pemulihan data':'Data recovery','Kualitas kode':'Code quality',Konvensi:'Conventions',
 'Perintah pemeriksaan':'Check commands','Cakupan dan risiko':'Coverage and risks','Bukti terakhir':'Latest evidence',
 'Build dan artefak':'Build and artifacts','Urutan rilis':'Release sequence','Uji setelah rilis':'Post-release tests',
 Operasional:'Operations','Kesehatan layanan':'Service health','Peringatan dan pemilik':'Alerts and owners',
 'Panduan pemulihan':'Recovery guide',Jenis:'Type','Handler UI':'UI handler',Layanan:'Service',Kontrak:'Contract',
 'Hak akses':'Access',Kegagalan:'Errors',Hasil:'Result','Rujukan bukti':'Evidence references',
 'Belum diputuskan':'Undecided','Batas modul':'Module boundaries','Pemakaian ulang':'Reuse',
 'Penanganan kegagalan':'Error handling','Pencatatan aman':'Safe logging',Keamanan:'Security',
 Kinerja:'Performance',Aksesibilitas:'Accessibility',Pemeliharaan:'Maintenance'
}))
export const fieldLabel=label=>fieldLabels.get(label)||label

function Topic({entry}){
 const [parts,set]=useState(null)
 async function load(e){
  if(!e.currentTarget.open||Array.isArray(parts))return
  try{
   const r=await fetch('assets/guide-'+entry.id+'.json')
   if(!r.ok)throw Error()
   set(await r.json())
  }catch{set(false)}
 }
 return <details className="spec" data-guide={entry.id} data-loading={parts===null} onToggle={load}><summary>{{product:'Product and requirements','ui-ux':'Interface and experience design',testing:'Testing strategy',deployment:'Planning and releases',operations:'Operations and recovery',frontend:'Frontend implementation',backend:'Backend and middleware',database:'Database and persistence',integration:'Integration from UI to storage',security:'Security and privacy','code-quality':'Code quality and maintenance'}[entry.id]||entry.title}</summary>
 <div className="practice"><small>Checklist · {entry.groups}</small>
 {parts===null?<p>Loading guide…</p>:parts===false?<p>Guide unavailable. Run node open.mjs guide {entry.id} from the generator folder.</p>:parts.map(s=><div key={s.heading}><h3>{s.heading}</h3><p>{s.body}</p></div>)}</div></details>
}
export function Guides({m,domain}){
 const items=m.guides?.filter(g=>g.domain===domain)
 return items?.length||m.schemaVersion===1?<article><h2>Implementation guides</h2><DomainHelp m={m} name={domain}/>{items?.map(g=><Topic entry={g} key={g.id}/>)}</article>:null
}
export function Values({data,names}){
 return <dl className="mapping">{Object.entries(names).filter(([k])=>data[k]).map(([k,title])=><div key={k}><dt>{fieldLabel(title)}</dt><dd>{data[k]}</dd></div>)}</dl>
}
export function Readiness({info}){
 return Object.entries(contracts).filter(([key])=>info.readiness[key]).map(([key,c])=>{
  const {data,missing}=info.readiness[key]
  return <details className="spec" key={key}><summary>{fieldLabel(c.title)} · {missing.length?missing.length+(missing.length===1?' unmapped field':' unmapped fields'):'Data complete, review the evidence'}</summary>
  <div className="practice"><Values data={data} names={c.items}/>
  {missing.length>0&&<p>Unmapped · {missing.map(k=>fieldLabel(c.items[k])).join(', ')}</p>}
  <a href={'studio.html?view='+c.domain}>Open {c.domain} →</a></div></details>
 })
}
