import React,{useEffect,useRef,useState} from 'react'
import {Button,Panel,Empty,Row} from './workspace-ui.jsx'
import {labels,link} from './workspace-route.mjs'
import {sourceURL} from './workspace-knowledge-model.mjs'

// Read the code as plain text only. The graphical view uses Studio's existing
// single-figure renderer, with its own Mermaid instance and keyboard controls.
function Source({url,number}){
 const [code,set]=useState(null)
 useEffect(()=>{
  const request=new AbortController()
  async function load(){
   const response=await fetch(url,{signal:request.signal,mode:'same-origin',redirect:'error'})
   if(!response.ok)throw Error()
   const html=new DOMParser().parseFromString(await response.text(),'text/html')
   const source=html.querySelector('#diagram-'+number+'.diagram .diagram-source code')
   if(!request.signal.aborted)set(source?.textContent||'')
  }
  load().catch(()=>{if(!request.signal.aborted)set('')})
  return ()=>request.abort()
 },[url,number])
 return code===null?<p role="status">Loading diagram source…</p>:code?<pre tabIndex={0} className="wk-code">{code}</pre>:<Empty>Diagram source unavailable</Empty>
}

export function Diagram({ctx,doc,reader}){
 const {params,path}=ctx,number=Number(params.get('diagram')),url=sourceURL(doc)
 const source=params.get('display')==='source'
 const frame=useRef(null),[state,set]=useState('loading'),[message,hint]=useState('')
 useEffect(()=>{
  if(source)return
  const el=frame.current
  if(!el)return
  let observer
  function loaded(){
   observer?.disconnect()
   const figure=el.contentDocument?.getElementById('diagram-'+number)
   if(!figure?.matches('figure.diagram')){set('unavailable');return}
   function sync(){set(figure.dataset.rendered==='true'?'ready':figure.dataset.rendered==='false'?'failed':'loading')}
   observer=new MutationObserver(sync)
   observer.observe(figure,{attributes:true,attributeFilter:['data-rendered']})
   sync()
  }
  el.addEventListener('load',loaded)
  if(el.contentDocument?.body?.classList.contains('embedded-figure'))loaded()
  return ()=>{observer?.disconnect();el.removeEventListener('load',loaded)}
 },[number,url,source])
 if(!url||!Number.isSafeInteger(number)||number<1||!doc.diagramCount||number>doc.diagramCount)
  return <Panel title="Diagram unavailable"><Button href={reader}>‹　Reader</Button></Panel>
 const href=(diagram,display)=>path('Reader',doc.id,{diagram,display})
 const ready=state==='ready'&&!source
 function control(action){
  const page=frame.current?.contentDocument
  const tools=page?.querySelector('.diagram-tools')
  hint('')
  if(action==='text'){
   const detail=page?.querySelector('.diagram-text')
   if(!detail){hint('Text unavailable for this diagram. View its source.');return}
   detail.open=true
   detail.scrollIntoView({block:'nearest'})
   detail.querySelector('summary')?.focus()
   return
  }
  if(action==='zoom'){
   const svg=page?.querySelector('.diagram-window svg')
   if(!svg)return
   tools?.querySelector('[data-action="in"]')?.click()
   svg.style.width=svg.viewBox.baseVal.width*1.5+'px'
   svg.style.height=svg.viewBox.baseVal.height*1.5+'px'
   return
  }
  const button=tools?.querySelector('[data-action="'+action+'"]')
  if(!button||button.disabled)hint('Open the original source for more controls.')
  else button.click()
 }
 return <div className="wk-stack wk-figure">
 <div className="wk-scroll" role="navigation" aria-label="Diagram controls">
 <Button href={reader}>‹　Reader</Button>
 {source?<Button href={href(number)}>Open diagram</Button>:<>
 <Button kind="selected" disabled={!ready} onClick={()=>control('fit')}>Fit to view</Button>
 <Button disabled={!ready} onClick={()=>control('zoom')}>Zoom 150%</Button>
 <Button disabled={!ready} onClick={()=>control('right')}>Pan right</Button>
 <Button disabled={!ready} onClick={()=>control('full')}>Full view</Button>
 <Button disabled={!ready} onClick={()=>control('text')}>Read as text</Button>
 <Button href={href(number,'source')}>Source</Button></>}
 </div>
 <Panel title={labels([doc.domain||doc.title,source?'Diagram source':'Original diagram'])}>
 {source?<Source key={number} url={url} number={number}/>:state==='unavailable'?<Empty>Diagram unavailable</Empty>:
 <iframe key={number} ref={frame} src={url+'?figure='+number} allowFullScreen title={doc.title+' · Diagram '+number} onError={()=>set('unavailable')}/>}
 {message&&<p role="status">{message}</p>}
 <div className="gw-between">
 {number>1&&<Button href={href(number-1,source?'source':null)}>Previous diagram</Button>}
 <a href={url+'#diagram-'+number}>Diagram {number} of {doc.diagramCount}　↗</a>
 {number<doc.diagramCount&&<Button href={href(number+1,source?'source':null)}>Next diagram</Button>}
 <Button kind="selected" onClick={()=>ctx.open('Related records',<>
 <Row title="Source record" detail={doc.title} href={reader}/>
 <Row title="Project context" href={link('Knowledge','Registry',doc.id)}/>
 <Row title="Health & review" href={link('Quality','Health')}/></>)}>Related records</Button></div>
 </Panel></div>
}
