import {InspectImage} from './design-viewer.jsx'
import React,{useEffect,useRef,useState} from 'react'
import {named,photo,prototypeMessage} from './canvas-model.mjs'
import './design-picker.css'

const label=v=>[v.device,v.state,v.orientation,v.theme].filter(Boolean).join(' · ')
const direction=o=>[...new Set([o.id,o.name].filter(Boolean))].join(' · ')
const screenName=(m,x)=>[x.name,x.platformId&&named(m.targets,x.platformId),x.id].filter(Boolean).join(' · ')

function Thumbnails({option,active}){
 const shots=(option.views||[]).filter(x=>x.design&&x.design!==active)
 if(option.image&&option.image!==active&&!shots.some(x=>x.design===option.image))shots.unshift({design:option.image})
 if(!shots.length)return null
 return <details className="dp-shots">
  <summary>More previews ({shots.length})</summary>
  {shots.map((x,i)=><a href={x.design} target="_blank" rel="noreferrer" key={x.id||i}>
   <img loading="lazy" src={x.design} alt=""/><span>{label(x)||'General preview'} ↗</span>
  </a>)}
 </details>
}

function Options({screen,d,s,v,choose,value,locked}){
 return <div className="dp-options">{screen.options.map(o=>{
  const variant=o.views?.length?photo(o,d,s,v?.device?v:undefined):undefined
  const image=o.views?.length?variant?.design:o.image
  const picked=value===o.id
  return <article key={o.id} className={'dp-card'+(picked?' dp-picked':'')}>
   <h3><span>{o.id}</span>{o.name!==o.id&&o.name}</h3>
   {image?<InspectImage src={image} title={direction(o)+' · '+screen.name}/>:<p className="dp-image">No image for this variant.</p>}
   {image&&<small>{variant?label(variant)+' · '+o.views.length+(o.views.length===1?' variant':' variants'):'General preview'} · <a href={image} target="_blank" rel="noreferrer">Original ↗</a></small>}
   {o.note&&<p>{o.note}</p>}
   <Thumbnails option={o} active={image}/>
   {choose&&<button type="button" data-pick-option={o.id} aria-pressed={picked}
    disabled={locked} onClick={()=>choose(screen.id,o.id)}>
    {picked?'Selected · '+o.id:'Select '+o.id}
   </button>}
  </article>
 })}</div>
}

function Preview({data,reason,onCancel,onConfirm,busy}){
 const heading=useRef(null)
 useEffect(()=>{heading.current?.focus()},[])
 return <section className="dp-plan" data-selection-plan="" aria-label="Preview changes">
  <h3 tabIndex={-1} ref={heading}>Review before saving</h3>
  <ul>{data.screens.map(x=><li key={x.id}>{x.name} · {x.id} → <strong>{x.optionId}</strong></li>)}</ul>
  <p>{reason}</p>
  <details><summary>Active designs ({data.promotions.length})</summary>
   {data.promotions.map((x,i)=><code key={i}>{x.from} → {x.to}</code>)}
  </details>
  {!!data.protected.length&&<details><summary>Protected assets ({data.protected.length})</summary>
   {data.protected.map(path=><code key={path}>{path}</code>)}
  </details>}
  {!!data.remove.length&&<details open><summary>Assets to remove ({data.remove.length})</summary>
   {data.remove.map(path=><code key={path}>{path}</code>)}
  </details>}
  <p>Use the selected designs as references for the prototype and implementation. Approval applies only to the screens above.</p>
  <div className="dp-actions">
   <button type="button" data-selection-cancel="" disabled={busy} onClick={onCancel}>Cancel</button>
   <button type="button" className="primary" data-selection-confirm="" disabled={busy} onClick={onConfirm}>
    {busy?'Saving…':'Confirm and save'}
   </button>
  </div>
 </section>
}

// Localize API diagnostics only. Screen names, choices and notes are project data.
const selectionMessages=new Map([
 ['Hanya tersedia di Studio lokal.','Only available in local Studio.'],
 ['Cakupan terlalu besar.','The selection is too large.'],
 ['Jenis persetujuan tidak didukung.','Unsupported approval type.'],
 ['Tunggu hingga pratinjau terbaru tersedia.','Wait for the latest preview.'],
 ['Pratinjau berubah atau kedaluwarsa. Tinjau kembali.','The preview changed or expired. Review it again.'],
 ['Berkas tidak dapat diperbarui. Periksa izin dan revisi sumber.','Unable to update the file. Check permissions and the source revision.'],
 ['Periksa format gambar yang dipilih.','Check the selected image format.'],
 ['Kanvas tidak tersedia','Canvas unavailable.'],
 ['ID eksplorasi tidak sah','Invalid exploration ID.'],
 ['Pilih layar dan isi alasan hingga 500 karakter','Select a screen and enter a reason of up to 500 characters.'],
 ['Layar ganda atau pilihan tidak valid','Duplicate screen or invalid selection.'],
 ['Gunakan satu eksplorasi per konfirmasi','Confirm one exploration at a time.'],
 ['Sumber kanvas bersama atau tidak aman','The canvas source is shared or unsafe.'],
 ['Pratinjau berubah. Tinjau ulang pilihan.','The preview changed. Review your selection.'],
 ['Dokumen berubah','The document changed.'],
 ['Kanvas berubah sebelum sinkronisasi','The canvas changed before sync.'],
 ['Kanvas juga berubah dari luar. Aset dipertahankan. Periksa sumber dan indeks.','The canvas changed externally. Assets were retained. Check the source and index.'],
 ['Pratinjau prototipe berubah. Tinjau kembali.','The prototype preview changed. Review it again.'],
 ['Daftarkan prototipe dahulu.','Register the prototype first.'],
 ['Tulis alasan persetujuan hingga 500 karakter.','Enter an approval reason of up to 500 characters.'],
 ['Aset desain tidak valid','Invalid design asset.'],
 ['Tidak ada alternatif aktif','No active options'],
 ['Direktori aset tidak aman','Unsafe asset directory'],
 ['Lokasi aset tidak aman','Unsafe asset path'],
 ['Periksa berkas desain','Check the design file'],
 ['Aset telah berubah','Asset changed'],
 ['Aset kosong atau berubah','Empty or modified asset'],
 ['Salinan desain berbeda','Design copy mismatch'],
 ['perlu opsi A/B/C','Options A/B/C required'],
 ['peta variasi A/B/C berbeda','Options A/B/C have different variants'],
 ['pilihan belum mencakup semua variasi layar','The selection does not cover all screen variants']
])
function selectionError(text){
 if(!text)return 'Request failed. Check the local preview and try again.'
 if(selectionMessages.has(text))return selectionMessages.get(text)
 const [first,...rest]=text.split(' · ')
 if(selectionMessages.has(first))return [selectionMessages.get(first),...rest].join(' · ')
 if(rest.length===1&&selectionMessages.has(rest[0]))return first+' · '+selectionMessages.get(rest[0])
 return prototypeMessage(text)
}

import {localRequest} from './local-request.mjs'
export const requestSelection=(token,payload)=>localRequest(token,payload,selectionError)

function Picker({m,a,d,s,v}){
 const token=document.querySelector('meta[name="genora-selection"]')?.content
 const [scope,setScope]=useState('screen'),[picks,setPicks]=useState(()=>Object.create(null))
 const [reason,setReason]=useState(''),[plan,setPlan]=useState(null)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(null)
 const lock=useRef(false),trigger=useRef(null)
 const bundled=a.explorationId?m.screens.filter(x=>x.explorationId===a.explorationId&&x.options?.length):[a]
 const screens=scope==='exploration'?bundled:[a]
 const choices=screens.map(x=>({screenId:x.id,optionId:picks[x.id]}))
 const locked=!!(busy||saved||plan)
 const complete=!!reason.trim()&&choices.every(x=>!!x.optionId)
 function choose(id,value){
  setPicks(old=>Object.assign(Object.create(null),old,{[id]:value}))
  setError('')
 }
 function cancel(){
  if(lock.current)return
  setPlan(null);setError('')
  requestAnimationFrame(()=>trigger.current?.focus())
 }
 async function submit(confirm=false){
  if(lock.current||saved||!token||!complete||(confirm?!plan?.ticket:plan))return
  lock.current=true
  setBusy(true);setError('')
  try{
   const data=await requestSelection(token,{choices,reason:reason.trim(),...(confirm?{confirm:plan.ticket}:{})})
   if(confirm){
    if(!data.saved)throw Error('Save not confirmed. Reload to check the result.')
    const next=new URL(location.href)
    next.searchParams.delete('xp_design')
    history.replaceState(history.state,'',next)
    setSaved(data)
    setPlan(null)
   }else{
    if(!data.ticket||data.screens?.length!==choices.length||
       choices.some(x=>!data.screens.some(y=>y.id===x.screenId&&y.optionId===x.optionId)))
     throw Error('The preview scope changed. Reload Studio and select again.')
    setPlan(data)
   }
  }catch(e){
   setPlan(null)
   setError(e.message)
  }finally{
   lock.current=false
   setBusy(false)
  }
 }
 return <div className="design-picker">
  <div className="dp-title"><h2>Design options</h2>
   {a.explorationId&&<small>{a.explorationId}</small>}</div>
  {!token?<p className="design-picker-readonly">Read-only. Save your selection in local Studio.</p>:
   <p>Select one option per screen. Each selection includes all variants of that option.</p>}
  <Options {...{screen:a,d,s,v,locked}} value={picks[a.id]} choose={token?choose:null}/>
  {!token?null:
   saved?<div role="status" className="dp-form">Selection saved. Studio will refresh the preview.
    {saved.skipped?.length>0&&<p>Retained assets · {saved.skipped.join(', ')}</p>}
   </div>:
   <div className="dp-form">
    <div className="dp-title">
     <h3>Select the active design</h3>
     {bundled.length>1&&<label>Scope
      <select aria-label="Selection scope" data-selection-scope="" disabled={locked} value={scope}
       onChange={e=>{setScope(e.target.value);setError('')}}>
       <option value="screen">This screen</option>
       <option value="exploration">{a.explorationId} · {bundled.length} screens remaining</option>
      </select>
     </label>}
    </div>
    {screens.map(x=><div key={x.id} className="dp-target">
     <label>{screenName(m,x)}
      <select data-choice-for={x.id} value={picks[x.id]||''} disabled={locked}
       onChange={e=>choose(x.id,e.target.value)}>
       <option value="">Select an option</option>{x.options.map(o=><option value={o.id} key={o.id}>{direction(o)}</option>)}
      </select>
     </label>
     {x.id!==a.id&&<details><summary>Compare options for {x.name}</summary>
      <Options screen={x} d={d} s={s} v={v} choose={choose} value={picks[x.id]} locked={locked}/>
     </details>}
    </div>)}
    <label className="dp-reason">Selection rationale
     <textarea data-selection-reason="" rows={2} required maxLength={500} disabled={locked}
      value={reason} onChange={e=>{setReason(e.target.value);setError('')}}
      placeholder="How does this design meet user needs?"/>
    </label>
    {error&&<p role="alert">{error}</p>}
    {!plan&&<div className="dp-actions">
     <button ref={trigger} type="button" data-selection-preview="" className="primary" disabled={busy||!complete}
      onClick={()=>submit()}>{busy?'Checking…':'Preview changes'}</button>
    </div>}
    {plan&&<Preview data={plan} reason={reason.trim()} onCancel={cancel} onConfirm={()=>submit(true)} busy={busy}/>}
   </div>}
 </div>
}

export function DesignPicker(props){
 return <Picker key={props.a.id} {...props}/>
}
