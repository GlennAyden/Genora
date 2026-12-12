import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import './review.css'
const m=JSON.parse(document.querySelector('#model').textContent)
const {domains,standards,items}=m
const status=['Belum diperiksa','Sedang ditinjau','Lulus','Perlu perbaikan','Tidak berlaku']
const key='gw-review:'+m.id+':'+m.version
const lookup=new Set(items.map(i=>i.id))
function validate(raw){
 if(!raw||raw.schema!==1||raw.project!==m.id||!raw.checks||Array.isArray(raw.checks)||typeof raw.checks!=='object')throw Error('Format atau proyek berbeda')
 for(const [id,v] of Object.entries(raw.checks)){
  if(!lookup.has(id)||!v||!status.includes(v.state)||typeof v.note!=='string'||(status.indexOf(v.state)>=2&&!v.note.trim()))throw Error('Periksa status atau bukti '+id)
 }
 return raw.checks
}
let initial={},alert=''
try{
 const data=localStorage.getItem(key)
 if(data||m.saved){
 const imported=data?JSON.parse(data):m.saved
 initial=validate(imported)
 if(imported.revision!==m.version)alert='Bukti berasal dari revisi berbeda. Tinjau kembali sebelum rilis.'
}
}catch(e){alert='Data tidak dimuat. '+e.message}
function App(){
 const [checks,setChecks]=useState(initial),[domain,D]=useState(domains.find(d=>d===new URLSearchParams(location.search).get('domain'))||''),[standard,S]=useState(''),[group,G]=useState(''),[q,Q]=useState(''),[state,T]=useState(new URLSearchParams(location.search).has('issues')?'Perlu perbaikan':''),[msg,M]=useState(alert)
 const current=i=>checks[i.id]?.state||status[0]
 const count=(xs,k)=>xs.filter(i=>current(i)===status[k]).length
 const fraction=xs=>count(xs,2)+' / '+(xs.length-count(xs,4))
 const subset=items.filter(i=>(!domain||i.domain===domain)&&(!standard||i.standard===standard))
 const rows=subset.filter(i=>(!group||i.group===group)&&(!state||current(i)===state)&&[i.id,i.text,i.group,i.domain,i.standard].join(' ').toLowerCase().includes(q.toLowerCase().trim()))
 const wrap=checks=>({schema:1,project:m.id,revision:m.version,checks})
 function store(next){
  setChecks(next)
  try{localStorage.setItem(key,JSON.stringify(wrap(next)));M('Draf tersimpan di browser')}catch{M('Penyimpanan gagal. Ekspor JSON sebelum menutup tab.')}
 }
 function update(i,patch){
  const item={state:status[0],note:'',...checks[i.id],...patch}
  if(status.indexOf(item.state)>=2&&!item.note.trim()){
    if(patch.state){M('Isi bukti, temuan atau alasan sebelum menetapkan status.');return}
    item.state=status[1]
  }
  store({...checks,[i.id]:item})
 }
 function filter(d='',s=''){D(d);S(s);G('');T('');Q('')}
 function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(wrap(checks),null,2)],{type:'application/json'}))
  a.download='review.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 async function load(e){
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  try{
   const data=JSON.parse(await f.text()),values=validate(data)
   const stale=data.revision!==m.version
   if(!confirm('Ganti draf browser dengan '+Object.keys(values).length+' catatan? '+(stale?'Versi berbeda. Periksa kembali bukti lama.':'')))return
   store(values)
   if(stale)M('Impor dari versi berbeda. Tinjau kembali bukti sebelum rilis.')
  }catch(e){M('Impor ditolak. '+e.message)}
 }
 const docs=m.docs.filter(x=>x.key===domain.toLowerCase())
 return <><header className="bar"><b>Genora <span>Studio</span></b><strong>{m.title}</strong><gw-nav active="Review"/></header>
 <main className="audit"><div className="heading"><div><small>REVIEW PROYEK</small><h1>Domain dan standar</h1></div><div className="buttons"><button onClick={()=>document.querySelector('#file').click()}>Impor JSON</button><input id="file" type="file" accept=".json" hidden onChange={load}/><button className="export" onClick={download}>Ekspor draf ↓</button></div></div>
 <p>Pilih domain atau standar. Angka menunjukkan item lulus dibanding item yang berlaku. Modul khusus dapat ditandai tidak berlaku dengan alasan.</p>
 <div className="cards">{domains.map((d,i)=>{
 const xs=items.filter(x=>x.domain===d)
 return <button key={d} aria-pressed={domain===d} onClick={()=>filter(domain===d?'':d,standard)}><small>0{i+1}</small><b>{d}</b><progress value={count(xs,2)} max={xs.length-count(xs,4)||1}/><span>{fraction(xs)} lulus</span></button>
 })}</div>
 <h2 id="standar">Enam standar lintas domain</h2><div className="standards">{standards.map(s=><button key={s} aria-pressed={standard===s} onClick={()=>filter(domain,s===standard?'':s)}>{s} <strong>{fraction(items.filter(i=>i.standard===s))}</strong></button>)}</div>
 <section><div className="heading"><h2>{domain||'Semua domain'} · {rows.length} item</h2><button onClick={()=>filter()}>Hapus filter</button></div>
 {domain&&<p>{docs.length?docs.map(d=><a key={d.url} href={d.url}>Buka {d.title} →</a>):'Dokumen domain terpisah belum tersedia.'}</p>}
 <div className="tools"><input placeholder="Cari ID, topik atau pemeriksaan" aria-label="Cari item" value={q} onChange={e=>Q(e.target.value)}/><select aria-label="Kelompok" value={group} onChange={e=>G(e.target.value)}><option value="">Semua subkomponen</option>{[...new Set(subset.map(i=>i.group))].map(g=><option key={g}>{g}</option>)}</select><select aria-label="Filter status" value={state} onChange={e=>T(e.target.value)}><option value="">Semua status</option>{status.map(s=><option key={s}>{s}</option>)}</select></div>
 <div role="status">{msg||'Catatan bersifat lokal. Ekspor untuk menyimpan hasil bersama proyek.'}</div>
 {!rows.length&&<p>Tidak ada item yang cocok. Coba hapus filter.</p>}
 {rows.map(i=><article key={i.id}><div><small>{i.id}　 {i.domain} / {i.group}</small><h3>{i.text}</h3></div><div className="entry"><input aria-label={'Bukti '+i.id} placeholder="Bukti, temuan atau alasan" value={checks[i.id]?.note||''} onChange={e=>update(i,{note:e.target.value})}/><select aria-label={'Status '+i.id} value={current(i)} onChange={e=>update(i,{state:e.target.value})}>{status.map(s=><option key={s}>{s}</option>)}</select></div></article>)}
 </section></main></>
}
createRoot(document.getElementById('root')).render(<App/>)