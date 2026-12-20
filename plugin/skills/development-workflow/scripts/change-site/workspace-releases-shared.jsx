import React,{useState,useEffect} from 'react'
import {Button,Details,Empty,Pager,Row,Select,useWorkspace} from './workspace-ui.jsx'
import {link,label,labels} from './workspace-route.mjs'

// Releases and Operations share this navigation pattern. Keep the original
// project context and only pass known, non-sensitive selections between pages.
export function useDelivery(page,sections){
 const w=useWorkspace(),{params}=w
 const tabs=Object.keys(sections)
 const tab=tabs.includes(w.tab)?w.tab:tabs[0]
 const subs=sections[tab]
 const requested=params.get('section')
 const section=subs.includes(requested)?requested:subs[0]
 const valid=page==='Releases'?['rel_query','rel_target','rel_env','rel_status','rel_sort','compare','target','release','build']:['op_env','op_service','op_status','op_group','op_window','op_compare','device','release','target']
 const state=Object.fromEntries(valid.map(key=>[key,params.get(key)]))
 const [search,setSearch]=useState(state.rel_query)
 useEffect(()=>setSearch(params.get('rel_query')),[params])
 function path(next=tab,part,id,patch={}){
  const extra=page==='Releases'?{rel_query:search,...(id?{release:null,build:null,target:null}:{})}:{}
  return link(page,next===tabs[0]?null:next,id,{...state,...extra,section:part,...patch})
 }
 function change(patch){w.go(path(tab,section,w.item,patch))}
 return {...w,page,tabs,tab,section,subs,path,change,state,setSearch}
}
export function DeliveryHeader({ctx,tools,actions,handoff,children}){
 const {data,page,tab,tabs,section,subs,open,path,item}=ctx
 const map=()=>open(page+' map',<div>{tabs.map(k=><Row key={k} title={k} href={path(k)}/>)}</div>)
 return <div className="wd-heading">
 <div className="gw-head"><div><h1>{page}</h1><small title={[data.project.title,tab,section].filter(Boolean).join(' / ')}>{data.project.title}  /  {tab}{section&&section!==subs[0]?'  /  '+section:''}</small></div>
 <div className="gw-bar">{actions}
 <Button href={link('Quality','Review')}>Review <span>↗</span></Button>
 <Button onClick={()=>open('Handoff',handoff)}>Handoff <span>↗</span></Button>
 <Button onClick={page==='Releases'?ctx.map:map}>{page==='Operations'?'Operations':'Release'} map <span>↗</span></Button>
 </div></div>
 <div className="gw-tabs"><div role="navigation" aria-label={page+' sections'}>{tabs.map(k=><a key={k} href={path(k,null,page==='Releases'&&k!=='Overview'?item:null)} aria-current={tab===k?'page':undefined}>{k}</a>)}</div>
 {tools}</div>
 {!!subs.length&&<div className="gw-bar wd-sub" role="navigation" aria-label={tab+' sections'}>{subs.map(s=><Button key={s} kind={s===section?'selected':''} aria-current={s===section?'page':undefined} href={path(tab,s,item)}>{s}</Button>)}{children}</div>}</div>
}
export function Field({caption,value,options,onChange}){
 return <Select value={value||''} label={caption} options={[[ '',caption],...options.filter(x=>Array.isArray(x)?x[0]:x)]} onChange={onChange}/>
}
export function Paged({rows,children,size=20,empty,state}){
 const [offset,set]=useState(0)
 const start=offset<rows.length?offset:0
 if(!rows.length)return <Empty state={state}>{empty}</Empty>
 return <>{rows.slice(start,start+size).map(children)}<Pager start={start} total={rows.length} set={set} size={size}/></>
}
export function Proof({ids=[],matching=[],rejected=[]}){
 const {data}=useWorkspace()
 const byId=new Map(data.quality.evidence.map(e=>[e.id,e]))
 return <Paged rows={ids} empty="No evidence linked.">{id=>{
  const e=byId.get(id),issue=rejected.find(r=>r.id===id)
  const href=e?.url&&/^assets\/[a-z0-9-]+\.(?:png|jpe?g|webp|pdf|txt)$/i.test(e.url)?e.url:undefined
  return <Row key={id} title={label(e)||id} href={href} detail={labels([e?.kind,e?.environment,e?.revision,...(issue?.reasons||[])])}
   note={!e?'Evidence unavailable':e.stale?'Review required':matching.includes(id)?'Matching evidence':e.status||'Unverified'}/>
 }}</Paged>
}
export function Handoff({scope,record,edit=false}){
 const [title,setTitle]=useState(record?.name||scope.page),[confirm,setConfirm]=useState(false)
 const {close,page,data,tab,section}=scope
 return <div className="gw-stack">
 <small>Preview only · {data.project.title}</small>
 {edit&&!confirm?<input aria-label="Development title" value={title} onChange={e=>setTitle(e.target.value)}/>:<h3>{title}</h3>}
 <Details record={{page,tab,section,id:record?.id,service:record?.serviceId,target:record?.platformId,environment:record?.environmentId||record?.environment,build:record?.build,status:record?.status,evidence:record?.evidenceIds,revision:record?.revision||data.project.revision}}/>
 {edit&&<><p>Acceptance criteria</p><small>Check the affected service and environment. Reproduce the observation, attach the relevant evidence and verify recovery on the same target.</small>
 {confirm&&<p role="status">Simulation complete. No work item was created.</p>}</>}
 <div className="gw-bar">{edit&&<Button kind="selected" disabled={!title.trim()} onClick={()=>setConfirm(!confirm)}>{confirm?'Edit preview':'Confirm example'}</Button>}<Button onClick={close}>{edit?'Cancel':'Return'}</Button></div>
 </div>
}
