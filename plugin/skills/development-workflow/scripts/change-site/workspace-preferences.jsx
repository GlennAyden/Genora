import {useEffect,useState} from 'react'

const defaults={theme:'dark',sidebar:'expanded'}
function sanitize(source){
 return {theme:['dark','light','system'].includes(source?.theme)?source.theme:defaults.theme,
  sidebar:source?.sidebar==='collapsed'?'collapsed':'expanded'}
}
function read(key){
 try{
  const value=sessionStorage.getItem(key)
  return {...sanitize(value&&JSON.parse(value)),blocked:false}
 }catch{return {...defaults,blocked:true}}
}
export function usePreferences(project){
 const key='genora.workspace.preferences.'+project
 const [preferences,commit]=useState(()=>read(key))
 const [osLight,reflect]=useState(()=>matchMedia('(prefers-color-scheme: light)').matches)
 useEffect(()=>{
  const media=matchMedia('(prefers-color-scheme: light)')
  const update=()=>reflect(media.matches)
  media.addEventListener('change',update)
  return ()=>media.removeEventListener('change',update)
 },[])
 function setPreferences(patch){
  const next=sanitize({...preferences,...patch})
  let blocked=false
  try{sessionStorage.setItem(key,JSON.stringify(next))}catch{blocked=true}
  commit({...next,blocked})
 }
 return {preferences,setPreferences,mini:preferences.sidebar==='collapsed',
  light:preferences.theme==='system'?osLight:preferences.theme==='light'}
}
