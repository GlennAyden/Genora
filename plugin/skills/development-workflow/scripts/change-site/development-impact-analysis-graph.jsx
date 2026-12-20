import React from 'react'

const padded=n=>String(n).padStart(2,'0')
const names=node=>node.targets.map(t=>t.name).join(' + ')
function type(node){
 if(node.kind==='test')return [names(node),'test'].filter(Boolean).join(' ')
 if(node.kind==='table')return 'Data'
 if(node.kind==='gap')return 'Unsourced'
 if(node.kind==='field'&&node.confidence==='proposed')return 'Proposed field'
 return node.kind
}

export function displayGraph(page,demo){
 const visible=new Set(page.selection.visibleIds)
 const edgeIds=new Set(page.selection.edgeIds)
 const index=new Map(page.nodes.map((n,i)=>[n.id,i+1]))
 const nodes=page.nodes.filter(n=>visible.has(n.id))
 const edges=page.edges.filter(e=>edgeIds.has(e.id))
 const outgoing=new Map(nodes.map(n=>[n.id,[]]))
 for(const e of edges)outgoing.get(e.from.id)?.push(e)
 const example=demo&&page.example===true
 const related=new Set(page.paths.filter(p=>p.confirmed).map(p=>p.end.id))
 return {nodes,edges,outgoing,index,example,related,total:page.nodes.length,focus:page.selection.focus}
}

const direction=e=>e.directed?'→':'↔'
const relation=e=>[e.from.id,direction(e),e.to.id,'·',e.label].join(' ')
const confidence=e=>e.confirmed?e.confidence:e.confidence==='proposed'?'proposed':'unconfirmed'
function nodeProps(n,graph,inspect){
 const number=graph.index.get(n.id)
 return {'data-impact-node':n.id,'data-impact-number':number,'data-return':'impact-object-'+n.id,
  'data-confidence':n.confidence,'data-kind':n.kind,'aria-haspopup':'dialog',
  'aria-keyshortcuts':number<=8?String(number):undefined,'aria-current':graph.focus?.id===n.id||undefined,
  'aria-label':[n.id,type(n),n.label,n.status].join(' · '),onClick:()=>inspect(n)}
}

function Card({node:n,graph,inspect}){
 return <button className="gdi-card" {...nodeProps(n,graph,inspect)}>
 <span className="gdi-kind">{padded(graph.index.get(n.id))}  /  {type(n)}</span>
 <strong>{n.label}</strong>
 <span>{n.summary||n.id}</span>
 <span className="gdi-status">{n.status}<span aria-hidden="true">❯</span></span>
 </button>
}

function edgeProps(edge,relationship){
 return {'data-edge-from':edge.from.id,'data-edge-to':edge.to.id,'data-edge-kind':edge.kind,
  'aria-haspopup':'dialog','aria-label':relation(edge)+' · '+confidence(edge),
  'data-return':'impact-edge-'+edge.id,onClick:()=>relationship(edge)}
}

// The illustration has four mapped records, then two checks and two open
// questions. Draw only edges present in the selected projection.
function Playback({graph,inspect,relationship}){
 const {nodes,index,edges}=graph
 const columns=[1,3,5,7,5,3,7,1]
 return <div className="gdi-track">
 {nodes.map(n=>{
  const number=index.get(n.id)
  return <div key={n.id} style={{gridRow:number>4?3:1,gridColumn:columns[number-1]}}>
   <Card node={n} graph={graph} inspect={inspect}/></div>
 })}
 {edges.map(edge=>{
  const a=index.get(edge.from.id),b=index.get(edge.to.id)
  const top=b<=4
  const position=top?{gridRow:1,gridColumn:columns[a-1]+1}:{gridRow:2,gridColumn:columns[b-1]}
  const sameLabel=edges.some(e=>e!==edge&&e.label===edge.label&&index.get(e.to.id)>b)
  return <button key={edge.id} className={'gdi-line '+(top?'gdi-across':'gdi-down gdi-to-'+b)}
   style={position} {...edgeProps(edge,relationship)}>
   <span aria-hidden="true"/>{!top&&!sameLabel&&<b>{edge.label}</b>}
  </button>
 })}
 </div>
}

function ObjectMap({graph,inspect,relationship}){
 return <div className="gdi-objects">
 {graph.nodes.map(n=><div key={n.id}>
 <Card graph={graph} node={n} inspect={inspect}/>
 <div className="gdi-links">{graph.outgoing.get(n.id).map(e=><button key={e.id}
  {...edgeProps(e,relationship)} data-confirmed={e.confirmed}>
  {direction(e)} {e.to.id} · {e.label}<small>{confidence(e)}</small></button>)}</div>
 </div>)}
 </div>
}

export function ImpactGraph(props){
 const {graph}=props
 const playback=graph.example&&graph.index.get(graph.nodes[0]?.id)===1
 return <>
 <div className="gdi-map">
 <div className="gdi-caption">{playback?'Recorded playback path':'Objects in scope'}
 {playback&&<span>Pause　 →　 Save　 →　 Read</span>}</div>
 {playback?<Playback {...props}/>:<ObjectMap {...props}/>}
 </div>
 <div className="gdi-legend">
 <span>Mapped source</span><span>Test coverage</span><span>Proposed or unknown</span>
 <span aria-live="polite">{graph.nodes.length} of {graph.total} objects</span>
 </div>
 </>
}

function exampleLabel(node,graph,phone){
 const edges=graph.outgoing.get(node.id)
 switch(node.kind){
  case 'feature':return phone?'Feature  →  Player screen':'Defines player screen'
  case 'screen':return phone?'Screen  →  Progress API':'Calls Progress API'
  case 'api':return phone?'API  →  lesson_progress':'Writes seconds'
  case 'table':return phone?'Data  →  Playback checks':'Covered by '+edges.filter(e=>e.kind==='coverage').map(e=>e.to.id).sort().join(' / ')
  case 'test':return phone?node.id+'  ·  '+names(node)+'  /  '+node.status:node.needsReview?'Needs device evidence':'Web result only'
  case 'field':return phone?'Schema  ⇢  '+node.status:'Proposed field'
  case 'gap':return phone?'Unknown  ·  '+node.status:'Unlinked hypothesis'
 }
}

function Details({node,graph}){
 const links=graph.outgoing.get(node.id)
 return <span className="gdi-detail">
 <span>{[node.id,names(node),node.summary,node.direct?'Direct':graph.related.has(node.id)?'Indirect':'Context only'].filter(Boolean).join(' · ')}</span>
 {links.map(e=><span key={e.id} data-edge-from={e.from.id} data-edge-to={e.to.id} data-edge-kind={e.kind}>
 {relation(e)} · {confidence(e)}</span>)}
 </span>
}

export function ImpactList({graph,inspect,compact,expand}){
 return <div className="gdi-list">
 <div className="gdi-list-head gdi-not-phone"><span>Objects in scope</span><span>Relationship</span></div>
 <div className="gdi-rows">
 {graph.nodes.map(n=>{
  const caption=type(n).toUpperCase()+'  ·  '+n.status
  const first=graph.outgoing.get(n.id)[0]
  const detail=graph.example?exampleLabel(n,graph):first?relation(first):n.status
  return <div key={n.id} className="gdi-row">
   <button {...nodeProps(n,graph,inspect)}>
   <span>{padded(graph.index.get(n.id))}</span>
   <span><strong>{n.label}</strong>
   <small className="gdi-not-phone">{caption}</small>
   <small className="gdi-phone">{graph.example?exampleLabel(n,graph,true):caption}</small>
   {(!compact||expand||!graph.example)&&<Details node={n} graph={graph}/>}</span>
   <span aria-hidden="true">❯</span></button>
   <span className="gdi-not-phone"><span aria-hidden="true">{first?direction(first):'→'}</span>{detail}</span>
  </div>
 })}
 </div>
 </div>
}
