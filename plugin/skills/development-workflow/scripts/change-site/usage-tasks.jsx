import React from 'react'
import {historyLimit} from './context-history.mjs'
import {Time} from './studio-time.jsx'
import {readerURL} from './document-search.mjs'
import {fmt,domainLabel,measurement} from './usage-model.mjs'

export const actualLabel={linked:'Imported range',standalone:'Log only',missing:'No telemetry',previous:'Earlier measurement',invalid:'Invalid counters',unlinked:'Link unconfirmed'}

export function SourceLink({name,doc}){
 if(doc?.id&&doc.url)return <a href={readerURL(doc,{})} title={doc.title}>{name}</a>
 return <>{name} <small>· {name==='studio.json'?'Studio model':'Not mapped'}</small></>
}
function Quota({q}){
 if(!q)return <p>Weekly quota unavailable.</p>
 if(q.status==='reset')return <p>Weekly quota reset within this range. The periods cannot be compared.</p>
 if(q.status==='comparable')return <p>Weekly account usage {q.start}% → {q.end}%. Other activity may contribute.</p>
 if(!q.status&&Number.isFinite(q.start)&&Number.isFinite(q.end))return <p>Historical quota readings · {q.start}% and {q.end}%. Period not confirmed.</p>
 return <p>Weekly quota comparison requires two readings from the same period.</p>
}
function Actual({t,info}){
 const a=t.actual,{numbers,status}=info
 return <section className="tu-panel" aria-label="Recorded usage">
  <div className="tu-title"><h2>Actual usage</h2>{a?.importedAt&&<small>Imported <Time at={a.importedAt}/></small>}</div>
  {!a?<p>No telemetry for this task. Import totals only from an authorized log range.</p>:<>
   {status==='previous'&&<p className="tu-warning">Earlier measurement · This import predates the current context. Import a matching range to update the summary.</p>}
   {status==='unlinked'&&<p className="tu-warning">Historical import · Its connection to this context is unconfirmed.</p>}
   {status==='invalid'&&<p className="tu-warning">Counters are inconsistent or missing. Check the log range.</p>}
   {numbers&&<dl className="tu-metrics">{Object.entries(numbers).map(([k,n])=><div key={k}><dt>{k}</dt><dd>{fmt(n)}</dd></div>)}</dl>}
   <p>Log entries {a.from}–{a.to} · Total counts cached input once.{!a.importedAt&&' Import time unavailable.'}</p>
   <Quota q={a.quota}/>
  </>}
 </section>
}
function Context({t,info,index}){
 const {prepared,ordered,next,reduction,fileTokens,stale}=info
 const used=ordered.filter(f=>f.used).length,reused=ordered.filter(f=>f.reused).length
 const changed=ordered.filter(f=>f.changed).length
 const timestamp=t.contextAt||(!t.actual&&t.date)
 return <section className="tu-panel" aria-label="Task context">
  <div className="tu-title"><h2>Prepared context</h2>{prepared&&<small>Latest route</small>}
   {prepared&&<small>{timestamp?<>Measured <Time at={timestamp}/></>:'Measurement time unavailable'}</small>}</div>
  {!prepared?<p>No context measurement for this task. Run <code>context route</code> with <code>--task</code> and <code>--remember</code> to record one.</p>:<>
   <p>{t.delta?'Changes only':'Selected sources'} · {fmt(t.selected)} prepared tokens from {fmt(t.total)} local source tokens · {reduction==null?'No baseline':Math.abs(reduction).toFixed(1)+'% text '+(reduction<0?'increase':'reduction')}</p>
   <p>{used} read · {reused} reused · {changed} new or changed · {fmt(t.unresolved)} references to review</p>
   {t.scope?.length>0&&<p>Requested domains · {t.scope.map(domainLabel).join(', ')}</p>}
   {(stale.length>0||t.unresolved>0)&&<div className="tu-warning" role="alert">
    {stale.length>0&&<div>{stale.length} changed or missing since measurement. Check contracts and evidence again.</div>}
    {t.unresolved>0&&<div>Resolve {fmt(t.unresolved)} outstanding references before reusing this context.</div>}
   </div>}
   {next&&<p>{stale.length?'Recheck first':'Largest prepared source'} · <SourceLink name={next.name} doc={index.byPath.get(next.name)}/></p>}
   <p className="tu-note">The local index may differ from this build. {fileTokens!=null&&<>File text totals {fmt(fileTokens)} tokens. </>}Prepared text includes headings, separators and routing messages. Text reduction alone does not establish cost or quota savings.</p>
   {!!ordered.length&&<div role="table" aria-label="Context files" className="tu-files">
    <div className="tu-head" role="row"><span role="columnheader">Source</span><span role="columnheader">Status</span><span role="columnheader">Prepared / source</span></div>
    {ordered.map(f=><div role="row" key={f.name}>
     <span role="cell"><SourceLink doc={index.byPath.get(f.name)} name={f.name}/></span>
     <span role="cell">{f.stale&&<b>Recheck · </b>}{f.used?'Selected':f.reused?'Reused':'Excluded'}</span>
     <span role="cell">{fmt(f.selected)} / {fmt(f.total)}</span>
    </div>)}
   </div>}
  </>}
 </section>
}

const kinds={initial:'Initial read',resume:'Resume',delta:'Delta',reread:'Reread',legacy:'Earlier record'}
function difference(latest,prior){
 if(!prior||![latest.selected,prior.selected].every(n=>Number.isSafeInteger(n)&&n>=0))return '—'
 const n=latest.selected-prior.selected
 return (n>0?'+':n<0?'−':'')+fmt(Math.abs(n))
}
function History({entries}){
 const [expanded,setExpanded]=React.useState(false)
 const rows=Array.isArray(entries)?entries.filter(Boolean).slice().reverse():[]
 const latest=rows[0],initial=rows.findLast(x=>x.kind==='initial')
 const limit=5
 return <section className="tu-panel tu-history" aria-label="Measurement history">
  <div className="tu-title"><h2>Measurement history</h2>{latest&&<small>Newest first · Up to {historyLimit} records</small>}</div>
  {!latest?<p>No history recorded for this task. Earlier task summaries may still be available below.</p>:<>
   <dl className="tu-metrics">
    <div><dt>Latest estimate</dt><dd>{fmt(latest.selected)}</dd></div>
    <div><dt>vs. previous</dt><dd>{difference(latest,rows[1])}</dd></div>
    <div><dt>vs. initial read</dt><dd>{difference(latest,initial)}</dd></div>
   </dl>
   <div role="table" aria-label="Measurements in tokens">
    <div role="row" className="tu-head">
     <span role="columnheader">Measurement</span>
     <span role="columnheader">Estimated text</span>
     <span role="columnheader">Actual usage</span>
    </div>
    {rows.slice(0,expanded?rows.length:limit).map((row,i)=>
     <div role="row" key={i}>
      <span role="cell"><strong>{Object.hasOwn(kinds,row.kind)?kinds[row.kind]:kinds.legacy}</strong> <small>{row.at?<Time at={row.at}/>:'Time unavailable'}</small></span>
      <span role="cell"><span className="tu-unit">Estimated </span>{fmt(row.selected)}</span>
      <span role="cell"><span className="tu-unit">Actual </span>{fmt(measurement(row).numbers?.Total)}</span>
     </div>)}
   </div>
   {rows.length>limit&&<div className="tu-pager"><button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show latest five':'Show all '+fmt(rows.length)+' measurements'}</button></div>}
   <p className="tu-note">Differences compare estimated text tokens. Actual usage comes from imported ranges, which can overlap. A dash means unavailable.</p>
  </>}
 </section>
}

export function Tasks({t,info,index,mode,missing,reset}){
 if(missing)return <p role="status">Task unavailable in this view. <a href={reset}>Reset task selection</a></p>
 if(!t)return <section className="tu-panel">
  <h2>{mode==='excluded'?'Local history excluded':'No measurements yet'}</h2>
  <p>{mode==='excluded'?'This static export omits task history and account metrics by default. Open the project locally to review measurements.':<>Run <code>context route</code> with <code>--task</code> and <code>--remember</code>, then reopen Studio. Task records stay outside .room.</>}</p>
 </section>
 return <>
  <p role="status">{mode==='included'?'Shared snapshot':'Local task history'} · Selected task · {t.task}
   {t.date&&<> · Updated <Time at={t.date}/></>}</p>
  <History key={t.key} entries={t.measurements}/>
  <Actual t={t} info={info}/>
  <Context {...{t,info,index}}/>
 </>
}
