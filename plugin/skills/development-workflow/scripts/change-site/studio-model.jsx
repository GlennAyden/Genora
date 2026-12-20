import React,{useEffect,useState} from 'react'
import {neededDetails,readDetail} from './performance-data.mjs'
import {registerSnapshot} from './snapshot-index.mjs'
export const model=registerSnapshot(JSON.parse(document.getElementById('data').textContent))
const requests=new Map()
async function read(key){
 const path=model.studioDetails[key]
 if(!/^assets\/detail-[a-f0-9]{64}\.json$/.test(path))throw Error('Invalid detail file')
 const response=await fetch(path,{cache:'no-store',mode:'same-origin'})
 if(!response.ok)throw Error('Missing detail file')
 model.content[key]=await readDetail(path,response)
}
function load(key){
 if(!requests.has(key))requests.set(key,read(key).catch(e=>{requests.delete(key);throw e}))
 return requests.get(key)
}
export function useDetails(mode){
 const [attempt,retry]=useState(0)
 const [failure,fail]=useState(null)
 const [,refresh]=useState(0)
 const missing=neededDetails(mode).filter(k=>model.studioDetails?.[k]&&!model.content[k])
 const signature=missing.join(',')
 useEffect(()=>{
  if(!signature)return
  let active=true
  Promise.all(signature.split(',').map(load)).then(()=>{if(active)refresh(x=>x+1)},()=>{if(active)fail(mode)})
  return ()=>{active=false}
 },[signature,attempt,mode])
 if(!signature)return null
 return failure===mode?<p role="alert">Could not load project details. <button onClick={()=>{fail(null);retry(t=>t+1)}}>Retry</button> <button onClick={()=>location.reload()}>Reload page</button></p>:<p role="status">Loading project details…</p>
}
