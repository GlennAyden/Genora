import React,{useLayoutEffect,useRef,useState} from 'react'
import './result-window.css'

// Count records, not headings. Keep complete groups for captions, filtering and totals.
export function windowGroups(groups,limit,rows){
 const result=[]
 for(const group of groups){
  if(limit<=0)break
  const entries=rows(group)
  result.push([group,entries.slice(0,limit)])
  limit-=entries.length
 }
 return result
}

export function useResultWindow(key,ids,targets,selector,size=40){
 const ref=useRef(null),pending=useRef(null)
 const signature=JSON.stringify(ids)
 const required=Math.max(size,...targets.filter(Boolean).map(id=>Math.ceil((ids.indexOf(id)+1)/size)*size))
 const [page,setPage]=useState(()=>({signature,count:history.state?.resultWindows?.[key]||size}))
 const count=Math.max(required,page.signature===signature?page.count:size)
 if(page.count!==count||(count>size&&page.signature!==signature))setPage({signature,count})
 const limit=Math.min(ids.length,count)
 useLayoutEffect(()=>{
  const saved=history.state?.resultWindows
  if((saved?.[key]||size)!==count)
   history.replaceState({...history.state,resultWindows:{...saved,[key]:count}},'')
  if(pending.current===null)return
  const item=ref.current?.querySelectorAll(selector)[pending.current]
  pending.current=null
  if(!item)return
  const details=item.closest('details')
  if(details)details.open=true
  const target=item.closest('[hidden]')?.closest('li')?.querySelector('h2 button')||item
  target.focus()
  target.scrollIntoView({block:'nearest'})
 },[key,count,size,selector])
 function expand(){
  pending.current=limit
  setPage({signature,count:limit+size})
 }
 const more=limit<ids.length&&<button className="result-more" type="button" onClick={expand}>
  Show more · {limit} of {ids.length}
 </button>
 return {ref,limit,more}
}
