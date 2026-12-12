import React,{useState} from 'react'
import {Guides} from './guidance.jsx'
import './product.css'

const paths={
 book:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
 check:'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6',
 arrow:'M5 12h14 M13 6l6 6-6 6',
 open:'M14 4h6v6 M20 4L10 14 M10 5H4v15h15v-6',
 copy:'M9 9h12v12H9z M15 6V3H3v12h3',
 terminal:'M4 5l7 7-7 7 M13 19h7',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'
}
function Icon({name}){
 return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
function Block({block}){
 if(block.type==='table'){
  const [head,...rows]=block.rows
  if(!head)return null
  return <div className="pb-table"><table><thead><tr>{head.map((v,i)=><th key={i} scope="col">{v}</th>)}</tr></thead>
   <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=>j===0?<th key={j} scope="row">{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}</tbody>
  </table></div>
 }
 if(block.items){
  const List=block.type
  return <List start={List==='ol'?block.start:undefined}>{block.items.map((line,i)=><li key={i}>{line}</li>)}</List>
 }
 return block.type==='heading'?<h3>{block.text}</h3>:<p>{block.text}</p>
}
function Brief({docs}){
 const [selected,select]=useState(0)
 const [part,setPart]=useState(0)
 const doc=docs[selected]
 if(!doc)return <div className="pb-card pb-pad">
  <h2>Mulai dari kebutuhan pengguna</h2>
  <p>Belum ada dokumen Product. Gunakan instruksi untuk Codex di halaman ini agar tujuan, pengguna, dan batas produk dapat ditinjau bersama.</p>
 </div>
 const sections=doc.sections||[]
 const current=sections[part]
 return <div className="pb-card pb-brief">
  <div className="pb-dochead">
   <h2><Icon name="book"/>{docs.length===1?doc.title:'Dokumen produk'}</h2>
   <a href={doc.url}>Buka dokumen <Icon name="open"/></a>
  </div>
  {docs.length>1&&<select aria-label="Dokumen produk" value={selected} onChange={e=>{select(Number(e.target.value));setPart(0)}}>
   {docs.map((d,i)=><option key={d.url} value={i}>{d.title}</option>)}
  </select>}
  {sections.length>0&&<div className="pb-parts" role="group" aria-label="Bagian dokumen">
   {sections.map((item,i)=><button key={i} aria-pressed={i===part} onClick={()=>setPart(i)}>{item.label}</button>)}
  </div>}
  <div className="pb-content">
   {current?.blocks.length?current.blocks.map((block,i)=><Block key={i} block={block}/>):<p>Pratinjau teks belum tersedia. Buka dokumen untuk melihat isi lengkapnya.</p>}
  </div>
  {current?.id&&<a className="pb-source" href={doc.url+'#'+encodeURIComponent(current.id)}>Lihat bagian ini di dokumen <Icon name="arrow"/></a>}
 </div>
}
function Prompt({text}){
 const [notice,setNotice]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(text);setNotice('Instruksi tersalin.')}
  catch{setNotice('Pilih dan salin teks instruksi di atas.')}
 }
 return <div className="pb-card pb-pad pb-prompt">
  <h2><Icon name="terminal"/>Lanjutkan di Codex</h2>
  <p>{text}</p>
  <button onClick={copy}><Icon name="copy"/>Salin instruksi</button>
  <div role="status">{notice}</div>
 </div>
}
export default function Product({m,docs,go,checks,href,warning,prompt}){
 const {total,passed,checked,issues}=checks
 const description=m.description||m.scope
 const hasBrief=docs.length>0
 const reviewText=hasBrief?'Tinjau brief produk ini. Tandai kebutuhan pengguna yang belum memiliki kriteria penerimaan, lalu usulkan perbaikan yang bisa diuji.':prompt
 return <section className="product-brief" aria-labelledby="pb-title">
  <div className="pb-kicker">Domain 01 <span>/</span> Product</div>
  <div className="pb-intro">
   <div><h1 id="pb-title">{m.title||'Brief produk'}</h1>
    <p>{description||'Tentukan masalah yang ingin diselesaikan, siapa penggunanya, dan apa yang perlu dicapai.'}</p>
   </div>
   {m.screens.length>0&&<button className="primary" onClick={()=>go('Ringkasan')}><Icon name="grid"/>Ringkasan fitur ({m.screens.length}) <Icon name="arrow"/></button>}
  </div>
  <div className="pb-layout">
   <div>
    <div className="pb-label"><h2>Brief produk</h2><p>Pelajari kebutuhan pengguna, aturan produk, dan kriteria penerimaan.</p></div>
    <Brief docs={docs}/>
    <Guides m={m} domain="Product"/>
   </div>
   <div className="pb-side">
    <div className="pb-card pb-pad">
     <h2><Icon name="check"/>Pemeriksaan produk</h2>
     <p>Periksa apakah kebutuhan sudah jelas dan bisa diuji sebelum masuk ke desain.</p>
     {warning?<p role="status">{warning}</p>:<>
      <div className="pb-count"><strong>{passed} dari {total} lulus</strong><span>{issues.length?issues.length+' perlu perbaikan':!checked?'Belum ditinjau':checked+' ditinjau'}</span></div>
      {total>0&&<progress value={passed} max={total} aria-label="Kriteria Product yang lulus"/>}
     </>}
     <a href={href}>Buka checklist Product <Icon name="arrow"/></a>
    </div>
    <Prompt text={reviewText}/>
   </div>
  </div>
 </section>
}
