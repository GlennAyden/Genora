import React,{useState} from 'react'
import {Button,Details,Records,Row,Empty,useWorkspace} from './workspace-ui.jsx'
import {label,link} from './workspace-route.mjs'
import {scenarioURL} from './simulation-route.mjs'
import {InspectorPanel,InspectorAction as Action,Connections} from './workspace-architecture-panels.jsx'
import {adjacent,neighbors} from './workspace-architecture-graph.mjs'

function ScenarioCopy({summary}){
 const [status,setStatus]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(summary);setStatus('Copied')}
  catch{setStatus('Select the summary to copy it manually.')}
 }
 return <><p>{summary}</p><Button onClick={copy}>Copy summary</Button><small role="status">{status}</small></>
}

// Potential effects are scoped to two hops. Only the chains view implies direction.
export function Impact({node,index,mode,href,limits,search}){
 const {data,open,params}=useWorkspace()
 const col=node.record?.columns?.find(c=>c.name===params.get('column'))
 const title=label(col)||node.title
 const direct=adjacent(index,node.id)
 const seen=new Set([node.id,...direct.map(n=>n.id)])
 const branches=direct.slice(0,2).map(first=>{
  const next=adjacent(index,first.id).find(n=>!seen.has(n.id))
  if(next)seen.add(next.id)
  return {first,next}
 })
 const detail=n=>open(n.title,<><Details record={n.record||n}/><Row title="Project map" href={link('Architecture',null,n.id)}/>
 <Row title="Change target" href={link('Architecture','Impact',n.id)}/></>)
 const chains=href({mode:'Chains'}),edit=scenarioURL('25',node.id,{action:'change',field:col?.name})
 const effect=(n,title)=><button onClick={()=>detail(n)}><small>{title}</small>{n.title}<span>→</span></button>
 const scenario=<><Details record={{target:node.id,column:col?.name,action:'Modify',scope:'Scenario only',connections:direct.length}}/>
 <Button href={edit}>Edit scenario　↗</Button></>
 const graph=<div className="am-effects">
 <button onClick={search}><small>Target　/　{col?'Column':node.kind}</small>{title}</button>
 {branches.length?<div>{branches.map(({first,next})=><div key={first.id}>{effect(first,'Direct')}{next&&effect(next,'Indirect')}</div>)}</div>:
 <Empty>No recorded connections</Empty>}
 <p>{col?'Column selected. Connections are scoped to the table. ':''}This view groups potential effects. Open Chains to inspect the mapped dependencies and direction.</p>
 </div>
 return <div className="am-workspace">
 <div className="am-board am-impact">
 <div className="gw-between"><b className="gw-note">Simulation　/　Mapped dependencies</b><button onClick={search}>Filters　↗</button></div>
 {mode==='Chains'?<Connections edges={neighbors(index,node.id)} index={index} select={detail} selected={node.id}/>:
 mode==='What-if'?<div>{scenario}</div>:
 mode==='Compatibility'?<div><h2>Compatibility</h2><Records rows={data.architecture.issues.filter(i=>seen.has(i.targetId)).map(i=>({...i,name:i.message}))}/></div>:graph}
 <div className="gw-between"><a href={link('Knowledge','Registry',node.id)}>Current relationships</a><a href={chains}>Trace chains</a>
 <button onClick={limits}>Scope and limits　↗</button></div></div>
 <InspectorPanel kind="What-if　/　Modify" title={title} action="Change target" onAction={search} node={node} status="Suggested">
 <Action title={title} detail="Scenario only" href={href({mode:'What-if'})}/>
 <Action title="Compatibility" detail="Inspect affected clients" href={href({mode:'Compatibility'})}/>
 <Action title="Regression" detail="Tests and coverage gaps" href={link('Quality','Retest')}/>
 <Action title="Readiness" detail="Release considerations" href={link('Releases','Readiness')}/>
 <Action title="Copy scenario" detail="Review transferable summary" onClick={()=>open('Copy scenario',<><ScenarioCopy summary={title+' · Modify · '+direct.length+' direct dependencies'}/>{scenario}</>)}/>
 <Action title="Development" detail="Prepare proposal only" href="?view=Tasks"/>
 <Button kind="primary" href={edit}>Edit scenario<span>↗</span></Button>
 </InspectorPanel></div>
}
