import Product from './product.jsx'
import React,{useState,useEffect} from 'react'
import {Guides} from './guidance.jsx'
import {Usage} from './usage.jsx'
const topics=[
 ['Tujuan, pengguna, dan fitur','Ringkasan'],
 ['Alur dan antarmuka','Sitemap','User flow','Wireflow','Peta layar','Prototipe','Desain','Katalog'],
 ['Arsitektur, data, dan API','Integrasi'],
 ['Rencana dan rilis','Tugas'],
 ['Pengujian dan bukti','Validasi'],
 ['Pemantauan dan pemulihan']
]
const prompts=[
 'Bantu aku merumuskan masalah, pengguna utama, tujuan terukur dan batas versi pertama. Tanyakan hal penting yang belum jelas sebelum menyusun Product.',
 'Petakan perjalanan pengguna, layar, layer, kondisi dan alur kembali berdasarkan kebutuhan yang disepakati. Perbarui Studio dari data proyek ini.',
 'Petakan arsitektur, frontend, backend, izin, kontrak API dan model data. Catat keputusan serta risiko integrasi.',
 'Susun milestone, urutan tugas, prasyarat, rencana rilis dan rollback.',
 'Susun skenario uji dari kriteria penerimaan. Pisahkan bukti yang tersedia dan yang belum diuji.',
 'Susun rencana operasi, pemantauan, penanganan insiden, pemulihan dan biaya layanan.'
]
const {domains,docs,groups,key,saved,revision}=JSON.parse(document.getElementById('data').textContent).review
const modes=['Overview','Usage','Perubahan','Dokumen',...domains,...topics.flatMap(t=>t.slice(1))]
function read(){
 const mode=new URLSearchParams(location.search).get('view')
 return modes.includes(mode)?mode:'Overview'
}

export function usePage(){
 const [mode,set]=useState(read)
 useEffect(()=>{document.title='Genora · '+(mode==='Usage'?'Penggunaan token':mode)},[mode])
 const [open,toggle]=useState(()=>innerWidth>900)
 useEffect(()=>{
 const change=()=>set(read())
 const size=matchMedia('(max-width:900px)')
 const resize=()=>toggle(!size.matches)
 size.addEventListener('change',resize)
 const escape=e=>{if(e.key==='Escape'&&innerWidth<=900)toggle(false)}
 window.addEventListener('popstate',change);window.addEventListener('keydown',escape)
 return ()=>{size.removeEventListener('change',resize);window.removeEventListener('popstate',change);window.removeEventListener('keydown',escape)}
 },[])
 function go(x){
 if(mode!==x)history.pushState(null,'',x==='Overview'?location.pathname:'?view='+encodeURIComponent(x))
 set(x);if(innerWidth<=900)toggle(false);window.scrollTo(0,0)
 }
 return {mode,go,open,toggle}
}
function owner(mode){return domains.findIndex((name,i)=>name===mode||topics[i].slice(1).includes(mode))}
function stats(){
 let data=saved,warning=''
 try{const raw=localStorage.getItem(key);if(raw)data=JSON.parse(raw)}catch{warning='Draf lokal tidak terbaca.'}
 if(data&&data.revision!==revision)warning='Catatan berasal dari revisi berbeda. Periksa kembali buktinya.'
 const results=groups.map(ids=>{
 const checks=ids.map(id=>data?.checks?.[id]).filter(x=>typeof x?.note==='string'&&x.note.trim())
 const passed=checks.filter(x=>x.state==='Lulus').length
 const total=ids.length-checks.filter(x=>x.state==='Tidak berlaku').length
 return {passed,total,checked:checks.length,issues:checks.filter(x=>x.state==='Perlu perbaikan')}
 })
 return {results,warning}
}
const domainDocs=i=>docs.filter(d=>d.key===domains[i].toLowerCase())
const review=i=>'review.html?domain='+domains[i]
export function Sidebar({mode,go,open,toggle,m}){
 const current=owner(mode)
 const [expanded,expand]=useState(current)
 useEffect(()=>expand(current),[mode])
 function button(label,target=label){return <button key={target} aria-current={mode===target?'page':undefined} onClick={()=>go(target)}>{label}</button>}
 return <><header className="bar"><button aria-label="Menu navigasi" aria-expanded={open} aria-controls="menu" onClick={()=>toggle(!open)}>☰</button><b>Genora <span>Studio</span></b><strong>{m.title}</strong><gw-nav active={mode==='Dokumen'?'Dokumen':mode==='Overview'?'Overview':['Sitemap','User flow','Wireflow'].includes(mode)?'Kanvas':''}/></header>
 {open&&<><button aria-label="Tutup menu" className="shade" onClick={()=>toggle(false)}/><nav id="menu">
 {button('Overview')}
 <small>DOMAIN</small>
 {domains.map((name,i)=><div key={name}><div className="domain"><button aria-current={mode===name?'page':undefined} onClick={()=>{expand(i);go(name)}}><span>0{i+1}</span>{name}</button><button aria-label={'Menu '+name} aria-expanded={expanded===i} onClick={()=>expand(expanded===i?-1:i)}>{expanded===i?'−':'+'}</button></div>
 {expanded===i&&<div className="sub">{topics[i].slice(1).map(x=>button(x==='Tugas'?'Roadmap dan tugas':x,x))}{domainDocs(i).map(d=><a key={d.url} href={d.url}>Buka {d.title} →</a>)}<a href={review(i)}>Checklist ↗</a></div>}</div>)}
 <small>RUANG KERJA</small>
 {button('Kanvas','Wireflow')}
 <a href="./review.html">Standar dan checklist →</a>
 {button('Perubahan')}{button('Dokumen')}
 {button('Penggunaan token','Usage')}<footer>Genora 4.0.4 · Lokal</footer></nav></>}</>
}
export function Home({mode,go,m,pick}){
 const {results,warning}=stats()
 const empty=!m.screens.length&&!m.docs.length
 const idx=domains.indexOf(mode)
 const tasks=m.tasks||[],history=m.history||[]
 const pending=m.screens.filter(x=>x.options?.length)
 const issues=results.flatMap(x=>x.issues)
 const completed=m.screens.filter(x=>x.status==='Done'&&x.evidence).length
 const [notice,N]=useState('')
 const changes=m.docs.filter(x=>x.change)
 const log=<>{history.slice().reverse().map((x,i)=><p key={i}>{x}</p>)}{changes.map(d=><p key={d.url}><a href={d.url}>{d.label}</a></p>)}{!history.length&&!changes.length&&<p>Belum ada perubahan tercatat.</p>}</>
 if(mode==='Usage')return <Usage m={m}/>
 if(mode==='Perubahan')return <section><h1>Perubahan dan riwayat</h1>{log}</section>
 if(mode==='Product')return <Product m={m} docs={domainDocs(idx)} go={go} checks={results[idx]} href={review(idx)} warning={warning} prompt={prompts[idx]}/>
 if(idx>=0)return <section className="home"><small>DOMAIN 0{idx+1}</small><h1>{mode}</h1><p>{topics[idx][0]}</p>
 <div className="links">{topics[idx].slice(1).map(x=><button key={x} onClick={()=>go(x)}>{x==='Tugas'?'Roadmap dan tugas':x} →</button>)}<a href={review(idx)}>Checklist {mode} ↗</a></div>
 {mode==='Operations'&&m.operations&&<p>{m.operations}</p>}<article><h2>Dokumen</h2>{domainDocs(idx).map(d=><p key={d.url}><a href={d.url}>Buka {d.title} →</a></p>)}{!domainDocs(idx).length&&<p>Belum ada dokumen {mode} dalam versi ini.</p>}</article>
 <Guides m={m} domain={mode}/><article><h2>Lanjutkan di Codex</h2><p>{prompts[idx]}</p><button onClick={async()=>{try{await navigator.clipboard.writeText(prompts[idx]);N('Tersalin')}catch{N('Pilih dan salin teks di atas.')}}}>Salin instruksi</button> <span role="status">{notice}</span></article></section>
 return <section className="home">
 <small>OVERVIEW</small><h1>{m.title}</h1>
 {m.scope&&<div className="scope">{m.scope}</div>}
 <p>{empty?'Mulai dengan menentukan tujuan proyek dan siapa yang akan menggunakannya.':m.description||'Tinjau dokumen, progres, dan hasil pemeriksaan proyek.'}</p>
 <div className="start"><div><b>{empty?'Mulai dari Product':m.stage||tasks.find(t=>t.status==='In progress')?.name||'Tinjau proyek'}</b><div>{empty?'Susun brief singkat di Codex, lalu perbarui Studio.':m.screens.length?'Lihat hubungan antarlayar dan statusnya.':'Peta layar belum tersedia.'}</div></div>
 <button onClick={()=>go(empty?'Product':m.screens.length?'Wireflow':'Dokumen')}>{empty?'Siapkan brief':m.screens.length?'Buka kanvas':'Buka dokumen'} →</button></div>
 {!empty&&<div className="numbers">{[['Layar selesai',m.screens.length?completed+' / '+m.screens.length:'—','Peta layar'],['Tugas selesai',tasks.length?tasks.filter(t=>t.status==='Done').length+' / '+tasks.length:'—','Tugas'],['Dokumen',m.docs.length||'—','Dokumen'],['Perlu perbaikan',issues.length||'—','Review']].map(([name,value,target])=><button key={name} onClick={()=>target==='Review'?location.assign('review.html?issues=1'):go(target)}>{name}<b>{value}</b></button>)}</div>}
 <div className="columns"><article><h2>Enam domain</h2><p>Progres berdasarkan checklist yang lulus.</p>{warning&&<p role="status">{warning}</p>}
 {domains.map((name,i)=>{
 const {passed,total,checked}=results[i]
 const records=domainDocs(i)
 return <button key={name} className="row" onClick={()=>go(name)}><span><b>{name}</b><small>{topics[i][0]}</small></span><span>{!total?'Tidak berlaku':checked?passed+' / '+total:records.length?'Lihat domain':'Belum ada dokumen'}　›</span>{passed>0&&<progress value={passed} max={total}/>}</button>})}</article>
 <div><article><h2>Perlu perhatian</h2>{pending.length>0&&<button onClick={()=>{pick(pending[0].id);go('Desain')}}>Pilihan desain · {pending.length} layar →</button>}
 {issues.length>0&&<p><a href="review.html?issues=1">{issues.length} temuan perlu perbaikan</a></p>}
 {m.drift?.length>0&&<p>{m.drift.length} sumber berubah sejak acuan.</p>}
 {!pending.length&&!issues.length&&!m.drift?.length&&<p>Belum ada keputusan atau temuan tercatat.</p>}</article>
 <article><h2>Validasi</h2><p>{m.lastValidation||'Belum ada ringkasan pengujian.'}</p><a href={review(4)}>Periksa checklist ↗</a></article>
 <article><h2>Perubahan terakhir</h2><p>{history.at(-1)||changes.at(-1)?.label||'Belum ada riwayat.'}</p><button onClick={()=>go('Perubahan')}>Lihat riwayat →</button></article></div></div></section>
}