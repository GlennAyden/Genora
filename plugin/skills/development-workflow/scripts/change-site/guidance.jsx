import React,{useState} from 'react'
import {handoff,fields,labels,contracts} from './handoff.mjs'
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
 return <details className="spec" onToggle={load}><summary>{entry.title}</summary>
 <div className="practice"><small>Checklist · {entry.groups}</small>
 {parts===null?<p>Memuat panduan…</p>:parts===false?<p>Panduan belum tersedia. Jalankan node open.mjs guide {entry.id} dari folder generator.</p>:parts.map(s=><div key={s.heading}><h3>{s.heading}</h3><p>{s.body}</p></div>)}</div></details>
}
export function Guides({m,domain}){
 const items=m.guides?.filter(g=>g.domain===domain)
 return items?.length?<article><h2>Pedoman implementasi</h2>{items.map(g=><Topic entry={g} key={g.id}/>)}</article>:null
}
function Values({data,names}){
 return <dl className="mapping">{Object.entries(names).filter(([k])=>data[k]).map(([k,title])=><div key={k}><dt>{title}</dt><dd>{data[k]}</dd></div>)}</dl>
}
function Readiness({info}){
 return Object.entries(contracts).map(([key,c])=>{
  const {data,missing}=info.readiness[key]
  return <details className="spec" key={key}><summary>{c.title} · {missing.length?missing.length+' bagian belum dipetakan':'Data terisi, periksa bukti'}</summary>
  <div className="practice"><Values data={data} names={c.items}/>
  {missing.length>0&&<p>Belum dipetakan · {missing.map(k=>c.items[k]).join(', ')}</p>}
  <a href={'studio.html?view='+c.domain}>Buka {c.domain} →</a></div></details>
 })
}
export function Integration({m,list}){
 const info=handoff(m,list)
 const gap=(xs,names)=>xs.length?<p className="gap">Belum dipetakan · {xs.map(k=>names[k]||k).join(', ')}</p>:null
 return <><article><h2>Serah terima frontend</h2><p>Peta ini mengikuti dokumen proyek. Periksa kode dan bukti sebelum menyimpulkan integrasi sudah berjalan.</p>
 <Values data={info.architecture} names={fields}/>{gap(info.missing,fields)}
 <Readiness info={info}/><div className="links"><a href="studio.html?view=Engineering">Pedoman Engineering →</a><a href="review.html?domain=Engineering">Review Engineering →</a></div></article>
 {info.screens.map(x=><article key={x.id}><small>{x.id} · {x.requirement}</small><h2>{x.name}</h2><code>{x.route||'Rute belum dipetakan'} · {x.source||'Sumber belum dipetakan'}</code>
 {!x.operations.length&&<p>Belum ada tindakan tercatat.</p>}
 {x.operations.map((a,i)=><div className="operation" key={i}><h3>{a.label}{a.to?' → '+(m.screens.find(y=>y.id===a.to)?.name||a.to):''}</h3>
 <Values data={a} names={labels}/>{gap(a.missing,labels)}</div>)}</article>)}</>
}
