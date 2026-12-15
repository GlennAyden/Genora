import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import './theme.css'
import {FlowCanvas} from './flow-canvas.jsx'

const flow=JSON.parse(document.getElementById('flow-data').textContent)
const selection=()=>new URLSearchParams(location.hash.slice(1)).get('focus')||''
const model={}
function App(){
 const [focus,set]=useState(selection)
 useEffect(()=>{
  const restore=()=>set(selection())
  window.addEventListener('hashchange',restore)
  return ()=>window.removeEventListener('hashchange',restore)
 },[])
 function select(id){
  location.hash=id?new URLSearchParams({focus:id}).toString():''
  set(id)
 }
 return <FlowCanvas flow={flow} m={model} focus={focus} onFocus={select}/>
}
if(matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.dataset.theme='dark'
createRoot(document.getElementById('workspace')).render(<App/>)
