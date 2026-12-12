import React,{useState} from 'react'
import './product-summary.css'

const icons={
 screens:'M3 4h18v13H3z M8 21h8 M12 17v4',
 people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0 M16 4a3.5 3.5 0 0 1 0 7 M18 14a5 5 0 0 1 4 5v2',
 docs:'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h5',
 done:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7.5 12l3 3 6-6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
 map:'M9 3h6v5H9z M2 16h6v5H2z M16 16h6v5h-6z M12 8v4 M5 16v-4h14v4',
 arrow:'M5 12h14 M13 6l6 6-6 6',
 next:'M9 6l6 6-6 6'
}
function Icon({name}){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>
}
const statusOf=x=>x.status||'Perlu definisi'
const distinct=values=>[...new Set(values.filter(Boolean))]
function Metrics({screens,roles,docs}){
 const done=screens.filter(x=>x.status==='Done'&&x.evidence).length
 return <dl className="ps-metrics">
  {[['screens','Layar',screens.length],['people','Peran',roles.length],['docs','Dokumen',docs.length],['done','Selesai dengan bukti',done]].map(([icon,label,value])=>
   <div key={icon}><dt><span className={'ps-icon ps-'+icon}><Icon name={icon}/></span>{label}</dt>
    <dd>{value}{icon==='done'&&<small> / {screens.length}</small>}</dd></div>)}
 </dl>
}
function Filter({label,value,options,onChange}){
 return <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
  <option value="">Semua {label.toLowerCase()}</option>
  {options.map(option=><option key={option}>{option}</option>)}
 </select>
}
function Inventory({screens,roles,open}){
 const [query,setQuery]=useState('')
 const [role,setRole]=useState('')
 const [status,setStatus]=useState('')
 const needle=query.trim().toLowerCase()
 const rows=screens.filter(x=>
  (!role||!x.roles?.length||x.roles.includes(role))&&(!status||statusOf(x)===status)&&
  (!needle||[x.name,x.id,x.requirement,x.route,...(x.roles||[])].join(' ').toLowerCase().includes(needle)))
 const filtered=!!(needle||role||status)
 const reset=()=>{setQuery('');setRole('');setStatus('')}
 if(!screens.length)return <p className="ps-empty">Belum ada fitur yang dipetakan.</p>
 return <>
  <div className="ps-actions">
   <label className="ps-search"><Icon name="search"/><input type="search" aria-label="Cari fitur atau kriteria" placeholder="Cari fitur atau kriteria…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   {roles.length>0&&<Filter label="Peran" value={role} options={roles} onChange={setRole}/>}
   <Filter label="Status" value={status} options={distinct(screens.map(statusOf))} onChange={setStatus}/>
   {filtered&&<button className="ps-clear" onClick={reset}>Atur ulang</button>}
   <span role="status">{rows.length} dari {screens.length} fitur</span>
  </div>
  {!rows.length?<p className="ps-empty">Tidak ada fitur yang cocok. Ubah pencarian atau atur ulang filter.</p>:
  <div className="ps-list">
   <div className="ps-head" aria-hidden="true"><span>No.</span><span>Fitur</span><span>Peran</span><span>Kriteria penerimaan</span><span>Status</span></div>
   <ol>{rows.map((x,i)=><li key={x.id}>
    <button className="ps-item" onClick={()=>open(x.id)} title={'Buka Wireflow · '+x.name}>
     <span className="ps-index" aria-hidden="true">{String(i+1).padStart(2,'0')}</span>
     <strong>{x.name}</strong>
     <span className="ps-who">{x.roles?.length?x.roles.join(', '):'Semua peran'}</span>
     <span className="ps-criteria">{x.requirement||'Belum dicatat'}</span>
     <span className="ps-status" data-state={statusOf(x)}>{statusOf(x)}</span>
     <Icon name="arrow"/>
    </button>
   </li>)}</ol>
  </div>}
 </>
}
export default function ProductSummary({model,go,pick}){
 const [history,setHistory]=useState(false)
 const screens=model.screens
 const roles=distinct(screens.flatMap(x=>x.roles||[]))
 const decisions=screens.filter(x=>x.decision)
 const events=model.history||[]
 const open=id=>{pick(id);go('Wireflow')}
 return <section className="product-summary" aria-labelledby="ps-title">
  <div className="ps-path"><button onClick={()=>go('Product')}>Product</button><Icon name="next"/> Ringkasan</div>
  <div className="ps-intro">
   <div><h1 id="ps-title">{model.title}</h1>{model.description&&<p>{model.description}</p>}</div>
   {screens.length>0&&<button className="ps-map" onClick={()=>go('Sitemap')}><Icon name="map"/>Buka sitemap</button>}
  </div>
  <Metrics screens={screens} roles={roles} docs={model.docs}/>
  <div className="ps-switch" role="group" aria-label="Bagian ringkasan">
   <button aria-pressed={!history} onClick={()=>setHistory(false)}>Inventaris fitur <span>{screens.length}</span></button>
   <button aria-pressed={history} onClick={()=>setHistory(true)}>Keputusan dan riwayat <span>{decisions.length+events.length}</span></button>
  </div>
  <div hidden={history}><Inventory screens={screens} roles={roles} open={open}/></div>
  {history&&<div className="ps-log">
   {decisions.length>0&&<><h2>Keputusan</h2>{decisions.map(x=><div key={x.id}><strong>{x.name}</strong><p>{x.decision}</p></div>)}</>}
   {events.length>0&&<><h2>Riwayat</h2><ol>{events.map((x,i)=><li key={i}>{x}</li>)}</ol></>}
   {!events.length&&!decisions.length&&<p className="ps-empty">Belum ada keputusan atau riwayat yang dicatat.</p>}
  </div>}
 </section>
}
