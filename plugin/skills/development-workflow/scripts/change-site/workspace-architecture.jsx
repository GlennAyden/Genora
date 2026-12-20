import React,{useMemo,useEffect,useRef} from 'react'
import {PageHead,Button,Details,Empty,Panel,Records,Row,useWorkspace} from './workspace-ui.jsx'
import {link,labels,label} from './workspace-route.mjs'
import {graphIndex,centerNode,neighborhood,neighbors,adjacent,inLayer,architectureTabs as tabs} from './workspace-architecture-graph.mjs'
import MapCanvas from './workspace-architecture-canvas.jsx'
import {Inspector,Revisions,MapLimits,Inventory,Connections} from './workspace-architecture-panels.jsx'
import {LayerPicker,Navigator,Handoff,InventoryTable} from './workspace-architecture-controls.jsx'
import {Execution,Backend} from './workspace-architecture-flow.jsx'
import {selectedOperation} from './workspace-architecture-service.mjs'
import {Impact} from './workspace-architecture-impact.jsx'
import {Schema} from './workspace-architecture-schema.jsx'

const revisions=['Before','Planned','Actual']
const sections={
 Backend:['Service map','API & contracts','Operation path','Integrations'],
 Database:['Relationships','Data usage','Schema changes'],
 Impact:['Graph','What-if','Chains','Compatibility','Regression','Readiness']
}
const explorer=['Explorer','Paths','API explorer','Fields','Filters','Scope']
export default function Architecture(){
 const {data,item,tab,params,go,open}=useWorkspace(),a=data.architecture
 const active=tabs.includes(tab)?tab:tabs[0],map=active===tabs[0],cameraRef=useRef(null)
 const index=useMemo(()=>graphIndex(data),[data])
 const rows=useMemo(()=>[...index.nodes.values()],[index])
 const rev=revisions.includes(params.get('rev'))?params.get('rev'):'Actual'
 const mode=params.get('mode'),list=map&&mode==='list',kind=params.get('layer')||''
 const node=rev==='Actual'&&(!item||index.nodes.has(item))?centerNode(index,active,item,kind):null
 const view=useMemo(()=>neighborhood(index,node,kind),[index,node,kind])
 const wide=!!node&&active!=='Inventory'&&!list&&params.get('panel')==='wide'
 function href(patch={},to=item,target=tab){
  return link('Architecture',target,to,{mode,layer:kind,rev:rev==='Actual'?null:rev,panel:wide?'wide':null,column:params.get('column'),...patch})
 }
 const expand=()=>go(href({panel:wide?null:'wide',mode:list?null:mode}))
 useEffect(()=>{
  if(!wide)return
  const exit=e=>{if(e.key==='Escape'&&!document.querySelector('#gw dialog[open]'))go(href({panel:null}))}
  window.addEventListener('keydown',exit)
  return ()=>window.removeEventListener('keydown',exit)
 },[wide,item,params])
 const select=n=>{
  if(node?.id===n.id&&map&&!list){
   if(n.kind==='feature')go(link('Features','Passport',n.id))
   else open(n.title,<Details record={n.record||n}/>)
   return
  }
  const stay=active==='Impact'||(active==='Database'&&['table','entity'].includes(n.kind))||
   (['Backend','Full-stack'].includes(active)&&['api','service','endpoint'].includes(n.kind))
  go(href({mode:null,rev:null,column:null,layer:inLayer(n,kind)?kind:null},n.id,stay?active:null))
 }
 const search=(title='Find an object',items=rows)=>open(title,<Inventory title="Find object" rows={items} select={select} state={a.availability.graph}/>)
 const find=()=>search()
 const compare=()=>open('Revision comparison',<Revisions a={a}/>)
 const limits=()=>open('Scope and limits',<MapLimits a={a}/>)
 const layers=()=>open('Visible layers',<LayerPicker {...{index,kind,href}} search={find}/>)
 const filters=()=>open('Search & filters',<><Row title="All layers" href={href({layer:null,mode:null})}/>
  {[...index.byKind].map(([key,n])=><Row key={key} title={key} note={n} href={href({layer:key,mode:null},null)}/>)}</>)
 const legend=()=>open('Legend',<><Row title="Connections" detail="Arrows follow the recorded direction. Only links between visible objects are drawn."/>
 <Row title="Objects" detail="The map shows up to six connected objects. Use Find object or Inventory to inspect all records." href={link('Architecture','Inventory')}/>
 <MapLimits a={a}/></>)
 const tools=()=>open('Map navigator',<Navigator {...{view,cameraRef,layers,expand,wide}}/>)
 const connections=()=>open('Connected work',<Connections edges={neighbors(index,node.id)} selected={node.id} {...{index,select}}/>)
 const handoff=()=>open('Handoff'+(node?'　/　'+node.title:''),<Handoff {...{node,connections,limits}}/>)
 const related=node?adjacent(index,node.id):[],ids=new Set(related.map(n=>n.id))
 const ops=a.endpoints.filter(r=>!r.ambiguous&&index.nodes.has(r.id))
 const operations=ops.filter(r=>node?.id===r.id||ids.has(r.id))
 const tables=rows.filter(n=>['table','entity'].includes(n.kind))
 const pick=()=>search(active==='Backend'?'API explorer':'Pick action',ops.map(r=>index.nodes.get(r.id)))
 const fields=()=>open('Fields',<Records rows={node?.record?.columns} select={c=>open(label(c),<><Details record={c}/>
 <Row title="Simulate column impact" href={link('Architecture','Impact',node.id,{column:c.name})}/></>)}/>)
 const paths=()=>open('Paths',<Records rows={a.paths.map(p=>({...p,name:p.name||labels(p.nodes)||labels([p.from,p.to])}))}
 select={r=>r.id?go(link('Architecture','Full-stack',r.id)):open(label(r),<><Details record={r}/><Records rows={r.executionPath}/></>)}/>)
 const menu=[find,paths,pick,fields,filters,limits][tabs.indexOf(active)]
 const actions=<>{map?revisions.map(r=><Button key={r} aria-current={rev===r?'true':undefined} kind={rev===r?'selected':''} href={href({rev:r==='Actual'?null:r,panel:null})}>{r}</Button>):
 <Button onClick={compare}>Revisions<span>⌄</span></Button>}
 <Button aria-label="Find object" onClick={find}>Find object<span>⌄</span></Button>
 <Button onClick={()=>open('Architecture map',<>{tabs.map(t=><Row key={t} title={t} href={link('Architecture',t)}/>)}</>)}>Architecture map<span>↗</span></Button></>
 const nav=<><Button kind="selected" onClick={menu}>{explorer[tabs.indexOf(active)]}</Button>
 <Button onClick={()=>open('Devices',<Records rows={data.project.targets}/>)}>Devices</Button>
 <button className="am-handoff" onClick={handoff}>Handoff　↗</button></>
 const filtered=kind?index.edges.filter(e=>inLayer(index.nodes.get(e.from),kind)&&inLayer(index.nodes.get(e.to),kind)):index.edges
 const section=sections[active],sub=section?.includes(mode)?mode:section?.[0]
 const current=selectedOperation(operations,node?.id)
 const detail=list?'Project map / List':sub?active+' / '+sub:active==='Full-stack'&&current?'Full-stack / '+label(current):active
 const props={node,index,operations,mode,href,expand,wide,limits,search:find,pick}
 return <><PageHead tabs={tabs} active={active} actions={actions} tools={nav} detail={detail}/>
 {map?<div className="am-toolbar">
  <Button href={href({mode:null})} aria-current={!list?'true':undefined} kind={!list?'selected':''}>Map</Button>
  <Button href={href({mode:'list'})} kind={list?'selected':''}>List</Button>
  <Button aria-label="Layers" onClick={layers}>{kind||'Layers'}<span>⌄</span></Button>
  <Button aria-label="Tools" onClick={tools} disabled={!node||list}>Tools<span>⌄</span></Button>
  <Button onClick={expand} disabled={!node}>{wide?'Collapse map':'Expand map'}<span>↗</span></Button>
  <Button onClick={compare}>Compare revisions<span>↗</span></Button></div>:
 section?<div className="am-options" data-tab={active}>{section.map((s,i)=><Button key={s} kind={sub===s?'selected':''}
 href={s==='Regression'?link('Quality','Retest'):s==='Readiness'?link('Releases','Readiness'):href({mode:i?s:null})}>{s}</Button>)}
 <div className="gw-bar">
 {active==='Backend'?<><Button href={link('Architecture','Full-stack',node?.id)}>Trace full-stack　↗</Button><Button href={link('Architecture','Impact',node?.id)}>Impact　↗</Button></>:
 active==='Database'?<><Button onClick={()=>search('Find table',tables)}>Find table　↗</Button><Button onClick={fields}>Column　⌄</Button><Button onClick={expand} disabled={!node}>Expand ERD　↗</Button></>:
 <><Button onClick={find}>Project scope　⌄</Button><Button onClick={limits}>Limits　↗</Button></>}
 </div></div>:
 active==='Full-stack'?<div className="am-options" data-tab={active}><Button onClick={pick}>Pick action</Button>
 {ops.slice(0,3).map(r=><Button key={r.id} href={href({},r.id)} kind={current===r?'selected':''}>{r.trigger||label(r)}</Button>)}
 <div className="gw-bar"><Button onClick={paths}>Flow details</Button><Button onClick={limits}>Trace limits　↗</Button><Button onClick={handoff}>Export　↗</Button></div></div>:null}
 {rev!=='Actual'?<Panel title={rev} action={<a href={href({rev:null})}>Return to Actual ↗</a>}><Revisions a={a} rev={rev}/></Panel>:
 active==='Inventory'?<InventoryTable key={mode+':'+kind} {...{rows,kind,href,filters,handoff,limits}} search={find}/>:
 list?<Panel title="Connections" css="am-list">
 <p>The same mapped relationships as the project graph, shown by caller and destination.</p>
 <Connections edges={filtered} index={index} select={select}/>
 <div className="gw-bar"><Button kind="primary" href={href({mode:null})}>Project map　↗</Button>
 <Button href={link('Knowledge','Registry',node?.id)}>View relationships　↗</Button>
 <Button href={link('Architecture','Impact',node?.id)}>Impact　↗</Button></div></Panel>:
 !node?<Panel title={active} action={<a href={link('Architecture','Inventory')}>Inventory ↗</a>}>
 <Empty state={a.availability.graph}>{item?'Object unavailable':kind?'No matching objects':rows.length?'No matching '+active.toLowerCase()+' records':null}</Empty>
 <MapLimits a={a}/></Panel>:
 active==='Database'?<Schema {...props} fields={fields} changes={compare}/>:
 active==='Impact'?<Impact {...props}/>:
 active==='Full-stack'||(active==='Backend'&&mode==='Operation path')?<Execution {...props}/>:
 active==='Backend'?<Backend {...props} view={view} select={select}/>:
 <div className={'am-workspace'+(wide?' am-wide':'')}>
 <MapCanvas key={node.id+kind} {...{view,select,expand,wide,tools,legend,cameraRef}} scope="ACTUAL" extra={a.availability.graph==='partial'?' · PARTIAL':''}/>
 <Inspector {...{node,index,select}}/>
 </div>}</>
}
