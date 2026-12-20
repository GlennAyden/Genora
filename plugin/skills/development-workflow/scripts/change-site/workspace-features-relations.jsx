import React,{useState,useRef} from 'react'
import {link,label,labels} from './workspace-route.mjs'
import {useWorkspace,Panel,Button,Row,Empty,Details,Records,Meter,Pager,Icon} from './workspace-ui.jsx'
import {Suggestions} from './workspace-features-proposals.jsx'
import {filters,size,status} from './workspace-features-model.mjs'

function Focus({ctx}){
 const rows=[...ctx.byId.values()],{tab,open,go}=useWorkspace()
 const choose=f=>go(ctx.path(tab,ctx.selected===f?null:f.id))
 return <>{rows.slice(0,4).map(f=><Button key={f.id} aria-pressed={ctx.selected===f} kind={ctx.selected===f?'selected':''} onClick={()=>choose(f)}>{label(f)}</Button>)}
 {rows.length>4&&<Button onClick={()=>open('Select feature',<Records rows={rows} select={choose}/>)}>More…</Button>}</>
}
function Dependencies({ctx}){
 const {data,open}=useWorkspace(),{path,selected,byId}=ctx,d=data.features
 const [zoom,set]=useState(false),plane=useRef(null)
 const [layer,show]=useState('All')
 const nodes=new Map(data.architecture.nodes.map(n=>[n.id,n]))
 const rows=selected?[selected]:[...byId.values()]
 const relations=[],seen=new Set()
 function add(a,b,kind,name){
  const key=JSON.stringify([a.id,b.id,kind])
  if(seen.has(key))return
  seen.add(key)
  relations.push({a,b,kind,name,key})
 }
 for(const f of rows){
  for(const id of f.dependsOn)if(byId.has(id))add(f,byId.get(id),'Feature','depends on')
  if(selected)for(const id of f.consumers)if(byId.has(id))add(byId.get(id),f,'Feature','depends on')
  for(const id of f.endpointIds)add(f,nodes.get(id)||{id},'Operation','uses')
  for(const id of f.screenIds)add(f,nodes.get(id)||{id},'Screen','opens')
 }
 const visible=relations.filter(r=>layer==='All'||r.kind===layer)
 const [offset,paginate]=useState(0)
 const node=(r,kind='Feature')=><a className="wf-node" href={kind==='Feature'?path('Passport',r.id):kind==='Operation'?link('Architecture','Backend',r.id):link('Design','Preview',r.id)}>
 <small className="wf-eyebrow">{kind}　/　{r.id}</small><span>{label(r)}<Icon name="i" size={14}/></span></a>
 const choose=()=>open('Filter relationships',<div className="wf-picker">{['All','Feature','Screen','Operation'].map(k=>
  <Row key={k} title={k} note={layer===k?'Selected':null} onClick={()=>{show(k);paginate(0);ctx.close()}}/>)}</div>)
 function pan(){
  const el=plane.current
  if(el.scrollWidth<=el.clientWidth+1)set(true)
  requestAnimationFrame(()=>el.scrollLeft=el.scrollLeft+el.clientWidth>=el.scrollWidth-2?0:el.scrollLeft+el.clientWidth*.5)
 }
 const gaps=rows.filter(filters['Unmapped code'])
 return <div className="gw-stack wf-relations"><Panel title="Feature relationships" css="wf-map" action={<a href={link('Architecture',null,selected?.id)}>Project map　↗</a>}>
 <p>Choose a feature to focus, or select a node to inspect its record.</p>
 <div ref={plane} className="wf-plane" tabIndex={0} aria-label="Feature relationships"><div className={zoom?'wf-zoom':''}>
 {visible.slice(offset,offset+4).map(r=><div className="wf-edge" key={r.key}>{node(r.a)}<span>{r.name}</span>{node(r.b,r.kind)}</div>)}
 {!visible.length&&<Empty>No recorded relationships</Empty>}</div></div>
 <Pager start={offset} set={paginate} total={visible.length} size={4}/>
 <div className="wf-footer"><Focus ctx={ctx}/><Button onClick={choose}>{layer==='All'?'Filter':layer}</Button>
 <Button onClick={()=>set(!zoom)}>{zoom?'Zoom −':'Zoom +'}</Button><Button onClick={pan}>Pan →</Button><Button href={link('Architecture','Impact',selected?.id)}>Impact</Button></div></Panel>
 <div className="wf-duo"><Panel title="Trace changes"><Row title="Simulate impact" detail="Explore affected screens, tests and consumers." href={link('Architecture','Impact',selected?.id)}/>
 <Row title="Account access" detail="Inspect role permissions and restrictions." href={link('Product','Users & Roles')}/>
 {relations.filter(r=>r.kind==='Operation').slice(0,2).map(r=><Row key={r.key} title={label(r.b)} detail={label(r.a)} href={link('Architecture','Backend',r.b.id)}/>)}</Panel>
 <Panel title="Mapping gaps">{gaps.slice(0,3).map(f=><Row key={f.id} title={label(f)} detail="No recorded code mapping." href={path('Passport',f.id,'Engineering')}/>)}
 {!!d.suggestions.length&&<Row title="Review proposal" href={path('Suggested mappings')}/>}
 <Row title="Verify source records" detail="Review imported evidence before accepting a link." href={link('Quality','Import & integrity')}/></Panel></div></div>
}
function Lifecycle({ctx}){
 const {data,open}=useWorkspace(),{path,selected,byId}=ctx
 const [offset,paginate]=useState(0)
 const tasks=new Map(data.overview.tasks.map(r=>[r.id,r]))
 const rows=(selected?[selected]:[...byId.values()]).flatMap(f=>{
  const assigned=f.taskIds.map(id=>tasks.get(id)).filter(Boolean)
  return assigned.length?assigned.map(task=>({f,task})):[{f}]
 })
 const stages=[...new Set(rows.map(({f})=>f.stage).filter(Boolean))]
 const show=(f,t)=>open('Stage history',<div className="wf-picker"><h3>{label(f)}</h3><Details record={{work:label(t),stage:f.stage,status:t?.status||status(f),milestone:t?.milestone}}/>
 <Records rows={data.features.events.filter(e=>f.eventIds.includes(e.id))}/><Row title="Open Passport" href={path('Passport',f.id,'Timeline')}/><Row title="Related work" href={path('Passport',f.id,'Delivery')}/></div>)
 return <div className="gw-stack wf-relations wf-lifecycle"><Panel title="Feature lifecycle" action={<a href="?development=roadmap">Open roadmap　↗</a>}>
 <div className="wf-footer"><span>Stage history</span><Focus ctx={ctx}/></div>
 <div className="wf-life wf-eyebrow">{['Feature','Work item','Current stage','Task progress','Status'].map(t=><span key={t}>{t}</span>)}</div>
 {rows.slice(offset,offset+size).map(({f,task})=><button className="wf-life" onClick={()=>show(f,task)} key={JSON.stringify([f.id,task?.id])}>
 <b>{label(f)}</b><span>{label(task)||'No linked task'}</span>
 <span>{f.stage||'Not recorded'}<span className="wf-stage">{stages.map(s=><i key={s} data-active={s===f.stage}/>)}</span></span>
 <span>{f.progress.percent==null?'Unassessed':f.progress.done+'/'+f.progress.total+' tasks'}{f.progress.percent!=null&&<Meter percent={f.progress.percent}/>}</span>
 <span>{task?.status||status(f)}</span><Icon name="i" size={14}/></button>)}
 {!rows.length&&<Empty state={data.features.availability.items}/>}<Pager start={offset} total={rows.length} set={paginate} size={size}/></Panel>
 <Panel><div className="gw-between"><div className="gw-bar"><span>{data.features.suggestions.length?labels(data.features.suggestions.slice(0,1).map(r=>r.key))+' · unconfirmed mapping':'No suggested mappings'}</span>
 <a href={path('Suggested mappings')}>Review gap　↗</a></div><div className="gw-bar"><Button href={link('Knowledge','Project Memory')}>Decisions　↗</Button>
 <Button href={link('Releases','Versions')}>Release history　↗</Button></div></div></Panel></div>
}
export function Relations({ctx,active}){
 const {close}=useWorkspace()
 if(active==='Suggested mappings')return <Suggestions ctx={ctx}/>
 if(active==='Lifecycle')return <Lifecycle ctx={ctx}/>
 return <Dependencies ctx={{...ctx,close}}/>
}
