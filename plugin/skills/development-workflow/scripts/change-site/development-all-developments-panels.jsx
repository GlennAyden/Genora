import React,{useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'
import {selectDevelopments} from './development-data.mjs'

export const sortNames={id:'ID order',title:'A–Z',priority:'Priority',progress:'Progress'}

export function Ordering({sort,choose}){
 const {close}=useDevelopment()
 return Object.entries(sortNames).map(([key,label])=>
  <Row key={key} title={label} current={key===sort} onClick={()=>{choose(key);close()}}>
   {key===sort&&<span aria-hidden="true">✓</span>}
  </Row>)
}

export function RecordGuide(){
 const {url,demo}=useDevelopment()
 return <div className="gw-stack">
 <p>Describe a change in your AI tool. Once it is recorded in the project, it appears here with its own ID. A follow-up on that ID adds to the same history.</p>
 <p>Active includes blocked work. Task progress shows how many tasks are done. A development can still need review after its last task is finished.</p>
 {demo&&<p>Simulation examples are separate from your project and do not change its records.</p>}
 <div className="gw-bar"><Button kind="primary" href={url('new-development')}>New development</Button>
 <Button href={url('roadmap')}>Project roadmap</Button></div>
 </div>
}

export function PathPicker(){
 const {pageData,demo}=useDevelopment()
 const [query,setQuery]=useState('')
 const {visible}=selectDevelopments(pageData,{bucket:'all',query,pageSize:null})
 const ids=new Set(visible.ids)
 const choices=pageData.items.filter(w=>ids.has(w.id)&&!w.conflict&&!['cancelled','other'].includes(w.bucket)&&intentURL(w.destination,demo))
 return <>
 <input type="search" value={query} aria-label="Find a development" placeholder="Search by title, ID or type…" onChange={e=>setQuery(e.target.value)}/>
 {choices.map(w=><Row key={w.id} title={w.title} detail={w.id} note={w.status} href={intentURL(w.destination,demo)}/>)}
 {!choices.length&&<p className="gw-empty" role="status">{query?'No matching paths.':'No development paths are available.'}</p>}
 </>
}

export function targetNames(w,m){
 return w.targets.map(t=>t.name).join(' + ')||m.serviceNames?.join(' + ')||'Not set'
}

function Fields({work:w,meta:m}){
 const p=w.progress
 const fields=[
  ['Stage',m.stageLabel||w.stage],['Type',w.kind],['Priority',m.priority],
  [w.targets.length||!m.serviceNames?.length?'Platform':'Service',targetNames(w,m)],
  [w.progressBasis==='scope'?'Tasks in scope':'Tasks',p?.total?p.done+' / '+p.total+(p.percent==null?' · Partial data':''):'No mapped active tasks'],
  ['Scope',m.scale],['Depends on',m.dependsOn.map(r=>r.id).join(', ')],
  ['Target version',m.version],['Source',m.origin?.id],['History entries',m.historyCount]
 ]
 return <dl>{fields.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value===0?0:value||'Not set'}</dd></div>)}</dl>
}

export function WorkPreview({id,example=false}){
 const {pageData:d,close,demo,follow}=useDevelopment()
 const sample=example&&demo&&d.examples.find(e=>e.work.id===id)
 const w=example?sample?.work:d.items.find(item=>item.id===id)
 const m=example?sample?.meta:d.meta.find(item=>item.changeId===id)
 if(!w||!m)return <p role="status">This record is no longer available. Return to the list to choose another development.</p>
 const archived=w.bucket==='cancelled'||w.bucket==='completed'
 const requestId=demo&&(example&&w.bucket==='draft'?'saved':m.followUp?'follow-up':null)
 const destination=intent=>!example&&!w.conflict&&intent?.params?.change===id?intentURL(intent,demo):null
 const historyOnly=archived||w.bucket==='other'
 const path=!historyOnly&&destination(w.destination)
 const roadmap=!historyOnly&&destination(m.roadmap)
 const history=destination(m.history)
 const next=!historyOnly&&destination(m.next)
 return <div className="gw-stack gdr-preview">
 <div className="gdr-subtitle">{w.id}　·　{w.status||'Status not set'}{m.followUp&&'　·　Follow-up'}</div>
 {example&&<p>Simulation example · Excluded from the register.</p>}
 {m.goal&&<p>{m.goal}</p>}
 {m.reason&&<p>{m.reason}</p>}
 {w.conflict&&<p role="alert">Recorded transitions disagree. Check the source before continuing.</p>}
 {archived&&<p>This record is closed and available for reference.</p>}
 <Fields work={w} meta={m}/>
 {!archived&&m.nextLabel&&<p>Next step　·　{m.nextLabel}</p>}
 {!next&&!archived&&m.next?.reason&&<p>{m.next.reason}</p>}
 <div className="gw-bar">
 {next&&next!==path&&next!==roadmap&&next!==history&&<Button href={next} kind="primary">{m.nextLabel||'View next step'}</Button>}
 {path&&<Button href={path} kind={!next||next===path?'primary':''}>Development path</Button>}
 {roadmap&&<Button href={roadmap}>Roadmap</Button>}
 {history&&<Button href={history}>Change history</Button>}
 {requestId&&<Button onClick={()=>follow({area:'development',page:'new-development'},{requestId})}>
 {example?'Review visibility':'Review follow-up'}</Button>}
 <Button onClick={close}>Back to results</Button>
 </div>
 </div>
}
