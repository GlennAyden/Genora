import React,{useId,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {CodeBrowser} from './code-browser.jsx'
import {Icon} from './studio-icon.jsx'
import {recordURL} from './record-links.mjs'
import {stackComparison} from './stack-comparison.mjs'
import {TaskOrigins} from './task-trace.jsx'
import {milestoneURL} from './task-trace.mjs'
import {requirementsURL} from './requirements-model.mjs'
import {integrationLink} from './engineering-route.mjs'
import {flowIndex,flowSearch,flowTrace,foldMap,kindName,flowFrame,flowCounts,caption,titleCase,certainty} from './flow-canvas.mjs'
import './flow-canvas.css'

const icons={
 screen:'M3 4h18v13H3zM12 17v4M8 21h8',
 component:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 event:'M5 3l15 9-7 1-4 7L5 3zM14 14l6 6',
 action:'M14 2L4 14h7l-1 8 10-12h-7l1-8Z',
 api:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c-5 4-5 14 0 18 5-4 5-14 0-18Z',
 handler:'M8 6l-6 6 6 6M16 6l6 6-6 6M10 21l4-18',
 service:'M4 4h16v6H4zM4 14h16v6H4zM7 7h1m-1 10h1',
 query:'M4 5h16M4 10h9M4 15h5M19 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm-1 2 4 4',
 table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
 branch:'M12 2l10 10-10 10L2 12zM12 8v4m0 3v.3',
 unknown:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
 minus:'M5 12h14',plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18L18 6',
 fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 9h6v6H9z',
 expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 collapse:'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6'
}
function Glyph({name}){
 return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75"
  width="17" height="17" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>
}
const describe=n=>[caption(n),n.label,titleCase(n.confidence),n.source||n.recordId||n.id].join(' · ')
function Confidence({value}){
 return <span className="fc-status" data-confidence={value}><i aria-hidden="true"/>{titleCase(value)}</span>
}

function Search({index,pick}){
 const [open,toggle]=useState(false),[term,edit]=useState(''),[cursor,set]=useState(0)
 const [count,more]=useState(32),box=useRef(),id=useId()
 const matches=useMemo(()=>flowSearch(index,term),[index,term])
 const selected=Math.min(cursor,matches.length-1)
 function reset(){
  toggle(false);edit('');set(0);more(32)
 }
 function choose(node){
  if(node){reset();pick(node.id,true)}
 }
 useLayoutEffect(()=>{
  if(open)box.current?.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})
 },[open,selected,term])
 function keys(e){
  if(e.key==='Escape'&&(open||term)){e.preventDefault();e.stopPropagation();reset()}
  else if(e.key==='Enter'&&open){e.preventDefault();choose(matches[selected])}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   const next=Math.max(0,Math.min(matches.length-1,selected+(e.key==='ArrowDown'?1:-1)))
   toggle(true);more(Math.max(count,next+1));set(open?next:0)
  }
 }
 return <div className="fc-search">
  <Icon name="search"/>
  <input type="search" role="combobox" aria-autocomplete="list" aria-expanded={open}
   aria-label="Search flow" placeholder="Search nodes, files, columns…" value={term}
   aria-controls={open?id:undefined} aria-activedescendant={open&&selected>=0?id+'-'+selected:undefined}
   onKeyDown={keys} onFocus={()=>toggle(true)} onClick={()=>toggle(true)}
   onBlur={()=>toggle(false)} onChange={e=>{edit(e.target.value);set(0);more(32);toggle(true)}}/>
  {open&&<div className="fc-options">
   <div role="listbox" id={id} ref={box} aria-label="Matching flow nodes"
    onMouseDown={e=>e.preventDefault()}
    onScroll={e=>{const el=e.currentTarget
     if(el.scrollHeight-el.scrollTop-el.clientHeight<60&&count<matches.length)more(count+32)
    }}>
    {matches.slice(0,count).map((node,i)=><div role="option" id={id+'-'+i}
     aria-selected={selected===i} key={node.id} data-flow-result={node.id} title={describe(node)}
     onClick={()=>choose(node)} aria-setsize={matches.length} aria-posinset={i+1}>
     <Glyph name={node.kind}/><div><strong>{node.label}</strong>
     <span>{caption(node)} · {node.recordId||node.id}</span>
     {node.source&&<code>{node.source}</code>}</div>
    </div>)}
   </div>
   <small role="status">{matches.length?matches.length+' matching '+(matches.length===1?'node':'nodes'):'No matching nodes'}</small>
  </div>}
 </div>
}

function Lines({layout,trace,active}){
 const marker='flow'+useId().replace(/\W/g,'')
 return <svg aria-hidden="true" className="fc-lines" width={layout.width} height={layout.height}>
  <defs>{certainty.map(level=><marker key={level} id={marker+level} markerWidth="9" markerHeight="10" refX="8" refY="5"
   orient="auto" markerUnits="userSpaceOnUse"><path data-confidence={level} fill="currentColor" d="M0 0 9 5 0 10Z"/></marker>)}</defs>
  <g transform={'translate('+layout.dx+','+layout.dy+')'}>
   {layout.links.map(({edge,path,shared,points,capacity,labelX,labelY})=>{
    const near=active===edge.from||active===edge.to
    const names=edge.relations.map(r=>r.label).join(' · ')
    return <g key={edge.id} data-muted={!trace.links.has(edge.id)} data-adjacent={near}>
     {!shared&&<path d={path} stroke="var(--canvas)" strokeWidth={6}/>}
     <path d={path} stroke="currentColor" data-flow-from={edge.from} data-flow-to={edge.to}
      data-confidence={edge.confidence} markerEnd={'url(#'+marker+edge.confidence+')'}><title>{names}</title></path>
     <circle cx={points[0].x} cy={points[0].y} r="2.5" fill="currentColor"/>
     {near&&names.length<=capacity&&<text x={labelX} y={labelY-7} textAnchor="middle">{names}</text>}
    </g>
   })}
  </g>
 </svg>
}

function Node({card,layout,muted,selected,pick}){
 const {node:n,position,width,height}=card
 const context=n.columns.length?n.columns.join(', '):n.source.split(/[\\/]/).pop()||n.recordId||n.id
 return <button type="button" data-flow-node={n.id} data-kind={n.kind} data-confidence={n.confidence} data-outcome={n.outcome}
  data-muted={muted} aria-pressed={selected} aria-label={describe(n)} title={[describe(n),n.detail,n.columns.join(', ')].filter(Boolean).join('\n')}
  onClick={()=>pick(n.id)} style={{left:position.x+layout.dx,top:position.y+layout.dy,width,height}}>
  <span className="fc-kind"><Glyph name={n.kind}/>{caption(n)}
   <i aria-hidden="true" title={titleCase(n.confidence)}/></span>
  <strong>{n.label}</strong>
  <code dir="auto">{context}</code>
 </button>
}

function RecordLink({m,node}){
 const type=node.record?.type,id=node.recordId
 if(!type||!id)return null
 const tab=({endpoints:'contracts',entities:'data',services:'data',implementations:'implementations'})[type]
 const href=tab?integrationLink({tab,id}):recordURL(type,id,m)
 return <a href={href}>{node.record.name||id} <Icon name="open"/></a>
}

function Neighbors({node,index,pick,up}){
 const [limit,more]=useState(8)
 const links=up?node.incoming:node.outgoing
 return <div className="fc-side">
  <h3>{up?'Upstream':'Downstream'} · {links.length}</h3>
  {links.length===0&&<small>No {up?'incoming':'outgoing'} links in this map.</small>}
  {links.slice(0,limit).map(edge=>{
   const target=index.byId.get(up?edge.from:edge.to)
   return <div key={edge.id}>
    <button type="button" data-flow-neighbor={target.id} onClick={()=>pick(target.id,true)} title={describe(target)}>
     <Glyph name={target.kind}/><span>{target.label}</span><Icon name="arrow"/>
    </button>
    {edge.relations.map((r,i)=><small key={i}>{r.label} · {titleCase(r.confidence)}{r.origin&&' · '+titleCase(r.origin)}</small>)}
   </div>
  })}
  {limit<links.length&&<button type="button" onClick={()=>more(limit+16)}>Show more ({links.length-limit})</button>}
 </div>
}

function Suggestions({paths,pick,node}){
 const [limit,more]=useState(4)
 if(!paths?.length)return null
 return <details className="fc-paths">
  <summary>Suggested paths · {paths.length}</summary>
  <p>Static proposals through this node. Check the conditions and runtime results before recording a path.</p>
  {paths.slice(0,limit).map(({steps,confidence,conditions,observations},i)=><div key={i} data-flow-path={i}>
   <Confidence value={confidence}/>
   {observations.map((e,j)=><small key={j}>Local report · HTTP {e.status} · {titleCase(e.result)}{e.reviewer&&' · '+e.reviewer}</small>)}
    <ol>{steps.map((item,j)=><li key={j}>
    {j>0&&<Icon name="arrow"/>}
    {node.id===item.id?<strong>{item.label}</strong>:
     <button type="button" onClick={()=>pick(item.id,true)} title={describe(item)}>{item.label}</button>}
    {conditions.has(item.id)&&<small>{conditions.get(item.id)}</small>}
   </li>)}</ol>
  </div>)}
  {limit<paths.length&&<button type="button" onClick={()=>more(limit+4)}>Show more paths ({paths.length-limit})</button>}
 </details>
}

function Comparison({m,node}){
 const {baseline,plans,actual,results,changes,blockers,revision}=useMemo(()=>stackComparison(m,node),[m,node])
 const link=(type,id)=><a key={id} href={recordURL(type,id,m)}>{id}</a>
 return <section className="fc-comparison" aria-label="Plan and implementation">
  <div>
   <h3>Baseline &amp; plan</h3>
   {baseline.map(ref=><span key={ref}><b>Existing</b> · index {ref}</span>)}
   {plans.map(p=><span key={p.changeId+'-'+p.taskId}><b>Planned</b> · {link('changes',p.changeId)} · <a href={requirementsURL({id:p.requirementId})}>{p.requirementId}</a> · <a href={milestoneURL(m.tasks.find(t=>t.id===p.taskId))}>{p.taskId}</a></span>)}
   {node.record&&['recorded','observed'].includes(node.confidence)&&<TaskOrigins m={m} id={node.recordId} exclude={plans.map(p=>p.taskId)}/>}
   {!baseline.length&&!plans.length&&<small>Unknown · no linked baseline or plan.</small>}
  </div>
  <div>
   <h3>Implementation &amp; proof</h3>
   {actual.length>0&&<span><b>Implemented</b> · source evidence</span>}
   {actual.map((ref,i)=><code key={i}>{ref}</code>)}
   {!actual.length&&<small>Implementation unknown</small>}
   {results.length>0&&<small>Test revision · {revision||'Unknown'}</small>}
   {results.map((row,i)=><div key={i} data-stack-result={row.state}>
    <span><b>{row.state}</b> · {link('cases',row.caseId)}</span>
    <small>{[row.platformId,row.device,row.environment,row.revision].filter(Boolean).join(' · ')}</small>
    {row.evidenceIds.map(id=>link('evidence',id))}
   </div>)}
   {!results.length&&<small>No direct test results</small>}
  </div>
  <div>
   <h3>Differences &amp; blockers</h3>
   {changes.map((msg,i)=><span key={i}><b>Changed</b> · {msg}</span>)}
   {blockers.map((msg,i)=><span key={i}><b>Blocked</b> · {msg}</span>)}
   {!changes.length&&!blockers.length&&<small>No recorded differences or blockers.</small>}
  </div>
 </section>
}

function Inspector({m,index,node,pick}){
 return <details data-flow-inspector={node.id} open>
  <summary>{caption(node)} · {node.label}</summary>
  <div className="fc-detail">
   <div className="fc-evidence">
    <Confidence value={node.confidence}/>
    {node.detail&&caption(node)!==node.detail&&<span>{node.detail}</span>}
    {node.source&&<code>{node.source}</code>}
    <code>{node.id}</code>
    {node.recordId&&!node.record&&node.recordId!==node.id&&<code>{node.recordId}</code>}
    <RecordLink {...{m,node}}/>
    {!!node.columns.length&&<span>Columns · {node.columns.join(', ')}</span>}
   </div>
   <Neighbors {...{node,index,pick}} up/>
   <Neighbors {...{node,index,pick}}/>
  </div>
  <Comparison {...{m,node}}/>
  <Suggestions paths={index.suggestions.get(node.id)} {...{node,pick}}/>
 </details>
}

const directions=[['both','Both'],['upstream','Upstream'],['downstream','Downstream']]
function Tool({label,glyph,disabled,run,children}){
 return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={run}>
  {glyph&&<Glyph name={glyph}/>}{children}
 </button>
}

function Workspace({m,index,focus,onFocus,expanded,expand,direction,follow}){
 const [manual,zoom]=useState()
 const [size,measure]=useState({width:0,height:0})
 const drag=useRef(),surface=useRef(),change=useRef()
 const match=index.byId.get(focus)
 const node=match||index.byId.get(index.defaultId)
 const active=node?.id
 const [revealed,reveal]=useState()
 const trace=useMemo(()=>flowTrace(index,active,active?direction:'both',revealed),[index,active,direction,revealed])
 const subset=index.large?trace:undefined
 const [collapsed,collapse]=useState(new Set()),[shown,showLinks]=useState(12)
 const fold=useMemo(()=>foldMap(index,collapsed,active),[index,collapsed,active])
 const vertical=size.width>0&&size.width<=600
 const layout=useMemo(()=>flowFrame(fold.model,subset,vertical),[fold,subset,vertical])
 const fit=Math.min(1,size.width/layout.width,size.height/layout.height)||1
 const scale=manual==='fit'?fit:manual??Math.max(.8,fit)
 const min=Math.min(.4,fit)
 const target=()=>Array.from(surface.current?.querySelectorAll('[data-flow-node]')||[]).find(el=>el.dataset.flowNode===active)
 useLayoutEffect(()=>{
  const area=surface.current
  function resize(){
   const width=area.clientWidth,height=area.clientHeight
   measure(old=>old.width===width&&old.height===height?old:{width,height})
  }
  resize()
  const observer=new ResizeObserver(resize)
  observer.observe(area)
  return ()=>observer.disconnect()
 },[])
 useLayoutEffect(()=>{
  const area=surface.current
  if(change.current){
   const {x,y}=change.current
   change.current=null
   area.scrollTo(x*scale-area.clientWidth/2,y*scale-area.clientHeight/2)
   return
  }
  const el=target()
  if(!el)return
  const bounds=el.getBoundingClientRect(),view=area.getBoundingClientRect()
  if(bounds.left<view.left||bounds.right>view.right||bounds.top<view.top||bounds.bottom>view.bottom)
   area.scrollBy(bounds.left-view.left+(bounds.width-area.clientWidth)/2,bounds.top-view.top+(bounds.height-area.clientHeight)/2)
 },[active,layout,scale,size,manual])
 function setScale(value){
  if(value===manual)return
  const area=surface.current
  const layer=area.querySelector('.fc-layer').getBoundingClientRect(),view=area.getBoundingClientRect()
  change.current={x:(view.left+area.clientWidth/2-layer.left)/scale,y:(view.top+area.clientHeight/2-layer.top)/scale}
  zoom(value)
 }
 function pick(id,move=false,pin){
  reveal(pin)
  if(!id){follow('both');collapse(new Set())}
  onFocus(id)
  if(move)requestAnimationFrame(()=>{
   const el=Array.from(surface.current?.querySelectorAll('[data-flow-node]')||[]).find(button=>button.dataset.flowNode===id)
   if(el){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest'})}
  })
 }
 const counts=flowCounts(index,layout)
 const cut=layout.nodes.length<trace.nodes.size||layout.links.length<trace.links.size
 const title=node?trace.nodes.size+' of '+index.nodes.length+' nodes in trace':index.nodes.length+(index.nodes.length===1?' node':' nodes')
 return <div className="fc-workspace">
  <div className="fc-title">
   <h2>Full-stack canvas</h2>
   <span role="status">{title} · {trace.links.size} {trace.links.size===1?'link':'links'}</span>
   {focus&&<button type="button" onClick={()=>pick('')}>{index.large?'Reset focus':'Clear focus'}</button>}
  </div>
  {!!focus&&!match&&<p role="status">That node is unavailable in this scope.</p>}
  <div className="fc-tools">
   <Search {...{index,pick}}/>
   <div role="group" className="fc-directions" aria-label="Trace direction">
    {directions.map(([id,label])=><button type="button" data-flow-direction={id} key={id}
     title={active?label:'Choose a node to trace its links'} disabled={!active} aria-pressed={(active?direction:'both')===id}
     onClick={()=>follow(id)}>{label}</button>)}
   </div>
   <div role="group" className="fc-zoom" aria-label="Canvas controls">
    <Tool label="Zoom out" glyph="minus" run={()=>setScale(Math.max(min,scale/1.25))} disabled={scale<=min}/>
    <Tool label="Actual size" run={()=>setScale(1)}><output aria-label="Flow zoom">{Math.round(scale*100)}%</output></Tool>
    <Tool label="Zoom in" glyph="plus" run={()=>setScale(Math.min(2.5,scale*1.25))} disabled={scale>=2.5}/>
    <Tool label="Fit flow" glyph="fit" run={()=>setScale('fit')}>Fit</Tool>
    <Tool label={expanded?'Exit full screen':'Full screen'} glyph={expanded?'collapse':'expand'} run={()=>expand(!expanded)}/>
   </div>
  </div>
  {!!fold.groups.length&&<details className="fc-limits" data-fold="">
   <summary>Group visibility · {fold.hidden.size} hidden · {fold.links.length} links</summary>
   <div className="fc-fold">
    {fold.groups.map(([key,count])=><button key={key} type="button" aria-pressed={collapsed.has(key)}
     onClick={()=>{const next=new Set(collapsed);if(!next.delete(key))next.add(key);collapse(next);showLinks(12)}}>
     {collapsed.has(key)?'Expand':'Collapse'} {key} · {count}</button>)}
   </div>
   {!!fold.hidden.size&&<p>Selected node stays visible. Reveal a link to expand its group.</p>}
   {fold.links.slice(0,shown).map(edge=><button type="button" className="fc-reveal" key={edge.id}
     data-reveal-from={edge.from} data-reveal-to={edge.to}
     onClick={()=>{
      const next=new Set(collapsed)
      for(const id of [edge.from,edge.to]){
       const n=index.byId.get(id)
       next.delete(n.group||kindName(n.kind))
      }
      collapse(next);follow('both');pick(edge.to,true,edge)
     }}>
    {index.byId.get(edge.from).label} → {index.byId.get(edge.to).label} · {edge.relations.map(r=>r.label).join(', ')}</button>)}
   {fold.links.length>shown&&<button type="button" onClick={()=>showLinks(shown+24)}>Show more connections</button>}
  </details>}
  <details className="fc-limits" data-flow-counts="">
   <summary>Map coverage · {counts.visibleNodes} nodes in view</summary>
   {index.scope&&<div>Scope · {index.scope}{index.partial?' · Partial coverage':''}</div>}
   {index.evidenceRevision&&<div title={index.evidenceRevision}>Flow revision · {index.evidenceRevision.slice(0,12)}</div>}
   {index.revision&&<div title={index.revision}>Code revision · {index.revision.slice(0,12)}</div>}
   {counts.selected!=null&&<div>Source files inspected · {counts.inspected??'Unknown'} of {counts.selected}</div>}
   {counts.symbols!=null&&<div>Code graph · {counts.symbols} symbols · {counts.relations??'Unknown'} relationships</div>}
   {!!index.languages.length&&<details data-flow-languages="">
    <summary>Language coverage · {index.languages.length} file types</summary>
    <ul>{index.languages.map((row,i)=><li key={row.ext+i}>
     <strong>{row.name} ({row.ext})</strong> · {row.parser==='unavailable'?'Inventory only':row.parser+' parser'}
     <div>{row.parsed??'Unknown'} of {row.selected??'unknown'} parsed · {row.declarations??'Unknown'} declarations · {row.calls??'Unknown'} calls · {row.unresolved??'Unknown'} unresolved</div>
     <small>Framework analysis · {row.framework}</small>
    </li>)}</ul>
   </details>}
   <div>Application flow · {counts.flowNodes} nodes · {counts.flowEdges} connections · {counts.paths??'Unknown'} published paths</div>
   <div>Canvas view · {counts.visibleNodes} nodes · {counts.visibleLinks} links</div>
  </details>
  {cut&&<p role="status">Showing {layout.nodes.length} of {trace.nodes.size} nodes and {layout.links.length} of {trace.links.size} links in this trace. Search or follow a neighbor to inspect the rest.</p>}
  <div data-flow-viewport="" role="region" tabIndex={0} ref={surface} aria-label="Flow map. Drag or use arrow keys to pan."
   onPointerDown={e=>{
    if(e.pointerType==='touch'||e.button!==0||e.target.closest('button'))return
    const area=e.currentTarget
    drag.current={x:area.scrollLeft+e.clientX,y:area.scrollTop+e.clientY}
    area.setPointerCapture(e.pointerId)
   }} onPointerMove={e=>{
    if(drag.current&&e.currentTarget.hasPointerCapture(e.pointerId))
     e.currentTarget.scrollTo(drag.current.x-e.clientX,drag.current.y-e.clientY)
   }} onLostPointerCapture={()=>{drag.current=null}}>
   <div className="fc-extent" style={{width:layout.width*scale,height:layout.height*scale}}>
    <div className="fc-layer" style={{width:layout.width,height:layout.height,transform:'scale('+scale+')'}}>
     <Lines {...{layout,trace,active}}/>
     {layout.nodes.map(card=><Node key={card.node.id} {...{card,layout,pick}}
      selected={card.node.id===active} muted={!trace.nodes.has(card.node.id)}/>)}
    </div>
   </div>
  </div>
  <div className="fc-legend">
   {certainty.map(value=><Confidence key={value} value={value}/>)}
   <span>{node?'Static map · Arrows show link direction':'Select a node to trace its links'}</span>
  </div>
  {node&&<Inspector key={node.id} {...{node,index,m,pick}}/>}
 </div>
}

export function FlowCanvas({m,flow,focus,onFocus,initial}){
 const index=useMemo(()=>flowIndex(flow,m),[flow,m])
 const panel=useRef(),launch=useRef(),[expanded,expand]=useState(false)
 const [direction,follow]=useState('both')
 useLayoutEffect(()=>{
  if(!panel.current)return
  if(expanded){
   panel.current.showModal()
   panel.current.querySelector('[aria-label="Exit full screen"]')?.focus({preventScroll:true})
  }else if(panel.current.open){
   panel.current.close()
   launch.current?.querySelector('[aria-label="Full screen"]')?.focus({preventScroll:true})
  }
 },[expanded])
 const content=<Workspace {...{m,index,focus,onFocus,expanded,expand,direction,follow}}/>
 return <section data-flow-canvas="" aria-label="Full-stack canvas" ref={launch}>
  <CodeBrowser flow={flow} initial={initial} onFocus={onFocus}/>
  {index.nodes.length?<>
   {!expanded&&content}
   <dialog className="fc-dialog" ref={panel} aria-label="Full-stack canvas" onCancel={()=>expand(false)}>
    {expanded&&content}
   </dialog>
  </>:<><h2>Full-stack canvas</h2><p>No mapped screens, operations or data sources in this scope.</p></>}
  {!!index.limits.length&&<details className="fc-limits">
   <summary>Scope and limits · {index.limits.length}</summary>
   <ul>{index.limits.map((item,i)=><li key={i}>{item}</li>)}</ul>
  </details>}
 </section>
}
