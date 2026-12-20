import React,{useMemo,useState} from 'react'
import {useWorkspace,Button,Panel,Row,Records,Details,Empty,Select} from './workspace-ui.jsx'
import {link,label,labels,matches,unique} from './workspace-route.mjs'
import {selection,scope,nextScope,designLink,phase,selectable,assetsFirst} from './workspace-design-model.mjs'
import {ScreenThumbnail,Picture} from './workspace-design-thumbnail.jsx'
import {useDesignTools,usageOf} from './workspace-design-actions.jsx'
import {useDesignPanels} from './workspace-design-panels.jsx'

export function ScreenPicker({mode}){
 const {data,go}=useWorkspace(),[q,search]=useState('')
 return <><input type="search" aria-label="Search screens" placeholder="Find screen" value={q} onChange={e=>search(e.target.value)}/>
 <Records rows={data.design.screens.filter(selectable).filter(s=>matches(q,s,s.id,s.route))} select={s=>go(designLink(mode,s.id))}/></>
}

// Traverse only explicitly mapped actions. Branches stay in the connection panel.
function journey(screens,start,flow){
 if(flow){
  const ordered=[]
  let current=start
  for(const step of flow.steps){
   if(step.missing||step.from!==current?.id||!screens.has(step.to))break
   const action=current.actions.find(a=>a.id===step.id&&a.to===step.to)
   if(!action)break
   ordered.push({s:current,action})
   current=screens.get(step.to)
  }
  if(current&&!ordered.some(row=>row.s===current))ordered.push({s:current})
  return ordered
 }
 const rows=[],known=new Set()
 for(let s=start;s&&!known.has(s.id);){
  known.add(s.id)
  const action=s.actions.find(a=>screens.has(a.to)&&!known.has(a.to))||s.actions.find(a=>screens.has(a.to))
  rows.push({s,action})
  s=screens.get(action?.to)
 }
 return rows
}
export function Canvas({selected}){
 const {data,params,go,open,close}=useWorkspace(),d=data.design
 const [simple,toggle]=useState(false),{zoom,connections}=useDesignTools()
 const role=params.get('role')||''

 const list=d.screens.filter(selectable).filter(s=>!role||s.roles.map(label).includes(role))
 const screens=new Map(list.map(s=>[s.id,s]))
 const flow=d.flows.find(f=>(!params.has('flow')||f.id===params.get('flow'))&&screens.has(f.startId)&&(!selected||f.startId===selected.id))
 const start=screens.get(selected?.id)||screens.get(flow?.startId)||list[0]
 const mode=params.get('mode')||'Wireflow'
 const rows=mode==='Sitemap'?list.map(s=>({s})):journey(screens,start,flow)
 const scale=params.get('scale')==='fit'?Math.max(.5,Math.min(1,4/rows.length)):Math.max(.5,Math.min(2,Number(params.get('scale'))||1))
 const tile=223*scale
 const tools=()=>open('Map tools',<div className="gd-overlay"><p>Navigation and journeys</p><div>
 <Row title="Focus screen" onClick={()=>open('Focus screen',<ScreenPicker mode="Canvas"/>)}/><Row title="Zoom & pan" onClick={()=>zoom(start)}/>
 {start&&<Row title="Device and condition" href={designLink('Preview',start.id)}/>}
 <Row title="All connections" onClick={()=>connections(start,list)}/><Row title="Simplify map" onClick={()=>{toggle(true);close()}}/>
 <Row title="Full wireflow" href="?view=Wireflow"/></div>
 <footer><Button href={designLink('Canvas',start?.id,{mode:'Sitemap',role})}>Sitemap</Button><Button href={designLink('Canvas',start?.id,{mode:'User flow',role})}>User flow</Button></footer></div>)
 if(!d.screens.some(selectable))return <Empty state={d.availability.screens}/>
 return <div className="gw-stack gd-canvas-view"><div className="gw-bar gd-mode">{['Sitemap','User flow','Wireflow'].map(m=><Button key={m} aria-current={mode===m?'page':undefined} kind={mode===m?'selected':''} href={designLink('Canvas',start?.id,{mode:m,role,flow:flow?.id})}>{m}</Button>)}
 <Select label="Role" value={role} onChange={r=>go(designLink('Canvas',null,{mode,role:r}))} options={[[ '', 'All roles'],...unique(d.screens.flatMap(s=>s.roles.map(label)))]}/>
 <Button onClick={()=>open('Find screen',<ScreenPicker mode="Canvas"/>)}>Find screen　↗</Button>
 <Button onClick={tools}>Map tools　⌄</Button>
 {start&&<Button kind="primary" href={designLink('Prototype',start.id,{flow:flow?.id})}>Run flow　↗</Button>}</div>
 <Panel css="gd-canvas" title={label(flow)||label(start)||mode} action={<button onClick={()=>connections(start,list)}>All connections ↗</button>}>
 <div className="gd-scroll" tabIndex={0} aria-label="Screen connections"><div className="gd-track" style={{'--tile':tile+'px'}}>
 {!rows.length&&<Empty>No screens match this role.</Empty>}
 {rows.slice(0,48).map(({s,action},i)=>{
 const target=action&&rows.findIndex(({s})=>s.id===action.to)
 const loop=action&&target>=0&&target<=i&&!rows[i+1]
 const to=action&&screens.get(action.to)
 const destination=to&&designLink('Prototype',to.id,{start:start.id,flow:flow?.id,trail:rows.slice(0,i+1).map(({s})=>s.id).join(','),...nextScope(to,action.device,action.targetState)})
 return <div className="gd-leg" key={i+'-'+s.id}>
 <a className="gw-panel" href={designLink('Specification',s.id)}>
 {!simple&&mode!=='User flow'&&<ScreenThumbnail screen={s}/>}<h3>{label(s)}</h3><small>{mode==='Sitemap'?s.parent&&'Parent · '+label(screens.get(s.parent))||s.route:s.route}</small></a>
 {to&&<a className={loop?'gd-return':'gd-edge'} aria-label={labels([action.label,label(to)])} href={destination}
 style={loop?{width:Math.max(tile/2,(i-target)*(tile+66))+'px'}:undefined}><small>{action.label}</small></a>}
 </div>})}</div></div>
 <div className="gw-between"><button onClick={()=>toggle(!simple)}>{simple?'Show screens':'Simplify map'}</button>
 <button onClick={()=>open('Focus screen',<ScreenPicker mode="Canvas"/>)}>Focus screen</button>
 <button onClick={()=>zoom(start)}>Fit all</button>
 <button onClick={()=>{toggle(false);go(designLink('Canvas'));zoom(null,true)}}>Reset layout</button>

 <button onClick={tools}>Devices, states & zoom ↗</button></div></Panel>
 {start&&<Panel css="gd-focus" title={labels([label(start),start.route])}>
 <div className="gw-between"><div><small>{labels([start.views[0]?.device,start.views[0]?.state,phase(start)])}</small><a href={designLink('Specification',start.id)}>View specification →</a></div>
 <Button href={designLink('Preview',start.id)}>Preview　↗</Button>{start.featureIds.length===1&&<Button href={link('Features','Passport',start.featureIds[0])}>Feature　↗</Button>}
 <Button kind="primary" href={designLink('Prototype',start.id,{flow:flow?.id})}>Run prototype　↗</Button></div></Panel>}</div>
}

export function Prototype({screen:s}){
 const {data,params,open,go}=useWorkspace(),d=data.design
 const {scenarios}=useDesignTools(),panels=useDesignPanels()
 const visible=params.get('hotspots')!=='hide'
 const screens=useMemo(()=>new Map(d.screens.filter(selectable).map(r=>[r.id,r])),[d])
 if(!s)return <Empty state={d.availability.screens}/>
 const {current:v,device,missing}=selection(s,params)
 const first=screens.get(params.get('start'))||s
 const flow=params.has('flow')?d.flows.find(f=>f.id===params.get('flow')):d.flows.find(f=>f.startId===first.id)
 const steps=journey(screens,first,flow)
 const actions=missing?[]:s.actions.filter(a=>(!a.platformId||a.platformId===v?.platformId)&&(!a.state||a.state===v?.state)&&(!a.device||a.device===device))
 function path(target,state,trail){
  const to=screens.get(target)
  return to?designLink('Prototype',target,{...nextScope(to,device,state),start:first.id,flow:flow?.id,hotspots:params.get('hotspots'),trail}):null
 }
 const src=v?.prototypeImage||v?.design||v?.actual
 const history=(params.get('trail')||'').split(',').filter(k=>screens.has(k)).slice(-40)
 function showHistory(){
  const visited=[...history,s.id]
  const planned=steps.slice(0,40).map(row=>row.s.id)
  const followsPlan=visited.every((id,i)=>planned[i]===id)
  const order=followsPlan?planned:visited
  const roles=data.product.roles.filter(role=>first.roleIds?.includes(role.id))
  const title=roles.length===1?label(roles[0]):label(flow)||label(first)
  open(title+'　/　Journey steps',<div className="gd-overlay gd-history">
   <small className="gw-note">Prototype　/　History</small>
   <p>{followsPlan?'The selected scenario defines the order of steps.':'This path shows the screens you visited.'} Return to any step or restart this journey.</p>
   <div>{order.map((id,i)=><Row key={i} title={String(i+1).padStart(2,'0')+'　/　'+label(screens.get(id))}
    detail={screens.get(id).route} href={path(id,null,order.slice(0,i).join(','))}/>)}</div>
   <footer><Button kind="primary" href={designLink('Prototype',first.id,{flow:flow?.id})}>Restart</Button>
    <Button onClick={present}>Present</Button><Button href={designLink('Canvas',s.id)}>Canvas</Button></footer>
  </div>)
 }
 const step=a=>{
  const url=path(a.to,a.targetState)
  if(url)go(url+'&trail='+encodeURIComponent([...history,s.id].slice(-40).join(',')))
  else open('Action',<Details record={a}/>)
 }
 const select=patch=>designLink('Prototype',s.id,{...Object.fromEntries(params),...patch})
 const present=()=>open('Present',<div className="gd-overlay"><Picture src={src}/><footer>{actions.map((a,i)=><Button key={i} onClick={()=>step(a)}>{a.label}</Button>)}</footer></div>)
 return <div className="gw-stack gd-prototype"><div className="gw-bar gd-mode">
 <Button kind="selected" href={select({})}>Simulation</Button>
 <Button href={'?view=Prototype&'+new URLSearchParams({screen:s.id,device,state:v?.state||'',variant:v?.id||''})}>Live prototype</Button>
 <Button onClick={()=>scenarios(s)}>Scenario　⌄</Button>
 <Button onClick={showHistory}>Journey history ↗</Button>
 <Button onClick={present}>Present ↗</Button></div>
 <div className="gd-explore"><Panel title={label(s)} action={<button aria-pressed={visible} onClick={()=>go(select({hotspots:visible?'hide':null}))}>{visible?'Hide':'Show'} hotspots</button>}>
 <div className="gd-player">{missing?<Empty>Variant unavailable　<a href={select({device:null,state:null,variant:null})}>Reset</a></Empty>:<Picture src={src}/>}
 {visible&&src&&actions.map((a,i)=>a.hotspot&&<button key={i} aria-label={a.label} onClick={()=>step(a)} style={{left:a.hotspot.x+'%',top:a.hotspot.y+'%',width:a.hotspot.width+'%',height:a.hotspot.height+'%'}}>→</button>)}</div>
 </Panel><Panel title="Journey steps"><div className="gw-stack">{steps.slice(0,40).map(({s:t},i)=><Button key={i+'-'+t.id} kind={t.id===s.id?'selected':''} aria-current={t.id===s.id?'step':undefined} href={path(t.id,null,steps.slice(0,i).map(({s})=>s.id).join(','))}>{String(i+1).padStart(2,'0')}　<span>{label(t)}<small>{t.route}</small></span></Button>)}
 <div className="gd-steps">{actions.map((a,i)=><Button key={i} kind={i?'':'primary'} onClick={()=>step(a)}>{a.label}　→</Button>)}<Button href={designLink('Prototype',first.id,{flow:flow?.id})}>Restart　↗</Button></div></div></Panel></div>
 <Panel title="Screen details" css="gd-simulation-info"><div className="gw-between">
 <a href={designLink('Specification',s.id,scope(v))}>{labels([s.name,s.route])}</a>
 <a href={designLink('Preview',s.id,scope(v))}>Preview</a><a href={designLink('Compare',s.id,scope(v))}>Compare</a>
 <a href={designLink('Canvas',s.id)}>Canvas</a><button onClick={()=>panels.handoff(s)}>Implementation　↗</button></div></Panel></div>
}

export function Library(){
 const {data,params,open}=useWorkspace(),d=data.design
 const [q,search]=useState('')
 const sections=['Components','Design tokens','Assets'],section=sections.includes(params.get('section'))?params.get('section'):assetsFirst(data)?'Assets':sections[0]
 const rows=section==='Components'?d.components:section==='Assets'?d.assets:Object.entries(d.tokens||{}).map(([name,v])=>({name,...(v&&typeof v==='object'?v:{value:v})}))
 const {usage}=useDesignTools()
 const filtered=rows.filter(r=>matches(q,r,r.path,r.id,r.value))
 const [limit,more]=useState(24)
 return <div className="gw-stack gd-library-view"><div className="gw-bar gd-mode">{sections.map(t=><Button key={t} aria-current={t===section?'page':undefined} kind={t===section?'selected':''} href={designLink('Library',null,{section:t})}>{t}</Button>)}
 <Button onClick={()=>open('Specimens',<Records rows={d.components} select={r=>open(label(r),<><Picture src={r.image}/><Details record={r}/></>)}/>)}>Specimens</Button>
 <Button href={designLink('Library',null,{section:'Design tokens'})}>Token list</Button>
 <input type="search" aria-label="Search library" placeholder="Search & filters" value={q} onChange={e=>search(e.target.value)}/><Button onClick={usage}>Usage ↗</Button></div>
 <div className="gw-between"><h2>{section}　·　{filtered.length}</h2><button onClick={()=>open('Missing references',<Records rows={d.assets.filter(r=>r.missing)}/>)}>Missing references ↗</button></div>
 <div className="gw-cards gd-library">{filtered.slice(0,limit).map((r,i)=>{
  const title=label(r)||r.path,usage=usageOf(d,section,r)
  return <button key={i} className="gw-panel" onClick={()=>open(title,<>{(r.image||r.preview)&&<Picture src={r.image||r.preview}/>}<Details record={r}/><h3>Usage</h3>{usage.map(s=><Row key={s.id} title={label(s)} href={designLink('Specification',s.id)}/>)}{!usage.length&&<Empty/>}</>)}>
  <h3>{title}</h3>{(r.image||r.preview)&&<Picture src={r.image||r.preview}/>}<small>{labels(r.tokenNames)||r.note||label(r.value)||r.kind}</small>
  {usage.length} screens<small>View usage and implementation　→</small></button>
 })}</div>{limit<filtered.length&&<Button onClick={()=>more(limit+24)}>Show more</Button>}{!filtered.length&&(q?<div className="gw-between"><Empty>No matching items</Empty><Button onClick={()=>search('')}>Clear search</Button></div>:<Empty>No {section.toLowerCase()} recorded.</Empty>)}</div>
}
