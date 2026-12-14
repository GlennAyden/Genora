import {recordURL} from './record-links.mjs'
import React,{useState,useMemo} from 'react'
import {lazyGraph} from './lazy-graph.jsx'
import {caption,records} from './product-data.mjs'

const groups={features:'Features',targets:'Target platforms',implementations:'Platform implementations',requirements:'Requirements',
 criteria:'Criteria',modules:'Modules',screens:'Screens',components:'Components',bindings:'UI bindings',services:'Services',
 endpoints:'APIs and operations',entities:'Database',monitors:'Monitoring',tasks:'Tasks',cases:'Test cases',findings:'Findings'}

const Graph=lazyGraph(()=>import('./change-impact-graph.jsx'),'impact graph')

export function Impact({m,g}){
 const [graph,set]=useState(false)
 const registry=m.content.registry
 const index=useMemo(()=>records(registry?.entries),[registry])
 const focus=[...g.directIds||[],...g.scope.features].find(id=>index.has(id)&&!g.docs.includes(id)&&!g.events.includes(id))
 return <>
  <div className="ch-top">
   <div className="ch-switch">{['List view','Graph view'].map((x,i)=><button key={x} aria-pressed={graph===!!i} onClick={()=>set(!!i)}>{x}</button>)}</div>
   <div className="ch-meta"><a href="?view=Relationships">Relationships →</a><a href={'?view=Simulation'+(focus?'&id='+encodeURIComponent(focus):'')}>Simulate impact {focus||''} →</a></div>
  </div>
  {!!g.scope.domains.length&&<div className="ch-meta">{g.scope.domains.map(x=><a key={x} href={'?view='+x}>{x}</a>)}</div>}
  {graph?<Graph {...{g,registry,index,m}}/>:<>
   {Object.entries(groups).map(([key,name])=>{
    const ids=g.scope[key]||[]
    if(!ids.length)return null
    const items=records(m[key]||m.content[key])
    return <div className="ch-group" key={key}><h3>{name} · {ids.length}</h3>
     {ids.map(id=>{
      const x=items.get(id)||index.get(id)||{id}
      const path=x.path||x.route||x.operation
      return <div className="ch-line" key={id}><a href={recordURL(key,id,m)}>{id}</a><div>{caption(x)!==id&&caption(x)}
       {path&&<code>{[x.method,path].filter(Boolean).join(' ')}</code>}</div><small>{g.directIds?.includes(id)?'Direct':'Related'}</small></div>
     })}</div>
   })}
   {!!g.scope.documents.filter(id=>!g.docs.includes(id)).length&&<div className="ch-group"><h3>Related documents</h3>
    {m.docs.filter(d=>g.scope.documents.includes(d.id)&&!g.docs.includes(d.id)).map(d=><a key={d.id} className="ch-doc" href={d.url}>{d.title} ↗</a>)}</div>}
   {!!g.scope.code.length&&<div className="ch-group"><h3>Related files</h3>{g.scope.code.map(path=><code key={path}>{path}</code>)}</div>}
  </>}
 </>
}
