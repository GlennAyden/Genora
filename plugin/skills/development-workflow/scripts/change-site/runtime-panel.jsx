import React,{useLayoutEffect,useRef} from 'react'
import './runtime-panel.css'

const operations='?view=Operations&runtime=1'
const inventory='?view=Technical&point=36&inventory=1'
const platform=h=>[({win32:'Windows',darwin:'macOS',linux:'Linux'})[h.platform]||h.platform,h.arch,h.libc].filter(Boolean).join(' · ')
function Doctor({h,status}){
 const ref=useRef(null)
 useLayoutEffect(()=>{
  if(new URLSearchParams(location.search).get('runtime')!=='1')return
  const panel=ref.current
  panel.open=true
  const frame=requestAnimationFrame(()=>{
   panel.querySelector('summary').focus({preventScroll:true})
   panel.scrollIntoView({block:'center'})
  })
  return ()=>cancelAnimationFrame(frame)
 },[])
 const free=h.storage?.freeBytes
 const issues=h.runtime.issues||[]
 const checked=Date.parse(h.checkedAt)
 return <details ref={ref} className="rt-doctor" id="runtime-doctor">
  <summary>Genora Doctor · {status}</summary>
  <dl>
   <dt>Studio</dt><dd>{h.version} · {platform(h)}</dd>
   <dt>Node.js</dt><dd>{h.node} · {h.nodeSupported?'Supported':'Check version'}</dd>
   <dt>npm</dt><dd>{h.npm||'Unavailable'}</dd>
   <dt>Runtime</dt><dd>{h.runtime.source} · {h.runtime.verified?'Verified':'Unverified'}</dd>
   <dt>Storage</dt><dd>{h.storage?.writable?'Writable':'Check access'}{Number.isFinite(free)&&' · '+(free/1073741824).toFixed(1)+' GiB free'}</dd>
   {Number.isFinite(checked)&&<><dt>Checked</dt><dd><time dateTime={h.checkedAt}>{new Date(checked).toLocaleString()}</time></dd></>}
  </dl>
  {!!issues.length&&<ul>{issues.map((item,i)=><li key={i}>{String(item)}</li>)}</ul>}
  <p>Run in the Studio generator directory to check this device or prepare from local files.</p>
  <code>node open.mjs doctor</code>
  <code>node open.mjs prepare --offline</code>
  <a href={inventory}>Inspect Studio dependencies →</a>
 </details>
}
export function RuntimePanel({health:h,area}){
 if(!h?.runtime)return null
 const ready=h.offlineReady&&h.runtime.verified&&h.runtime.state==='ready'
 const status=ready?'Offline ready':h.runtime.state==='missing'?'Runtime missing':h.runtime.state==='invalid'?'Repair required':'Offline readiness unverified'
 if(area==='operations')return <Doctor h={h} status={status}/>
 if(area==='technical')return <div className="rt-notice">
  <span>Studio {h.version} · {platform(h)} · Node.js {h.node}</span>
  <a href={inventory}>Inspect dependencies →</a>
 </div>
 const attention=!ready||!h.nodeSupported||!h.storage?.writable||!!h.runtime.issues?.length
 if(area==='overview'&&!attention)return null
 return <div className="rt-notice" data-attention={attention}>
  <span>Local Studio · {attention&&ready?'Check installation':status}</span>
  <a href={area==='validation'?inventory:operations}>{area==='validation'?'Inspect dependencies':'Open Genora Doctor'} →</a>
 </div>
}
