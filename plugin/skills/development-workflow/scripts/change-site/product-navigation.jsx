import React,{useLayoutEffect,useRef} from 'react'
import {outgoing,productReturn} from './product-return.mjs'

export function BackToProduct(){
 const back=productReturn(new URLSearchParams(location.search))
 return back?<a className="pb-back" href={back.href}>{back.label}</a>:null
}
export function useProductNavigation(view){
 const ref=useRef(null)
 useLayoutEffect(()=>{
  if(!view)return
  const root=ref.current
  const params=new URLSearchParams(location.search)
  const links=()=>[...root.querySelectorAll('a[href]:not(.pb-back)')]
  const focus=params.get('product_focus')
  const anchor=focus!==null&&links()[Number(focus)]
  if(anchor){
   for(let d=anchor.closest('details');d;d=d.parentElement.closest('details'))d.open=true
   anchor.focus({preventScroll:true})
   window.scrollTo(0,Number(params.get('product_y'))||0)
  }
  function remember(e){
   const link=e.target.closest('a[href]:not(.pb-back)')
   if(!link||link.getAttribute('href').startsWith('#')||e.defaultPrevented)return
   const result=outgoing(view,new URL(location.href),link.href,links().indexOf(link),window.scrollY)
   if(!result)return
   history.replaceState(history.state,'',result.origin)
   link.href=result.destination
  }
  root.addEventListener('click',remember,true)
  return ()=>root.removeEventListener('click',remember,true)
 },[view])
 return ref
}
