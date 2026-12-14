import React,{useLayoutEffect,useState} from 'react'
import {testSections,focusTestSection,testingTabs,testingTab} from './record-links.mjs'
import './validation-nav.css'

export function TestingHeader({children}){
 const [available,set]=useState([])
 const defaultSection=new URLSearchParams(location.search).get('point')==='13'?'#coverage':''
 const [hash,select]=useState(()=>location.hash||defaultSection)
 useLayoutEffect(()=>{
  const root=document.querySelector('.validation-body')
  const detect=()=>{
   const ids=Object.keys(testSections).filter(id=>root.contains(document.getElementById(id)))
   set(prev=>prev.join()===ids.join()?prev:ids)
  }
  const sync=()=>select(location.hash||defaultSection)
  detect()
  sync()
  window.addEventListener('hashchange',sync)
  window.addEventListener('popstate',sync)
  return ()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync)}
 },[children])
 const tabs=testingTabs.map(t=>({...t,sections:t.sections.filter(id=>available.includes(id))})).filter(t=>t.sections.length)
 const sections=tabs.filter(t=>t.sections.length>1)
 const target=testingTab(hash)
 const current=tabs.find(t=>t.key===target.key)||tabs[0]||target
 function choose(id){
  if(location.hash==='#'+id)focusTestSection(location.hash)
  else location.hash=id
 }
 function arrows(e){
  const links=Array.from(e.currentTarget.querySelectorAll('a'))
  const i=links.indexOf(e.target)
  if(i<0)return
  const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:links.length-1}[e.key]
  if(next===undefined)return
  e.preventDefault()
  links[(next+links.length)%links.length].focus()
 }
 return <>
  <div className="testing-header">
   <h1>Testing</h1>
   {!!tabs.length&&<nav aria-label="Testing sections" onKeyDown={arrows}>
    {tabs.map(t=><a key={t.key} href={'#'+t.sections[0]} aria-current={current.key===t.key?'page':undefined}
     onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();choose(t.sections[0])}}}>{t.label}</a>)}
   </nav>}
   {!!sections.length&&<select aria-label="Jump to testing section" value="" onChange={e=>choose(e.target.value)}>
    <option value="" disabled>Jump to section</option>
    {sections.map(t=><optgroup label={t.label} key={t.key}>{t.sections.slice(1).map(id=>
     <option key={id} value={id}>{testSections[id]}</option>)}</optgroup>)}
   </select>}
  </div>
  <section className="validation-body" data-testing={current.key}>
   {['retest','coverage'].includes(current.key)&&<h2 className="gw-sr">{current.label}</h2>}
   {children}</section>
 </>
}
