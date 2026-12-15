import React,{useEffect,useRef,useState} from 'react'
import {recordURL} from './record-links.mjs'
import {integrationLink} from './engineering-route.mjs'
import {ContractPanel} from './contract-panel.jsx'
import './health-readiness.css'

const labels={
 'feature-registration':'Feature owners','acceptance-criteria':'Acceptance criteria','visual-approval':'Visual direction',
 'prototype-approval':'Interactive prototype','change-scope':'Change scope','change-coverage':'Package coverage',
 'change-package':'Change documents','plan-flow':'Plan flow','plan-mapping':'Task mapping','task-completion':'Tasks',
 'step-completion':'Steps','validation-batch':'Validation batch','permanent-regression':'Regression protection',
 'documentation':'Documentation','test-evidence':'Test evidence','contract-review':'Contract review','legacy':'Legacy project'
}
const attention=s=>!['ready','not applicable','documented','exempt'].includes(s)
const label=s=>s==='not applicable'?'Not applicable':s==='review'?'Needs review':s.slice(0,1).toUpperCase()+s.slice(1)
function Tag({value}){
 return <span className="hr-state" data-state={value}>{label(value)}</span>
}
function Links({items=[],index,m}){
 const targets=[...new Set(items)]
 if(!targets.length)return null
 return <span className="hr-refs">{targets.slice(0,6).map(id=>{
  const item=index.entries.get(id)
  if(!item){
   const change=m.content.changePages?.items?.some(g=>g.id===id)
   return change?<a key={id} href={recordURL('changes',id,m)}>{id}</a>:<code key={id}>{id}</code>
  }
  const tab=({endpoints:'contracts',entities:'data',services:'data'})[item.type]
  return <a key={id} href={tab?integrationLink({tab,id}):recordURL(item.type,id,m)}>{id}</a>
 })}{targets.length>6&&<small>+{targets.length-6} more in project check</small>}</span>
}
function Heading({title,value,count}){
 return <summary><span>{title}</span>{count>0&&<span className="hr-count">{count} open</span>} <Tag value={value}/></summary>
}
function Workflow({data,index,m}){
 const [mode,set]=useState('')
 const open=data.checks.filter(x=>attention(x.status)),shown=mode==='all'||!open.length?data.checks:open
 return <details className="hc-import hc-workflow" id="workflow">
  <Heading title="Workflow evidence" value={data.status} count={open.length}/>
  <div className="ip-content">
   <div className="hr-title"><strong>{data.scale?label(data.scale)+' change':'Recorded scope'}</strong>
    <Links {...{index,m}} items={[...data.changeIds,...data.featureIds]}/>
    {open.length>0&&open.length<data.checks.length&&<button type="button" onClick={()=>set(mode?'':'all')}>{mode?'Show outstanding':'Show all '+data.checks.length+' checks'}</button>}
   </div>
   <ul className="hr-list">{shown.map(row=><li key={row.code} data-workflow-check={row.code}>
    <div><strong>{labels[row.code]||row.code.replaceAll('-',' ')}</strong> <Tag value={row.status}/></div>
    <div><span>{row.message}</span>{attention(row.status)&&<p>{row.action}</p>}
     <Links {...{index,m}} items={row.ids}/>
     {row.code==='documentation'&&<a href="#documentation">Inspect changed sources →</a>}
     {row.code==='contract-review'&&<a href="#contracts">Inspect contract findings →</a>}
     {['test-evidence','permanent-regression','validation-batch'].includes(row.code)&&<a href="?view=Testing#impact">Review retest priorities →</a>}
    </div>
   </li>)}</ul>
   <small>{data.scope}</small>
  </div>
 </details>
}
function Documentation({data,index,m}){
 const [term,set]=useState(''),[filter,select]=useState(''),[size,limit]=useState(12)
 const query=term.toLowerCase().trim(),files=data.files||[]
 const visible=files.filter(r=>(!filter||filter===r.status)&&[r.path,...r.featureIds,...r.recordIds].some(v=>v.toLowerCase().includes(query)))
 return <details className="hc-import hc-quality" id="documentation">
  <Heading title="Documentation check" value={data.status} count={data.total}/>
  <div className="ip-content">
   <p>Git comparison at build time · {data.comparison||'unavailable'}. Run <code>project check</code> to include later working-tree changes.</p>
   {data.issues.map((r,i)=><div key={i} className="hr-issue"><strong>{r.message}</strong> {r.action}
    <Links {...{index,m}} items={r.ids}/>
   </div>)}
   {!!m.content?.health?.semantic?.length&&<p><a href="#mapping-changes">Compare previous and current mappings →</a></p>}
   {data.total>data.issues.length&&<p>See all {data.total} findings in the CLI.</p>}
   {files.length>0&&<>
    <div className="hr-controls">
     <input type="search" aria-label="Search changed sources" placeholder="Path, feature or ID" value={term} onChange={e=>{set(e.target.value);limit(12)}}/>
     <select aria-label="Change mapping" value={filter} onChange={e=>{select(e.target.value);limit(12)}}>
      <option value="">All mappings</option>
      {[...new Set(files.map(x=>x.status))].sort().map(s=><option value={s} key={s}>{label(s)}</option>)}
     </select>
     {(term||filter)&&<button type="button" onClick={()=>{set('');select('');limit(12)}}>Clear</button>}
     <span role="status">{visible.length} of {files.length} {files.length===1?'source':'sources'}</span>
    </div>
    <ul className="hr-list">{visible.slice(0,size).map(row=><li key={row.path} data-doc-source>
     <div><Tag value={row.status}/></div>
     <div><code>{row.path}</code>
      <Links {...{index,m}} items={[...row.featureIds,...row.recordIds,row.decisionId].filter(Boolean)}/>
      {row.changedFacts?.length>0&&<small>Changed records · {row.changedFacts.join(', ')}</small>}
      {row.documentIds?.length>0&&<div className="hr-documents">Documents <Links {...{index,m}} items={row.documentIds}/></div>}
      {row.status==='unmapped'&&<small>Confirm the owning feature or document the scope in the project.</small>}
     </div>
    </li>)}</ul>
    {size<visible.length&&<button type="button" onClick={()=>limit(n=>n+12)}>Show more sources</button>}
   </>}
   {!!data.history?.length&&<details><summary>Recent documentation checks</summary>
    {data.history.map((r,i)=><p key={i}><code>{r.path}</code> · {r.status} · {r.revision}</p>)}
   </details>}
  </div>
 </details>
}
export function HealthReadiness({m,index}){
 const root=useRef(null)
 const {projectQuality,workflow,contracts}=m.content||{}
 useEffect(()=>{
  const reveal=()=>{
   const selector={'#workflow':'.hc-workflow','#documentation':'.hc-quality','#contracts':'.hc-contracts','#mapping-changes':'[data-semantic-diff]'}[location.hash]
   if(!selector)return
   const panel=root.current?.closest('.health')?.querySelector(selector)
   if(!panel)return
   panel.open=true
   panel.querySelector('summary')?.focus({preventScroll:true})
   panel.scrollIntoView({block:'start'})
  }
  reveal()
  window.addEventListener('hashchange',reveal)
  return ()=>window.removeEventListener('hashchange',reveal)
 },[])
 if(!workflow&&!projectQuality&&!contracts)return null
 function close(e){
  if(e.key!=='Escape'||e.defaultPrevented||e.target.matches('select,input'))return
  const group=e.target.closest('details[open]')
  if(group){group.open=false;group.querySelector('summary')?.focus();e.stopPropagation()}
 }
 return <div className="hc-readiness" ref={root} onKeyDown={close}>
  {workflow&&<Workflow data={workflow} {...{index,m}}/>}
  {projectQuality&&<Documentation data={projectQuality} {...{index,m}}/>}
  {contracts&&<ContractPanel m={m}/>}
 </div>
}
