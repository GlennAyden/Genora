import {FilterReset} from './studio-ui.jsx'
import React,{useMemo,useState} from 'react'
import {toolState} from './registry-tools.mjs'
import {defaults,readUsage,usageURL,measurement,sourceIndex,sourcePage,domainLabel,fmt} from './usage-model.mjs'
import {SourceLink,Tasks,actualLabel} from './usage-tasks.jsx'
import './usage.css'

function Overview({index,t,info}){
 const {prepared,status,numbers,stale}=info
 const last=t?.measurements?.at(-1)
 const current=status==='linked'||status==='standalone'
 return <dl className="tu-summary" aria-label="Token summary">
  <div><dt>Project estimate</dt><dd>{fmt(index.total)}</dd>
   <dd className="tu-note"><small>{index.sources.length?index.total==null?'Incomplete estimate':fmt(index.sources.length)+(index.sources.length===1?' source':' sources')+' · one full read':'No indexed sources'}</small></dd></div>
  <div><dt>Task context</dt><dd>{last?fmt(last.selected):prepared?fmt(t.selected):'—'}</dd>
   <dd className="tu-note"><small>{last?.kind==='resume'?<>{t.task} · Resume estimate</>:prepared?<>{t.task} · {stale.length?'Sources changed':t.delta?'Changes only':'Prepared text'}</>:'No context measurement'}</small></dd></div>
  <div><dt>Actual usage</dt><dd>{current?fmt(numbers.Total):'—'}</dd>
   <dd className="tu-note"><small>{current?t.task+' · ':''}{actualLabel[status]}</small></dd></div>
 </dl>
}

function Sources({index,state,update}){
 const {rows,total,page,pages,count}=sourcePage(index,state)
 const filtered=!!(state.q.trim()||state.filter)
 const reset=()=>update({filter:'',q:'',sort:defaults.sort,page:1})
 const unknown=state.filter&&!index.domains.includes(state.filter)
 return <>
  <div className="tu-filters" role="search" aria-label="Source filters">
   <input type="search" aria-label="Search sources" placeholder="Search files, titles or IDs" value={state.q} onChange={e=>update({q:e.target.value})}/>
   <select aria-label="Source domain" value={state.filter} onChange={e=>update({filter:e.target.value})}>
    <option value="">All domains</option>
    {unknown&&<option value={state.filter}>Unavailable domain</option>}
    {index.domains.map(d=><option key={d} value={d}>{domainLabel(d)}</option>)}
   </select>
   <select aria-label="Sort sources" value={state.sort} onChange={e=>update({sort:e.target.value})}>
    <option value="largest">Most tokens</option><option value="smallest">Fewest tokens</option>
    <option value="name">File name</option><option value="domain">Domain</option>
   </select>
   <FilterReset type="button" onClick={reset} disabled={!filtered&&page===1&&state.sort==='largest'&&!state.q}>Reset</FilterReset>
  </div>
  <p role="status">{!index.sources.length?'No sources yet. Add project documents and reopen Studio.':!count?'No matching sources. Change the filters or choose Reset.':
   <>{count} {count===1?'source':'sources'} · {total==null?'Incomplete estimate':fmt(total)+' tokens'}{total>0&&' · Share of '+(filtered?'filtered results':'all sources')}</>}</p>
  {!!count&&<div role="table" aria-label="Project documents and data" className="tu-table">
   <div role="row" className="tu-head">{['Source','Domain','Tokens','Share'].map(s=><span key={s} role="columnheader">{s}</span>)}</div>
   {rows.map((x,i)=>{
    const ratio=total>0?x.tokens/total:null
    const pct=ratio==null?'—':ratio>0&&ratio<.001?'<0.1%':(ratio*100).toFixed(1)+'%'
    return <div role="row" key={x.doc?.id||x.name+i}>
     <span role="cell"><SourceLink name={x.name} doc={x.doc}/></span>
     <span role="cell">{domainLabel(x.domain)}</span>
     <span role="cell">{fmt(x.tokens)}<span className="tu-unit"> tokens</span></span>
     <span role="cell" className="tu-share">{ratio!=null&&<progress aria-label={'Token share · '+x.name} aria-valuetext={pct+' · '+fmt(x.tokens)+' of '+fmt(total)+' tokens'} max={total} value={x.tokens}/>}{pct}</span>
    </div>
   })}
  </div>}
  {pages>1&&<div className="tu-pager">
   <button disabled={page===1} onClick={()=>update({page:page-1})}>Previous</button>
   <span aria-live="polite">{page} / {pages}</span>
   <button disabled={page===pages} onClick={()=>update({page:page+1})}>Next</button>
  </div>}
  <p className="tu-note">Estimates use o200k_base for the text in this build, including project data when present. Chat, instructions and images are excluded. Opening this page does not call a model.</p>
 </>
}

export function Usage({m}){
 const {tasks=[],mode}=m.usage||{}
 const index=useMemo(()=>sourceIndex(m),[m])
 const p=new URLSearchParams(location.search)
 const [state,set]=useState(()=>readUsage(p,toolState('usageFilters',{name:'',filter:''}),tasks))
 const t=state.task?tasks.find(x=>x.key===state.task):tasks[0]
 const info=useMemo(()=>measurement(t),[t])
 const href=patch=>usageURL(p,{...state,task:state.task||t?.key,...patch})
 function update(patch){
  const next={...state,task:state.task||t?.key,...('task' in patch?{}:{page:1}),...patch}
  history.replaceState({...history.state,usageFilters:null,studioOrigin:null},'',usageURL(p,next))
  set(next)
 }
 const count=m.content?.fingerprints?Object.keys(m.content.fingerprints).length:null
 return <section className="home usage">
  <div className="tu-title">
   <h1>Token usage</h1>
   <small>{m.content?.revision&&<>Revision <code title={m.content.revision}>{String(m.content.revision).slice(0,12)}</code> · </>}{count==null?'Index unavailable':fmt(count)+' indexed objects'}</small>
  </div>
  <Overview index={index} t={t} info={info}/>
  <div className="tu-tools">
   <nav aria-label="Usage sections">{['sources','tasks'].map(tab=>
    <a key={tab} href={href({tab})} aria-current={tab===state.tab?'page':undefined}>{tab==='sources'?'Sources':'Tasks'}</a>)}</nav>
   {state.tab==='tasks'&&tasks.length>0&&<label>Task
    <select aria-label="Task" value={t?.key||''} onChange={e=>update({task:e.target.value})}>
     {!t&&<option disabled value="">Choose a task</option>}
     {tasks.map(x=><option value={x.key} key={x.key}>{x.task}</option>)}
    </select></label>}
  </div>
  {state.tab==='sources'?<Sources {...{index,state,update}}/>:
   <Tasks {...{t,info,index,mode}} missing={!!state.task&&!t} reset={href({task:''})}/>}
 </section>
}
