import React from 'react'
import {Button,Details,Empty,Records,Row,useWorkspace} from './workspace-ui.jsx'
import {label,labels,link} from './workspace-route.mjs'
import {InspectorPanel,InspectorAction as Action,Revisions} from './workspace-architecture-panels.jsx'

const array=x=>Array.isArray(x)?x:x?[x]:[]
const columns=n=>array(n?.record?.columns)
const tableId=c=>label(c.references).split('.')[0]
function Entity({table,selected,direction}){
 const {open}=useWorkspace()
 const pk=array(table.record?.primaryKey)
 return <div data-direction={direction} className={'am-entity'+(selected?' am-current':'')}>
 <a href={link('Architecture','Database',table.id)}>{table.title}　↗</a>
 {columns(table).map((col,i)=><button key={i} onClick={()=>open(table.title+'.'+label(col),<><Details record={col}/>
 <Row title="Simulate column impact" href={link('Architecture','Impact',table.id,{column:col.name})}/></>)}>
 <b>{label(col)}</b><span>{col.type}</span><span>{pk.includes(col.name)?'PK ':''}{col.references?'FK':''}</span></button>)}
 {!columns(table).length&&<Empty>No columns recorded</Empty>}
 </div>
}

export function Schema({node,index,mode,expand,wide,find,fields,changes,operations}){
 const {data,open}=useWorkspace(),a=data.architecture
 const cols=columns(node),foreign=cols.filter(c=>c.references)
 const refs=new Set(foreign.map(tableId))
 const tables=a.entities.filter(e=>!e.ambiguous&&e.id!==node.id&&(refs.has(e.id)||e.columns?.some(c=>tableId(c)===node.id)))
  .map(t=>index.nodes.get(t.id)).filter(Boolean)
 const showReferences=()=>open('Column references',<>
 {foreign.map((c,i)=><Row key={i} title={label(c)} detail={label(c.references)}
 href={index.nodes.has(tableId(c))?link('Architecture','Database',tableId(c)):undefined}/>)}
 {!foreign.length&&<Empty>No foreign keys recorded</Empty>}
 <Details record={{primaryKey:node.record?.primaryKey}}/></>)
 const usage=()=>open('Data usage',<Records rows={operations} select={r=>open(label(r),<Details record={r}/>)}/>)
 const visual=mode==='Schema changes'?<Revisions a={a} rev="Before"/>:mode==='Data usage'?
 <div><Records rows={operations} select={r=>open(label(r),<Details record={r}/>)}/></div>:
 <div className="am-entities">
 <Entity table={node} selected/>
 {!!tables.length&&<div>{tables.map(table=><Entity key={table.id} table={table} direction={refs.has(table.id)?'out':'in'}/>)}</div>}
 </div>
 return <div className={'am-workspace'+(wide?' am-wide':'')}>
 <div className="am-board am-schema">
 <div className="gw-between"><b className="gw-note">Entity relationships　/　{1+tables.length} {tables.length?'tables':'table'}</b>
 <Button onClick={showReferences}>Keys</Button><button onClick={showReferences}>Column references　↗</button></div>
 {visual}
 <small>PK　Primary key　　 FK　Foreign key</small>
 <div className="gw-between"><button onClick={expand}>{wide?'Exit full screen':'Fit & zoom'}</button>
 {operations.slice(0,2).map(r=><a key={r.id} href={link('Architecture','Backend',r.id)}>{r.method||label(r)}　↗</a>)}
 <a href={link('Knowledge','Registry',node.id)}>View relationships　↗</a></div>
 </div>
 <InspectorPanel kind="Table" title={node.title} action="Source & schema" onAction={()=>open(node.title,<Details record={node.record||node}/>)} node={node}>
 <Action title={cols.length+' columns'} detail="Types and constraints" onClick={fields}/>
 <Action title="Key references" detail={foreign.length+' foreign keys'} onClick={showReferences}/>
 <Action title="Operations" detail={labels(operations)||'No operations recorded'} onClick={usage}/>
 <Action title="Usage" detail={node.title} onClick={usage}/>
 <Action title="Schema changes" detail="Local, planned and actual" onClick={changes}/>
 <Action title="Index & access rules" detail="Check available sources" onClick={()=>open('Index & access rules',<Details record={{indexes:node.record?.indexes,constraints:node.record?.constraints}}/>)}/>
 <Button kind="primary" onClick={fields}>Simulate column impact<span>↗</span></Button>
 </InspectorPanel></div>
}
