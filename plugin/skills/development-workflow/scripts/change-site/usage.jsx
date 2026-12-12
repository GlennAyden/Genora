import React,{useState} from 'react'
const fmt=n=>Number.isFinite(n)?n.toLocaleString('id-ID'):'—'
export function Usage({m}){
 const {sources,tasks}=m.usage
 const [name,set]=useState(tasks[0]?.task||''),[filter,F]=useState('')
 const t=tasks.find(x=>x.task===name),a=t?.actual
 const shown=sources.filter(x=>!filter||x.domain===filter)
 const total=shown.reduce((n,x)=>n+x.tokens,0)
 const files=t?.files||[]
 return <section className="home usage">
 <small>CONTEXT & USAGE</small><h1>Penggunaan token</h1>
 <p>Estimasi teks memakai o200k_base. Membuka halaman ini tidak memanggil model AI.</p>
 <article><h2>Dokumen dan data layar</h2>
 <select aria-label="Domain sumber" value={filter} onChange={e=>F(e.target.value)}><option value="">Semua domain</option>{[...new Set(sources.map(x=>x.domain))].map(x=><option key={x}>{x}</option>)}</select>
 <p>{shown.length} sumber · {fmt(total)} token jika seluruh teks dibaca sekali.</p>
 {!sources.length&&<p>Belum ada sumber. Instruksi, pesan dan gambar tidak termasuk dalam estimasi ini.</p>}
 {shown.sort((x,y)=>y.tokens-x.tokens).map((x,i)=><div className="row" key={i}><span>{x.name}<small>{x.domain}</small></span><span>{fmt(x.tokens)} token</span><progress value={x.tokens} max={total||1}/></div>)}</article>
 <article><h2>Riwayat tugas lokal</h2>
 {!t?<p>Belum ada pengukuran. Jalankan context route dengan --task dan --remember, lalu buka ulang Studio untuk memuat riwayat baru di luar .room.</p>:<>
 <select aria-label="Tugas" value={name} onChange={e=>set(e.target.value)}>{tasks.map(x=><option key={x.task}>{x.task}</option>)}</select>
 <p>{t.date} · {t.delta?'Perubahan saja':'Pilihan sumber'}</p>
 {t.total!=null&&<><h3>{fmt(t.selected)} token keluaran dari {fmt(t.total)} token sumber</h3>
 <p>{t.total?'Pengurangan teks '+((1-t.selected/t.total)*100).toFixed(1)+'%':'Belum ada pembanding'} · {files.filter(f=>f.used).length} dibaca · {files.filter(f=>f.reused).length} dipakai ulang · {files.filter(f=>f.changed).length} baru atau berubah · {t.unresolved} rujukan perlu diperiksa</p>
 {files.some(f=>f.stale)&&<p role="alert">Sumber berubah sejak pengukuran. Periksa kembali kontrak dan bukti.</p>}
 {files.map(f=><div className="row" key={f.name}><span>{f.name}<small>{f.stale?'Periksa ulang':f.used?'Terpilih':f.reused?'Dipakai ulang':'Di luar pilihan'}</small></span><span>{fmt(f.selected)} / {fmt(f.total)}</span></div>)}
 <p>Prioritas pembacaan selektif berikutnya · {files.slice().sort((x,y)=>y.selected-x.selected)[0]?.name||'—'}. Periksa judul dan dependensi dahulu.</p></>}</>}</article>
 <article><h2>Pemakaian aktual</h2>
 {a?<><p>Selisih penghitung log · ordinal {a.from}–{a.to}</p><div className="numbers">{[['Input baru',a.input-a.cached],['Input cache',a.cached],['Output',a.output],['Total',a.input+a.output]].map(([x,n])=><div key={x}>{x}<b>{fmt(n)}</b></div>)}</div>
 <p>{a.quota?'Indikator mingguan akun '+a.quota.start+'% → '+a.quota.end+'%. Aktivitas lain bisa ikut terhitung.':'Kuota mingguan tidak tersedia.'}</p></>:<p>Belum ada telemetri untuk tugas ini. Impor agregat hanya dari rentang log yang diizinkan.</p>}
 <p>Pengurangan teks tidak sama dengan penghematan kuota akun.</p></article>
 </section>
}