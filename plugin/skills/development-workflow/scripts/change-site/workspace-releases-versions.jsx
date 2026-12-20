import React,{useState} from 'react'
import {workspaceTaskURL} from './development-route.mjs'
import {Button,Details,Empty,Panel,Row,Select} from './workspace-ui.jsx'
import {Field,Paged} from './workspace-releases-shared.jsx'
import {label,labels,link,unique} from './workspace-route.mjs'
import {usable,lifecycle,versionGroups} from './workspace-releases-scope.mjs'
import {releaseRows} from './delivery-model.mjs'
export const version=r=>r?.version||label(r)||'—'
const caption=r=>labels([version(r),r.build,r.id])
const tone=status=>/^(verified|passed|met)$/i.test(status)?'verified':/review|block|fail|needs/i.test(status)?'warning':''
export function ReleaseTable({ctx,rows,mode='record',size=20}){
 const {path,targetName,d}=ctx
 const platform=mode==='platform',deployments=mode==='distribution'
 const headings=['Target','Version','Build','Environment',platform?'Readiness':deployments?'Verification':'Record status','Detail']
 const status=new Map(d.readiness.platforms.map(t=>[t.id,t.state]))
 const uniqueIds=new Set(),ambiguous=new Set()
 for(const r of d.items){if(uniqueIds.has(r.id))ambiguous.add(r.id);uniqueIds.add(r.id)}
 return <div className="wr-table" role="table" aria-label={platform?'Platform status':'Release history'}>
 <div role="row" className="wr-fields">{headings.map(h=><span role="columnheader" key={h}>{h}</span>)}</div>
 <Paged key={rows.length} rows={rows} size={size} empty={d.items.length?'No matching releases.':null} state={d.availability?.items}>{(r,i)=>{
  const state=platform?status.get(r.platformId):deployments?r.level:r.status
  const href=platform?path('Readiness','Checklist',r.id,{target:r.platformId}):deployments?path('Distribution','Verification',r.id):path('Versions','Summary',r.id)
  return <div role="row" className="wr-fields" key={!r.id||ambiguous.has(r.id)?'missing-'+i:r.id}>
   {[targetName(r.platformId),version(r),r.build,r.environment,state].map((s,j)=><span key={headings[j]} role="cell" data-caption={headings[j]} className={j===4?tone(s):''}>{s||(j===4?'Not assessed':'—')}</span>)}
   <span role="cell">{usable(r)&&!ambiguous.has(r.id)?<a href={href} title={caption(r)}>Inspect　→</a>:<button onClick={()=>ctx.open('Release details',<Details record={r}/>)}>View record</button>}</span>
  </div>
 }}</Paged></div>
}
export function History({ctx,deployments=false}){
 const {d,state,path}=ctx
 const [q,set]=useState(state.rel_query||'')
 const rows=releaseRows(d.items,{target:state.rel_target,env:state.rel_env,status:state.rel_status,sort:state.rel_sort||'newest'},d.targets)
  .filter(r=>[r.id,r.name,r.version,r.build,r.artifact,r.revision,...r.taskIds].some(x=>String(x||'').toLowerCase().includes(q.trim().toLowerCase())))
 function filter(patch){ctx.go(path(ctx.tab,ctx.section,null,{rel_query:q,target:null,release:null,build:null,...patch}))}
 function search(e){
  const value=e.target.value
  set(value)
  ctx.setSearch(value)
  const url=new URL(location.href)
  if(value)url.searchParams.set('rel_query',value)
  else url.searchParams.delete('rel_query')
  history.replaceState(history.state,'',url)
 }
 // Preserve a live search when following links without reloading on each keystroke.
 const scoped={...ctx,path:(next,part,id,patch)=>path(next,part,id,{rel_query:q,...patch})}
 const targets=unique(d.items.map(x=>x.platformId)).map(id=>[id,ctx.targetName(id)])
 return <div className="gw-stack wr-history"><div className="gw-controls wr-filters">
 <input type="search" aria-label="Release or build" placeholder="Release or build" value={q} onChange={search}/>
 <Field caption="All targets" value={state.rel_target} options={targets} onChange={rel_target=>filter({rel_target})}/>
 <Field caption="Environment" value={state.rel_env} options={unique(d.items.map(x=>x.environment))} onChange={rel_env=>filter({rel_env})}/>
 <Field caption="Status" value={state.rel_status} options={unique(d.items.map(x=>x.status))} onChange={rel_status=>filter({rel_status})}/>
 <Select label="Date order" value={state.rel_sort||'newest'} options={[['newest','Newest first'],['oldest','Oldest first']]} onChange={rel_sort=>filter({rel_sort})}/>
 {q||state.rel_target||state.rel_env||state.rel_status||state.rel_sort==='oldest'?<Button onClick={()=>{set('');filter({rel_query:null,rel_env:null,rel_status:null,rel_target:null,rel_sort:null})}}>Reset</Button>:
 <Button onClick={()=>ctx.open('Date details',<><p>Undated builds follow dated releases in both sort orders.</p>
 <Paged rows={rows}>{(x,i)=><Row key={i} title={caption(x)} note={x.at||'No recorded date'}/>}</Paged></>)}>Date details　↗</Button>}</div>
 <Panel title={deployments?'Deployment history':'Release history　/　All builds'} action={<button onClick={()=>ctx.open('Legacy records',<Paged rows={d.notes} empty="No legacy records.">{(x,i)=><Row key={i} title={x}/>}</Paged>)}>Legacy records　↗</button>}>
 <ReleaseTable ctx={scoped} rows={rows} mode={deployments?'distribution':'record'}/></Panel>
 <div className="wr-pair"><Row title="Linked work" detail="Development and release history" href={path('Versions','Changes',ctx.selected?.id)}/>
 <Row title="Distribution by target" detail="Build records, verification and rollback" href={path('Distribution','Builds & artifacts',ctx.selected?.id)}/></div>
 <div className="gw-between"><button onClick={ctx.guide}>Status definitions　↗</button><small>{rows.length} / {d.items.length}</small></div></div>
}
function Comparison({ctx}){
 const {selected:r,d,change,state,path,section,tab,go}=ctx
 const possible=d.items.filter(x=>x.id&&x.id!==r?.id&&x.platformId&&x.platformId===r?.platformId&&!x.identityIssue&&(!x.version||!r?.version||x.version!==r.version))
 const before=possible.find(x=>x.id===state.compare)||possible[0]
 if(!r||!before)return <Panel title="Compare versions"><Empty>Choose two distinct recorded versions on the same target.</Empty></Panel>
 const fields=['version','at','status','platformId','environment','build','revision','artifact','signing','distribution','installation','update','rollback','taskIds','evidenceIds']
 return <Panel title="Compare versions">
 <div className="gw-controls"><Select label="From version" value={before.id} options={possible.map(x=>[x.id,caption(x)])} onChange={compare=>change({compare})}/>
 <Button onClick={()=>go(path(tab,section,before.id,{compare:r.id}))}>Swap</Button>
 <Select label="To version" value={r.id} options={d.items.filter(x=>x.id&&!x.identityIssue).map(x=>[x.id,caption(x)])} onChange={id=>go(path(tab,section,id,{compare:null}))}/></div>
 <div className="wr-compare">{fields.map(k=><div key={k}><small>{k}</small><span>{labels(before[k])||'—'}</span><span>{labels(r[k])||'—'}</span></div>)}</div></Panel>
}
export function RecordDetails({ctx,record:r}){
 const {d,path,data}=ctx
 const work=data.overview.tasks.filter(x=>r.taskIds.includes(x.id))
 const builds=r.version?d.items.filter(x=>usable(x)&&x.version===r.version):[r]
 return <div className="gw-stack">
 <p>{builds.length} target {builds.length===1?'record':'records'} available. {r.reason}</p>
 <div className="wr-summary"><Paged rows={builds}>{b=><Row key={b.id} title={[ctx.targetName(b.platformId),b.build||b.id].join('　/　')} detail={labels([b.environment,b.artifact||b.reason])} href={path('Distribution','Builds & artifacts',b.id,{target:b.platformId})}/>}</Paged>
 <Row title="Related development" detail={labels(work.slice(0,3))||'No linked work'} onClick={()=>ctx.open('Linked work',<Paged rows={work}>{t=><Row key={t.id} title={label(t)} note={t.status} href={workspaceTaskURL(t.id)}/>}</Paged>)}/>
 <Row title="Release notes" detail="User and technical notes" href={path('Versions','Notes',r.id)}/>
 <Row title="Decision history" detail="Review candidate, approval and publication" href={path('Readiness','Approval',r.id)}/></div>
 <div className="gw-bar"><Button kind="primary" href={path('Readiness','Checklist',r.id,{target:r.platformId})}>Check readiness　↗</Button>
 <Button href={path('Versions','Compare',r.id)}>Compare　↗</Button></div></div>
}
export function Versions({ctx}){
 const {d,section,selected:r,path,data}=ctx
 if(section==='History')return <History key={ctx.state.rel_query} ctx={ctx}/>
 if(section==='Compare')return <Comparison ctx={ctx}/>
 if(!r)return <Empty state={d.availability?.items}/>
 const ids=new Set([r.id,...r.taskIds])
 const changes=data.features.events.filter(e=>e.affectedIds?.some(id=>ids.has(id)))
 return <div className="wr-version">
 <Panel title="Versions"><Paged rows={versionGroups(d.history)} size={6}>{group=>{
  const x=group.find(b=>b.id===r.id)||group.find(b=>b.platformId===r.platformId)||group[0]
  const names=unique(group.map(b=>ctx.targetName(b.platformId)))
  return <a key={x.id} className="wr-item" aria-current={x.id===r.id?'true':undefined} href={path('Versions',section,x.id,{target:x.platformId})}><h3>{version(x)}</h3><span>{unique(group.map(lifecycle)).join(' / ')}</span><small>{names.length>1?names.join(' + '):labels([names[0],x.build])}</small></a>
 }}</Paged>
 <Row title="Release history" detail="Search by build or target" href={path('Versions','History')}/><Row title="Previous records" detail="Open project documents" href={link('Knowledge')}/></Panel>
 <Panel title={<>{version(r)}　<span className="gw-chip">{lifecycle(r)}</span></>} action={<button onClick={()=>ctx.open('Source records',<Details record={r}/>)}>Source records　↗</button>}>
 {section==='Notes'?<><Row title="User notes" detail={r.userNotes||'Not recorded'}/><Row title="Technical notes" detail={r.technicalNotes||'Not recorded'}/>{r.docId&&<Row title="Release documents" detail={r.docId} href={data.knowledge.documents.some(doc=>doc.id===r.docId&&!doc.ambiguous)?link('Knowledge','Reader',r.docId):link('Knowledge')}/>}</>:
 section==='Changes'?<><h3>Changes</h3><Paged rows={changes}>{e=><Row key={e.id} title={label(e)} detail={e.reason} note={e.at}/>}</Paged>
 <h3>Linked work</h3><Paged rows={r.taskIds}>{id=><Row key={id} title={id} href={workspaceTaskURL(id)}/>}</Paged></>:<RecordDetails ctx={ctx} record={r}/>}</Panel></div>
}
