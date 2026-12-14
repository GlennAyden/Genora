import {leaveWorkspace} from './workspace-history.jsx'
import {Operations} from './operations.jsx'
import {ValidationHome} from './validation-home.jsx'
import './delivery.css'
import {DeliveryHome} from './delivery-home.jsx'
import {Tasks} from './delivery.jsx'
import {Releases} from './releases.jsx'
import {selectedTool} from './directory.mjs'
import {Engineering} from './engineering.jsx'
import Experience from './experience.jsx'
import {scopedLink} from './record-links.mjs'
import {viewLabel,readView,routeName} from './ui-labels.mjs'
import {initialReview,observeReview,reviewStats} from './review-state.mjs'
import {Overview} from './overview.jsx'
import {hasUI} from './product-data.mjs'
import {domainText,DomainSummary} from './product-domains.jsx'
import {AssetPanel} from './asset-panel.jsx'
import {Health} from './health.jsx'
import {Memory} from './memory.jsx'
import {Simulation} from './simulation.jsx'
import {Technical} from './technical.jsx'
import {Hub} from './hub.jsx'
import {Passport} from './passport.jsx'
import {Registry} from './registry.jsx'
import {Changes} from './changes.jsx'
import Product,{ManualReview} from './product.jsx'
import React,{useState,useEffect} from 'react'
import {Guides} from './guidance.jsx'
import {Usage} from './usage.jsx'
import {reviewLink,topics,children,navLabel,modesFor} from './navigation.mjs'
import {collapsed,exploreBack} from './navigation.jsx'
import {domainGuidance} from './domain-guidance.mjs'
import {model as projectModel} from './studio-model.jsx'
const reviewModel=projectModel.review
const {domains,docs,groups}=reviewModel
const lookup=new Set(groups.flat())
const modes=modesFor(domains)
function read(){
 const {mode,canonical}=readView(new URL(location.href),modes)
 if(canonical)history.replaceState(history.state,'',canonical)
 return mode
}

export function usePage(m){
 const [mode,set]=useState(read)
 const [simTab,setSimTab]=useState(()=>new URLSearchParams(location.search).get('point'))
 useEffect(()=>{document.title='Genora · '+(selectedTool(mode)?.name||viewLabel(mode))},[mode,simTab])
 const [open,toggle]=useState(()=>innerWidth>900&&!collapsed(m))
 useEffect(()=>{
 const change=()=>{
  const next=read()
  set(next)
  if(next==='Simulasi')setSimTab(new URLSearchParams(location.search).get('point'))
 }
 const size=matchMedia('(max-width:900px)')
 const resize=()=>toggle(!size.matches&&!collapsed(m))
 size.addEventListener('change',resize)
 const escape=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&innerWidth<=900)toggle(false)}
 window.addEventListener('popstate',change);window.addEventListener('keydown',escape)
 return ()=>{size.removeEventListener('change',resize);window.removeEventListener('popstate',change);window.removeEventListener('keydown',escape)}
 },[])
 function go(x,scope={}){
 const params=new URLSearchParams(location.search)
 const topic=selectedTool(mode,params)
 if(mode==='Simulasi'&&x===mode&&scope.simTab!==undefined){setSimTab(scope.simTab);return}
 if(x==='Jelajah'&&(mode==='Usage'||mode==='Relasi'||mode==='Memori'||mode==='Simulasi'||mode==='Teknis'||topic)){
  location.assign(exploreBack(mode,params))
  return
 }
 // Sidebar destinations leave a topic, even when both pages share the list component.
 if(topic&&((x==='Features'&&topic.view==='Paspor')||(x==='Aset'&&topic.view==='Aset'))){
  location.assign(scopedLink(routeName(x),scope.feature));return
 }
 if(x===mode&&[...params.keys()].some(k=>k!=='view')){
  location.assign('?view='+routeName(x));return
 }
 if(mode!==x){
  leaveWorkspace()
  history.pushState({studioEntry:true},'',x==='Overview'?location.pathname:scopedLink(encodeURIComponent(routeName(x)),scope.feature))
 }
 set(x);if(innerWidth<=900)toggle(false);window.scrollTo(0,0)
 }
 return {mode,go,open,toggle}
}
function stats(){
 return reviewStats(reviewModel,initialReview(reviewModel,lookup))
}
const domainDocs=i=>docs.filter(d=>d.key===domains[i].toLowerCase())
const review=i=>reviewLink(domains[i])
export function Home({mode,go,m}){
 const [snapshot,setSnapshot]=useState(stats)
 useEffect(()=>observeReview(reviewModel,()=>{
  const next=stats()
  setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next)
 }),[])
 const {results,warning:projectWarning,domainWarning:warning}=snapshot
 const idx=domains.indexOf(mode)
 const [notice,N]=useState('')
 if(mode==='Tugas')return <Tasks m={m}/>
 if(mode==='Releases')return <Releases m={m} checks={{results,warning:projectWarning}}/>
 if(mode==='Aset')return <AssetPanel m={m}/>
 if(mode==='Kesehatan')return <Health m={m}/>
 if(mode==='Memori')return <Memory m={m}/>
 if(mode==='Simulasi')return <Simulation m={m} go={go}/>
 if(mode==='Teknis')return <Technical m={m}/>
 if(mode==='Jelajah')return <Hub m={m}/>
 if(mode==='Paspor')return <Passport m={m}/>
 if(mode==='Relasi')return <Registry m={m}/>
 if(mode==='Usage')return <Usage m={m}/>
 if(mode==='Perubahan')return <Changes m={m}/>
 const prompt=idx>=0?domainGuidance(m,mode).prompt:''
 if(mode==='Product')return <Product m={m} docs={domainDocs(idx)} checks={{results,warning}} href={review(idx)} prompt={prompt}/>
 if(mode==='Experience'&&hasUI(m))return <Experience m={m} checks={{results,warning}} docs={domainDocs(idx)} href={review(idx)} prompt={prompt}/>
 if(mode==='Engineering')return <Engineering m={m} docs={domainDocs(idx)} href={review(idx)} prompt={prompt}/>
 if(idx>=0){
  const links=children(m,idx),docs=domainDocs(idx)
  const copy=async text=>{try{await navigator.clipboard.writeText(typeof text==='string'?text:prompt);N('Copied')}catch{N('Select and copy the text above.')}}
  if(mode==='Delivery')return <DeliveryHome m={m} docs={docs} warning={warning} checks={{results,warning:projectWarning}} href={review(idx)} {...{copy,prompt,notice}}/>
  if(mode==='Validation')return <ValidationHome m={m} docs={docs} checks={{results,warning:projectWarning}} review={{checks:results[idx],warning,href:review(idx)}} prompt={prompt}/>
  if(mode==='Operations')return <Operations m={m} docs={docs} review={{checks:results[idx],warning,href:review(idx)}} {...{copy,prompt,notice}}/>
  return <section className="product-brief domain-summary">
   <div className="pb-kicker">Domain 0{idx+1}</div>
   <div className="pb-intro">
    <div><h1>{mode}</h1><p>{domainText(m,idx,topics)}</p></div>
    <div className="eng-links">{links.map(x=><button className="primary" key={x} onClick={()=>go(x==='Kanvas'?'Wireflow':x)}>{navLabel(x)} →</button>)}</div>
   </div>
   <div className="xp-layout">
    <div className="xp-col">
     <div className="pb-card pb-pad">
      <h2>{mode} status</h2>
      <DomainSummary m={m} mode={mode}/>
     </div>
     <article><h2>Documents</h2>{docs.map(d=><p key={d.url}><a href={d.url}>View source · {d.title} →</a></p>)}{!docs.length&&<p>No {mode} documents in this version.</p>}</article>
    </div>
    <div className="xp-col">
     <ManualReview domain={mode} checks={results[idx]} warning={warning} href={review(idx)}/>
     <Guides m={m} domain={mode}/>
     <article><h2>Continue in Codex</h2><p>{prompt}</p><button onClick={copy}>Copy instructions</button> <span role="status">{notice}</span></article>
    </div>
   </div>
  </section>
 }
 return <Overview m={m} checks={{results,warning:projectWarning}}/>
}
