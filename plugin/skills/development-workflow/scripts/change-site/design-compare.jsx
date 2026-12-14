import React,{useState} from 'react'
import {ImageViewer} from './design-viewer.jsx'
import {designPairs} from './experience-preview.mjs'

const modes=['Side by side','Overlay','Slider','Diff']
export function Switch({label,items,value,choose}){
 return <div className="dr-modes" role="group" aria-label={label}>
  {items.map(x=><button key={x} aria-pressed={x===value} onClick={()=>choose(x)}>{x===modes[0]?<><span className="dr-wide-label">{x}</span><span className="dr-narrow-label">Stacked</span></>:x}</button>)}
 </div>
}
function Summary({pair,info}){
 const {metrics:t,field,ratio}=pair
 const region=t.region
 return <div className="dr-metrics">
  <strong>{info[field].title}</strong>
  <span>{info[field].detail}</span>
  {t.exact!=null&&<span>{t.exact.toLocaleString('en-US')} pixels differ</span>}
  {t.delta!=null&&<span>{t.delta.toLocaleString('en-US')}{ratio!=null&&' ('+(ratio>0&&ratio<.01?'<0.01':Number(ratio.toFixed(2)))+'%)'} above 0.1 tolerance</span>}
  {t.size&&<span>{t.size}</span>}
  {region&&<span>Area · x {region.x}, y {region.y} · {region.w} × {region.h}</span>}
  {t.crop&&<a href={t.crop} target="_blank" rel="noreferrer">Open changed area ↗</a>}
 </div>
}
export function Compare({v,frames,info}){
 const pairs=designPairs(v)
 const [selected,select]=useState(0),[mode,change]=useState(modes[0])
 const pair=pairs[selected]||pairs[0]
 const available=modes.filter((x,i)=>i===0||i===3&&pair||pair?.overlay)
 const active=available.includes(mode)?mode:modes[0]
 const fields=active===modes[0]?frames:active==='Diff'?[pair.field]:[pair.reference,'actual']
 return <>
  <div className="dr-choice">
   <Switch label="Comparison mode" items={available} value={active} choose={change}/>
   {pairs.length>1&&active!==modes[0]&&<select aria-label="Compare against implementation" value={selected} onChange={e=>select(+e.target.value)}>
    {pairs.map((p,i)=><option key={p.field} value={i}>{info[p.field].title}</option>)}
   </select>}
  </div>
  <div aria-live="polite">
   {(active===modes[0]?pairs:[pair]).map(p=><Summary key={p.field} pair={p} info={info}/>)}
   {!pairs.length&&<p className="dr-note">Visual inspection only. Matching evidence is required for pixel comparisons.</p>}
  </div>
  <ImageViewer key={fields.join()} items={fields.map(f=>info[f])} mode={active}/>
  {active===modes[0]&&pairs.length>0&&<details className="dr-map" open={pairs.some(p=>p.metrics.exact>0||p.metrics.delta>0)}>
   <summary>Pixel differences · {pairs.length} {pairs.length===1?'map':'maps'}</summary>
   <ImageViewer items={pairs.map(p=>info[p.field])}/>
  </details>}
 </>
}

