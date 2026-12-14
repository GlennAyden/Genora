import {useEffect,useState} from 'react'

// For independent, public UI filters. Never persist free-form notes or evidence.
export function useViewState(key,allowed){
 const read=()=>{
  const value=new URLSearchParams(location.search).get(key)||''
  return !allowed||allowed.includes(value)?value:''
 }
 const [value,set]=useState(read)
 useEffect(()=>{
  const restore=()=>set(read())
  window.addEventListener('popstate',restore)
  return ()=>window.removeEventListener('popstate',restore)
 },[key,allowed?.join('\0')])
 function change(value){
  const url=new URL(location.href)
  if(value)url.searchParams.set(key,value)
  else url.searchParams.delete(key)
  if(url.href!==location.href)history.replaceState(history.state,'',url)
  set(value)
 }
 return [value,change]
}