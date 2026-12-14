import React,{useEffect,useSyncExternalStore} from 'react'
import {loadDocuments} from './document-search.mjs'

const listeners=new Set()
let current={loading:true},started=false
const read=()=>current
function subscribe(fn){
 listeners.add(fn)
 return ()=>listeners.delete(fn)
}
function publish(value){
 current=value
 for(const fn of listeners)fn()
}
function load(retry=false){
 if(started&&(!retry||current.loading))return
 started=true
 publish({...current,loading:true})
 loadDocuments(retry).then(catalog=>publish({catalog})).catch(()=>publish({unavailable:true}))
}
export function useDocumentIndex(){
 const state=useSyncExternalStore(subscribe,read)
 useEffect(()=>{load()},[])
 return state
}
export function IndexNotice({state,onRetry}){
 if(state.loading)return <p role="status">Loading document index…</p>
 if(!state.unavailable)return null
 return <p className="index-warning" role="alert">Search index unavailable. Only document metadata can be searched. <button onClick={()=>{load(true);onRetry?.()}}>Retry</button></p>
}
