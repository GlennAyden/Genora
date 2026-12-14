import React,{lazy,Suspense} from 'react'

// A failed module request may remain in the browser module map until reload.
// Keep the rest of the workspace (including list views) usable on failure.
export function lazyGraph(load,label){
 const Graph=lazy(()=>load().catch(()=>({
  default:()=> <div role="alert">
   <p>Could not load the {label}. Check the Studio files and reload this page.</p>
   <button type="button" onClick={()=>location.reload()}>Reload page</button>
  </div>
 })))
 return function GraphPanel(props){
  return <Suspense fallback={<p role="status">Loading {label}…</p>}>
   <Graph {...props}/>
  </Suspense>
 }
}
