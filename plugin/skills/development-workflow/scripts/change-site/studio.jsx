import React,{useState,useMemo} from 'react'
import {Integration} from './guidance.jsx'
import {createRoot} from 'react-dom/client'
import {Home,Sidebar,usePage} from './home.jsx'
const Graph=React.lazy(()=>import('./graph.jsx'))
import '@xyflow/react/dist/style.css'

import './studio.css'
const m=JSON.parse(document.querySelector('#data').textContent)
const unique=x=>[...new Set(x.filter(Boolean))]
const views=a=>a.views||[]
const roles=unique(m.screens.flatMap(a=>a.roles||[]))
const keys=['Ringkasan','Sitemap','User flow','Wireflow','Peta layar','Prototipe','Desain','Katalog','Integrasi','Delivery','Validasi','Dokumen']
const photo=(a,d,s)=>views(a).find(x=>x.device===d&&x.state===s)
function Gallery({items}){
 return <div className="grid">{items.map((v,i)=><article key={i}><h3>{v.name}</h3>{v.image&&<a href={v.image} target="_blank" rel="noreferrer"><img loading="lazy" src={v.image} alt={v.name}/></a>}<p>{v.note}</p></article>)}</div>
}
function App(){
 const page=usePage(),{mode,go}=page
 const [role,R]=useState('Semua peran'),[d,D]=useState('Desktop'),[s,S]=useState('Default'),[id,I]=useState(m.screens[0]?.id),[q,Q]=useState('')
 const list=m.screens.filter(a=>role==='Semua peran'||!a.roles?.length||a.roles.includes(role))
 const a=list.find(x=>x.id===id)||list[0]||{},v=photo(a,d,s)||{}
 const actions=(a.actions||[]).filter(t=>list.some(x=>x.id===t.to)&&(!t.state||t.state===s))
 function pick(id){I(id);S('Default')}
 const matches=m.docs.filter(x=>(x.title+x.label+x.file).toLowerCase().includes(q.toLowerCase()))
 const graph=keys.slice(1,4).includes(mode)
 const select=(title,items,value,change)=><select aria-label={title} value={value} onChange={e=>change(e.target.value)}>{items.map(x=><option key={x}>{x}</option>)}</select>
 const links=<div className="links">{actions.map((t,i)=><button key={i} onClick={()=>pick(t.to)}>{t.label} →</button>)}</div>
 const detail=<aside><small>{a.id} / {a.status||'Perlu definisi'}</small><h2>{a.name}</h2><code>{a.route}</code><p>{a.goal}</p><small>{a.roles?.join(' · ')}</small><hr/><h3>Tindakan</h3>{actions.length===0&&<p>Tidak ada tindakan terpetakan.</p>}{links}<hr/><p>{a.requirement}</p><p>{a.components?.join(' · ')}</p><p>{a.evidence||'Belum ada bukti'}</p>{a.doc&&m.docs.some(x=>x.file===a.doc)&&<p><a href={m.docs.find(x=>x.file===a.doc).url}>Spesifikasi ↗</a></p>}<h3>Buka tampilan</h3>{['Prototipe','Desain','Integrasi','Validasi'].filter(x=>x!==mode).map(x=><button key={x} onClick={()=>go(x)}>{x} →</button>)}</aside>
 const needsScreen=graph||['Desain','Peta layar','Prototipe','Validasi'].includes(mode)
 const home=mode==='Usage'||mode==='Overview'||mode==='Perubahan'||m.review.domains.includes(mode)
 return <div className={page.open?'expanded':''}><Sidebar {...page} m={m}/><div className="workspace">
 {home?<Home key={mode} {...{mode,go,m,pick:(id)=>{R('Semua peran');pick(id)}}}/>:needsScreen&&!list.length?
 <section><h1>{mode}</h1><p>Belum ada layar yang dipetakan. Susun alur di Experience bersama Codex, lalu perbarui Studio.</p><button onClick={()=>go('Experience')}>Buka Experience →</button></section>:<>
 {needsScreen?<>
 <div className="tools"><h2>{mode}</h2>{select('Peran',['Semua peran',...roles],role,R)}
 <select aria-label="Layar" value={a.id} onChange={e=>pick(e.target.value)}>{list.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
 {select('Perangkat',unique(['Desktop','Tablet','Mobile',...views(a).map(x=>x.device)]),d,D)}
 {select('Kondisi',unique(['Default',...list.flatMap(x=>views(x).map(y=>y.state))]),s,S)}
 <button onClick={()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}>Layar penuh</button></div>
 </>:<div className="tools"><h2>{mode==='Tugas'?'Roadmap dan tugas':mode}</h2></div>}
 {graph?<main><React.Suspense fallback={<p>Memuat kanvas…</p>}><Graph {...{m,list,mode,d,s,role,select:I,active:a.id}}/></React.Suspense>{detail}</main>:<section>
 {mode==='Ringkasan'&&!list.length?<p>Belum ada fitur yang dipetakan.</p>:mode==='Ringkasan'&&<><h1>{m.title}</h1><p>{m.description}</p><div className="grid">{[['Layar',list.length],['Peran',roles.length],['Dokumen',m.docs.length],['Selesai sesuai catatan',list.filter(x=>x.status==='Done'&&x.evidence).length]].map(([k,n])=><article key={k}><small>{k}</small><h1>{n}</h1></article>)}</div><h2>Inventaris fitur</h2>{list.map(x=><p key={x.id}><button onClick={()=>{pick(x.id);go('Wireflow')}}>{x.name}</button> {x.requirement} · {x.status}</p>)}<h2>Keputusan dan riwayat</h2>{list.filter(x=>x.decision).map(x=><p key={x.id}>{x.name} · {x.decision}</p>)}{m.history?.map(x=><p key={x}>{x}</p>)}</>}
 {mode==='Peta layar'&&<>{list.map(x=><article key={x.id}><small>{x.id} · {x.roles?.join(' / ')}</small><h2>{x.name}</h2><p>{x.goal} · {x.route}</p><p>Layer → {x.layers?.join(' → ')||'Belum dipetakan'}</p><p>{x.actions?.map(t=>t.label+' → '+t.to).join(' · ')}</p>{!views(x).length&&<p>Belum ada kondisi</p>}<div className="links">{views(x).map((t,i)=><button key={i} onClick={()=>{I(x.id);D(t.device);S(t.state);go('Desain')}}>{t.device} · {t.state} · {t.design?'Desain':t.actual?'Capture':'Belum ada desain'}</button>)}</div></article>)}</>}
 {mode==='Prototipe'&&<div className="split"><article><small>Simulasi · {s} · {v.design?'Desain':v.actual?'Capture':'Belum tersedia'}</small>{v.design||v.actual?<img className="preview" src={v.design||v.actual}/>:<p>Preview belum tersedia untuk pilihan ini.</p>}{links}<button onClick={()=>pick(list[0].id)}>Mulai ulang</button></article>{detail}</div>}
 {mode==='Desain'&&<><h2>{a.name} · Alternatif</h2><Gallery items={(a.options||[]).map(o=>({...o,image:o.views?o.views.find(t=>t.device===d&&t.state===s)?.design:o.image}))}/><h3>{d} · {s}</h3><Gallery items={[{name:a.name,image:v.design||v.actual,note:v.design?"Desain":v.actual?"Capture":"Belum ada preview"}]}/><p>{a.decision||'Belum ada keputusan'}</p><h2>Keadaan layar</h2><Gallery items={views(a).map(t=>({name:t.device+' · '+t.state,image:t.design||t.actual,note:t.note}))}/></>}
 {mode==='Katalog'&&<>{!m.components?.length&&!m.tokens&&<p>Belum ada token atau komponen.</p>}<h2>Design tokens</h2><div className="grid">{Object.entries(m.tokens||{}).map(([k,x])=><article key={k}><b>{k}</b><p><i style={{backgroundColor:x}}/>{x}</p></article>)}</div><h2>Komponen</h2><Gallery items={m.components||[]}/></>}
 {mode==='Integrasi'&&<Integration m={m} list={list}/>}
 {mode==='Tugas'&&<>{!m.tasks?.length&&<p>Belum ada tugas.</p>}<h2>Roadmap dan dependensi</h2><div className="grid">{unique(m.tasks?.map(x=>x.status)||[]).map(k=><div key={k}><h3>{k}</h3>{m.tasks.filter(x=>x.status===k).map(t=><article key={t.id}><small>{t.id} · {t.milestone}</small><h3>{t.name}</h3>Prasyarat → {t.depends?.join(', ')||'—'}</article>)}</div>)}</div><h2>Riwayat rilis</h2>{m.docs.filter(x=>x.change).map(x=><p key={x.url}><a href={x.url}>{x.label}</a></p>)}{m.history?.map(x=><p key={x}>{x}</p>)}</>}
 {mode==='Validasi'&&<><h2>{a.name} · {s}</h2><p>{a.evidence||'Belum diverifikasi'} · {v.captured||'Tanpa waktu capture'}</p><p>{v.delta!=null?v.exact+' piksel berbeda (RGBA) · '+v.delta+' melampaui toleransi 0,1 · '+v.size:v.warning||'Perlu dua PNG berukuran sama'}</p><Gallery items={['before','design','actual','diff'].map((k,i)=>({name:['Sebelumnya','Acuan','Implementasi','Selisih'][i],image:v[k],note:v[k]?'':'Belum ada bukti'}))}/> {v.crop&&<details><summary>Area berubah · {v.region.w} × {v.region.h} px</summary><a href={v.crop} target="_blank" rel="noreferrer">Buka potongan aktual ↗</a></details>}<h2>Pengujian</h2><p>{a.requirement} · {a.source} · {a.status}</p>{a.tests?.map(x=><p key={x}>{x}</p>)}<h2>Perubahan sumber</h2>{Object.keys(m.baseline||{}).length?m.drift.join(', ')||'Hash terpantau sama':'Belum ada baseline'}</>}
 {mode==='Dokumen'&&<>{!m.docs.length&&<p>Belum ada dokumen proyek.</p>}<div className="library"><div className="library-head"><input type="search" aria-label="Cari judul" placeholder="Cari judul atau nama file…" value={q} onChange={e=>Q(e.target.value)}/>{m.docs.length>0&&<a className="primary" href="index.html">Buka indeks →</a>}</div>
 {m.docs.length>0&&!matches.length&&<p>Tidak ada dokumen yang cocok.</p>}
 {matches.map(x=><a className="doc-card" key={x.url} href={x.url}><span><b>{x.label}</b><small>{x.file}</small></span><strong>Baca →</strong></a>)}</div></>}
 </section>}</>}</div></div>
}
createRoot(document.querySelector('#root')).render(<App/>)