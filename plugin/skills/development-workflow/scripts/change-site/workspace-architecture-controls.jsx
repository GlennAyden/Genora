import React,{useState} from 'react'
import {Button,Panel,Empty,Details,Pager,Records,Row,useWorkspace} from './workspace-ui.jsx'
import {label,labels,link} from './workspace-route.mjs'
import {integrationLink} from './engineering-route.mjs'
import {presets} from './workspace-architecture-graph.mjs'
import {MapLimits} from './workspace-architecture-panels.jsx'

export function Choices({children,actions,detail}){
 return <div className="am-choices"><p>{detail}</p><div>{children}</div><div className="gw-bar">{actions}</div></div>
}
export function LayerPicker({kind,href,search,index}){
 const {open,data}=useWorkspace()
 const choose=(key,title)=> <Row key={key} title={title} note={key===kind?'Selected':null} href={href({layer:key},null)}/>
 return <Choices detail="Select a preset to narrow the map. Badges distinguish known links and missing evidence."
 actions={<><Button onClick={search}>Explorer</Button><Button href={href({mode:'list'})}>List view</Button>
 <Button onClick={()=>open('Evidence',<MapLimits a={data.architecture}/>)}>Evidence</Button></>}>
 {Object.keys(presets).slice(0,3).map(key=>choose(key,key))}
 <Row title="Unmapped" detail="Review unresolved links" onClick={()=>open('Unmapped',<MapLimits a={data.architecture}/>)}/>
 {choose('Product + UI','Product + UI')}{choose('','All objects')}
 {Array.from(index.byKind,([k,count])=>choose(k,k+' · '+count))}
 </Choices>
}
export function Navigator({view,cameraRef,layers,expand,wide}){
 const {close}=useWorkspace()
 function zoom(action){cameraRef.current?.(action);close()}
 return <Choices detail="Jump between areas at a fixed scale. Use Fit to return to the overview."
 actions={<><Button onClick={()=>zoom('fit')}>Fit</Button><Button onClick={()=>zoom('native')}>1:1 view</Button>
 <Button onClick={expand}>{wide?'Collapse':'Expand'}</Button><Button onClick={layers}>Layers</Button></>}>
 {view.objects.map(n=><Row key={n.id} title={n.title} detail={n.kind} onClick={()=>zoom(n)}/>)}
 </Choices>
}
export function Handoff({node,connections,limits}){
 const {close,open}=useWorkspace()
 const id=node?.id
 return <Choices detail="Selected object　·　Review the source before sharing."
 actions={<><Button kind="selected" onClick={close}>Back to object</Button>
 <Button href={integrationLink({tab:'handoff',id})}>Context Builder</Button>
 <Button href={link('Quality','Review')}>Review</Button></>}>
 {node&&<Row title="Selected record" detail={node.title} onClick={()=>open(node.title,<Details record={node.record||node}/>)}/>}
 <Row title="Source" detail="Check mapping confidence" onClick={limits}/>
 {node?.screen&&<Row title="Linked design" detail={label(node.screen)} href={link('Design','Preview',node.screen.id)}/>}
 <Row title="Tests" detail="Tests and evidence" href={link('Quality','Cases & evidence')}/>
 <Row title="Technical context" href={link('Architecture','Full-stack',id)}/>
 {node&&<Row title="Connected work" onClick={connections}/>}
 <Row title="Operations" href={link('Operations')}/>
 </Choices>
}

const inventoryFilters=['All layers','Frontend','Source','Platforms','Stack','Coverage']
const groups={Frontend:['screen','action','implementation','component'],Platforms:['target','implementation'],Stack:['api','service','table','module','binding']}
const categories={api:'Contract',table:'Table',implementation:'Implementation',service:'Service'}
const displayType=kind=>Object.hasOwn(categories,kind)?categories[kind]:kind[0]?.toUpperCase()+kind.slice(1)
const priority=kind=>['implementation','api','service','table'].indexOf(kind)+1||10
export function InventoryTable({rows,kind,href,search,filters,handoff,limits}){
 const {params,data,open}=useWorkspace(),a=data.architecture
 const [offset,jump]=useState(0)
 const mode=inventoryFilters.find(s=>s===params.get('mode'))||inventoryFilters[0]
 const group=Object.hasOwn(groups,mode)?groups[mode]:null
 const items=rows.filter(n=>(!kind||n.kind===kind)&&(!group||group.includes(n.kind))&&
  (mode!=='Source'||n.source||n.code||n.path)&&(mode!=='Coverage'||n.confidence||['test','case'].includes(n.kind)))
  .sort((a,b)=>priority(a.kind)-priority(b.kind))
 const start=offset<items.length?offset:0
 const source=n=>n.record?.columns?n.record.columns.length+' columns':labels([n.record?.method,n.record?.path])||label(n.code)||label(n.record?.source)||label(n.source)||n.id
 const detail=n=>open(n.title,<><Details record={n.record||n}/><Row title="Project map" href={link('Architecture',null,n.id)}/>
 <Row title="View relationships" href={link('Knowledge','Registry',n.id)}/><Row title="Impact" href={link('Architecture','Impact',n.id)}/></>)
 return <><div className="am-options am-inv-options">{inventoryFilters.map((f,i)=><Button key={f} kind={mode===f?'selected':''} href={href({mode:i?f:null,layer:null},null)}>{f}</Button>)}
 <Button onClick={search}>Find</Button><Button onClick={filters}>Search &amp; filters　⌄</Button></div>
 <Panel title="Inventory" css="am-table" action={<button onClick={()=>open('Engineering decisions',<Details record={a.summary}/>)}>Engineering decisions　↗</button>}>
 <div className="am-entry am-columns"><span>Type</span><span>Object</span><span>Source</span><span>Confidence</span></div>
 {items.slice(start,start+8).map(n=><button key={n.id} className="am-entry" data-unknown={!n.confidence||n.confidence==='unknown'} onClick={()=>detail(n)}>
 <span>{displayType(n.kind)}</span><b>{n.kind==='api'&&label(n.record)||n.title}</b><span>{source(n)}</span><span>{label(n.confidence)||'Unknown'}</span><span>Inspect　→</span></button>)}
 {!items.length&&<Empty state={a.availability.graph}>{kind||group?'No matching objects':null}</Empty>}
 <Pager start={start} set={jump} size={8} total={items.length}/>
 <div className="gw-bar"><Button kind="primary" onClick={handoff}>Prepare handoff　↗</Button>
 <Button onClick={limits}>Architecture checks　↗</Button><Button onClick={()=>open('Platform matrix',<Records rows={a.targets}/>)}>Platform matrix　↗</Button>
 <Button href={link('Knowledge')}>Technical references　↗</Button></div></Panel></>
}
