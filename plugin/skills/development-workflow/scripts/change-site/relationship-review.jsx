import React,{useState} from 'react'
import {ledger} from './relationship-ledger.mjs'

// Local files only. No project writes or automatic approval on report load.
function projectRows(input,m){
 const scan=input.importPlan?.scan
 if(!m.id||input.project!==m.id||!input.revision||input.revision!==m.content.revision)
  throw Error('Select a current import report for this project revision.')
 const items=scan?.relationshipReview?.items
 if(!Array.isArray(items)||items.length>20000)throw Error('Expected a bounded content import report with relationship suggestions.')
 if(![scan.features,scan.operations,scan.relationships].every(list=>Array.isArray(list)&&list.length<=100000))
  throw Error('Invalid import inventory.')
 const features=new Map(scan.features.map(f=>[f.id,f.name]))
 const paths=new Map(scan.operations.map(op=>[op.id,op.name]))
 const evidence=new Map()
 for(const r of scan.relationships){
  const label=r.id||r.path
  evidence.set(label,r.reason||r.basis)
  for(const p of r.proposals||[])evidence.set(label+'#'+p.featureId,[p.journey?.reason,p.journey?.alternative,p.relevance,p.basis,p.code,p.path||p.source||p.target,p.symbol,p.action,
   p.line?(p.assertionLine?'Test L':'L')+p.line:'',p.callLine?'Call L'+p.callLine:'',
   p.assertionLine?'Assertion L'+p.assertionLine:'',p.field,p.related?.length?'+'+p.related.length+' matching assertions':''].filter(Boolean).join(' · '))
 }
 const seen=new Set()
 return items.map(row=>{
  const {key,fingerprint,featureId,kind,status}=row
  const ref=kind==='test'?row.path:row.id
  if(seen.has(key)||!features.has(featureId)||![key,fingerprint,featureId,ref].every(s=>typeof s==='string'&&s.length<=4096)||
    !['actor','reason'].every(k=>row[k]==null||typeof row[k]==='string'&&row[k].length<=1024)||
    !['pending','stale','accepted','rejected'].includes(status))throw Error('Invalid relationship row.')
  seen.add(key)
  const decision={key,fingerprint,status,actor:row.actor||'',reason:row.reason||''}
  const label=[paths.get(ref)||ref,featureId,features.get(featureId)].filter(Boolean).join(' → ')
  const why=[row.classification,evidence.get(ref+'#'+featureId)||evidence.get(ref)].filter(Boolean).join(' · ')
  return {decision,label,why,kind}
 })
}
// This is a read-only projection of the same report used for decisions.
function traceSummary(scan){
 const graph=scan.callGraph
 if(!Array.isArray(graph?.entries))return null
 const label=x=>typeof x==='string'&&x.length<=8192
 const validHandlers=e=>e.handlers==null||Array.isArray(e.handlers)&&e.handlers.length<=512&&e.handlers.every(h=>label(h.symbol)&&label(h.status)&&(h.line==null||Number.isSafeInteger(h.line)))
 if(graph.entries.length>20000||graph.entries.some(e=>!label(e.id)||!validHandlers(e)||
   e.limits!=null&&(!Array.isArray(e.limits)||e.limits.length>512||!e.limits.every(label))||
   e.budget&&(!label(e.budget.mode)||!Number.isInteger(e.budget.visits)||!Number.isInteger(e.budget.used))))
  throw Error('Invalid trace entries.')
 const ids=new Set((scan.declarations||[]).map(r=>r.id))
 const paths=graph.entries.map(e=>({id:e.id,limits:e.limits,handlers:e.handlers,mode:e.budget?.mode,
  used:e.budget?.used,visits:e.budget?.visits,count:Array.isArray(e.reachable)?e.reachable.length:undefined}))
 const frontier=graph.frontier||[]
 const integer=v=>Number.isSafeInteger(v)&&v>=0
 const operations=scan.comparison?.operations??[]
 if(!Array.isArray(operations)||operations.length>4096||operations.some(r=>!label(r?.operationId)||
   !['added','removed','uncertainAdded','uncertainRemoved'].every(k=>integer(r[k]))||
   typeof r.contextChanged!=='boolean'||typeof r.partial!=='boolean'))throw Error('Invalid comparison rows.')
 if(graph.entries.some(e=>e.callers&&(!Array.isArray(e.callers)||e.callers.length>24||e.callers.some(c=>
   !label(c?.path)||!integer(c.line)||c.shared&&!integer(c.consumers)||c.effectLine&&!integer(c.effectLine)||
   c.eventLine!==undefined&&!integer(c.eventLine)||c.invocationLine!==undefined&&!integer(c.invocationLine)||
   c.routeSource&&(!label(c.routeSource.path)||!integer(c.routeSource.line))||
   c.conditionLine&&!integer(c.conditionLine)))))throw Error('Invalid request sites.')
 const calls=new Map(graph.entries.map(e=>[e.id,e.callers||[]]))
 const comparison=scan.comparison
 const links=comparison?.assertionChanges??[]
 let remaining=4096
 if(!Array.isArray(links)||links.length>4096||links.some(r=>!label(r?.path)||!integer(r.groups)||!integer(r.links)||
  !Array.isArray(r.details)||(remaining-=r.details.length)<0||r.details.some(d=>!label(d?.symbol)||!label(d.source)||
   !label(d.groupId)||!integer(d.count)||d.status!=null&&!integer(d.status)||d.previousLocations!==undefined&&(!Array.isArray(d.previousLocations)||
    d.previousLocations.length>8||d.previousLocations.some(l=>!l||typeof l!=='object'||
     l.state!=null&&!['previous','retained','same coordinates','no longer linked'].includes(l.state)||l.basis!==undefined&&!label(l.basis)||['line','callLine','helperLine','assertionLine'].some(k=>l[k]!=null&&!integer(l[k])))))))
  throw Error('Invalid test comparison rows.')
 if(!Array.isArray(frontier)||frontier.length>5000||frontier.some(r=>!label(r.from)||!label(r.reason)||
   r.line&&!Number.isInteger(r.line)||r.reasonCode&&!label(r.reasonCode)||r.to&&!label(r.to)||r.symbol&&!label(r.symbol))||
   comparison&&(!label(comparison.status)||!Array.isArray(comparison.reasons)||comparison.reasons.length>512||!comparison.reasons.every(label)||
    comparison.compareOperation!=null&&!label(comparison.compareOperation)||
    ['assertionChanges','addedAssertions','addedAssertionLinks'].some(k=>comparison.counts?.[k]!==undefined&&!integer(comparison.counts[k]))||
    comparison.counts?.droppedSuggestions!==undefined&&!integer(comparison.counts.droppedSuggestions)||
    !['removedEdges','lostTestEvidence','uncertain'].every(k=>integer(comparison.counts?.[k]))))
  throw Error('Invalid trace evidence.')
 return {paths,ids,frontier,comparison,operations,calls}
}
function AssertionChanges({files}){
 const [path,setPath]=useState('')
 const row=files.find(f=>f.path===path)
 return <>
  <label>Changed test file <select style={{maxWidth:'100%'}} value={row?path:''} onChange={e=>setPath(e.target.value)}>
   <option value="">Choose a file ({files.length})</option>
   {files.map((f,i)=><option key={i} value={f.path}>{f.path}</option>)}
  </select></label>
  {row&&<div style={{overflowWrap:'anywhere'}}>
   <p>{row.path} · {row.groups} groups · {row.links} links to review{row.sameSource===true?' · same test source':''}{row.differentVersion===true?' · analysis version changed':''}{row.partial===true?' · partial':''}</p>
   {row.details.slice(0,20).map((d,i)=><p key={i}>{d.source} · {d.symbol} × {d.count}{d.status?' · HTTP '+d.status:''} · {d.groupId}
    {d.previousLocations?.map((l,k)=><span key={k}> · {l.basis||'Previous'}{l.state?' · '+l.state:''}{l.line?' · test L'+l.line:''}{l.callLine?' · call L'+l.callLine:''}{l.helperLine?' · helper L'+l.helperLine:''}{l.assertionLine?' · assertion L'+l.assertionLine:''}</span>)}
    {d.locationsTruncated===true?' · locations limited':''}</p>)}
   {row.details.length>20&&<p>See the JSON report for the remaining recorded groups.</p>}
   {row.detailsTruncated===true&&<p>Group details limited. Check the original scan.</p>}
  </div>}
 </>
}
function TraceDetails({report}){
 const [id,setId]=useState('')
 if(!report)return null
 const {paths,ids,frontier,comparison,operations,calls}=report
 const change=operations.find(row=>row.operationId===id)
 const sites=calls.get(id)||[]
 const selected=paths.find(e=>e.id===id)
 const stopped=frontier.filter(r=>r.operationId===id)
 const samples=paths.filter(e=>e.limits?.length&&ids.has(e.id))
 return <details>
  <summary>Trace details · {frontier.length} recorded stops</summary>
  {comparison&&<p>Baseline comparison · {comparison.status} · {comparison.counts.removedEdges} lost call links · {comparison.compareOperation?'Only '+comparison.compareOperation+' · tests excluded':comparison.counts.lostTestEvidence+' test evidence changes'+
    (comparison.counts.addedAssertionLinks?' · '+comparison.counts.addedAssertionLinks+' additional assertion links':'')+
    (comparison.counts.addedAssertions?' · '+comparison.counts.addedAssertions+' additional assertion signals':'')+
    (comparison.counts.assertionChanges?' · '+comparison.counts.assertionChanges+' assertion link changes':'')+
    (comparison.counts.droppedSuggestions==null?'':' · '+comparison.counts.droppedSuggestions+' dropped suggestions')} · {comparison.counts.uncertain} uncertain. {comparison.reasons.join(' ')}</p>}
  {comparison?.truncated===true&&<p>Details limited. Use --compare-operation with an operation ID to narrow the report.</p>}
  {!!comparison?.assertionChanges?.length&&<AssertionChanges files={comparison.assertionChanges}/>}
  {operations.length>0&&<p>Changed operations · {operations.length}{comparison.operationsTruncated===true?'+':''} · {operations.slice(0,8).map(r=>r.operationId).join(', ')}{operations.length>8?' …':''}</p>}
  {samples.length>0&&<p>Recorded paths to review · {samples.slice(0,12).map(e=>e.id).join(', ')}{samples.length>12?' …':''}</p>}
  <label>Operation ID <input list="hc-operation-ids" value={id} onChange={e=>setId(e.target.value)} placeholder="Choose an operation"/></label>
  <datalist id="hc-operation-ids">{[...new Set([...operations.map(r=>r.operationId),...paths.map(e=>e.id)])].map(key=><option key={key} value={key}/>)}</datalist>
  {change&&<p>Call links · {change.added} added · {change.removed} removed · {change.uncertainAdded} possible additions · {change.uncertainRemoved} possible removals{change.contextChanged?' · request selector changed':''}{change.partial?' · partial traversal':''}</p>}
  {sites.map((site,i)=><p key={i} style={{overflowWrap:'anywhere'}}>Caller · {site.path} L{site.line}{site.routeSource?' · route '+site.routeSource.path+' L'+site.routeSource.line:''}{site.shared?' · shared component on '+site.consumers+' pages':''}{site.invocationLine?' · invocation L'+site.invocationLine:''}{site.eventLine?' · event binding L'+site.eventLine:''}{site.effectLine?' · effect L'+site.effectLine:''}{site.conditionLine?' · condition L'+site.conditionLine:''}</p>)}
  {id&&!selected&&<p>No resolved entry with this ID.</p>}
  {selected&&<>
   {selected.mode&&<p>{selected.mode} · {selected.used} of {selected.visits} visits · {selected.count} reachable symbols</p>}
   {selected.handlers?.map(h=><p key={h.symbol}>{h.symbol} · {h.status}{h.line?' · L'+h.line:''}</p>)}
   {selected.limits?.length>0&&<p>{selected.limits.join(' · ')}</p>}
   {stopped.slice(0,8).map((r,i)=><p key={i} style={{overflowWrap:'anywhere'}}>{r.from}{r.line?' L'+r.line:''}{r.to||r.symbol?' → '+(r.to||r.symbol):''} · {r.reason}{r.reasonCode?' · '+r.reasonCode:''}</p>)}
   {stopped.length>8&&<p>See the JSON report for {stopped.length-8} more stops.</p>}
   {selected.limits?.some(x=>/call limit|depth limit/i.test(x))&&selected.mode!=='deep'&&<p>Repeat the import with <code>--deep {selected.id}</code> to extend only this trace.</p>}
  </>}
  <p>Static analysis only. Callback dispatch and runtime results require separate evidence.</p>
 </details>
}
export function RelationshipReview({m,onReport}){
 const [rows,setRows]=useState([]),[at,setAt]=useState(0),[error,notify]=useState(''),[busy,setBusy]=useState(false)
 const [trace,report]=useState(null),[loaded,setLoaded]=useState(false)
 const [filter,search]=useState(''),[kind,select]=useState('')
 if(!document.querySelector('meta[name="genora-selection"]')||!m.id)return null
 const visible=rows.filter(r=>(!kind||r.kind===kind)&&[r.label,r.why].join(' ').toLowerCase().includes(filter.toLowerCase().trim()))
 const row=visible[at],draft=row?.decision
 const ready=rows.filter(r=>['accepted','rejected'].includes(r.decision.status))
 async function load(event){
  const file=event.target.files[0]
  event.target.value=''
  if(!file)return
  setBusy(true)
  try{
   if(file.size>48*1024*1024)throw Error('Use a smaller product scope. The report limit is 48 MiB.')
   const data=JSON.parse(await file.text())
   const list=projectRows(data,m)
   const paths=data.importPlan.scan.callGraph?.diagnostics
   const summary=traceSummary(data.importPlan.scan)
   if(paths&&(![paths.resolved,paths.attempted].every(Number.isSafeInteger)||!Array.isArray(paths.incomplete)||!Array.isArray(paths.missing)))
    throw Error('Invalid trace diagnostics.')
   onReport?.(data)
   report(summary);setLoaded(true)
   setRows(list);setAt(0);search('');select('')
   notify((list.length?'Review each suggestion. Download before leaving this page.':'No suggested relationships in this report.')+
    (paths?' Static paths for '+paths.resolved+' of '+paths.attempted+' operations. '+paths.incomplete.length+' partial, '+paths.missing.length+' unresolved. See import checks for affected IDs.':''))
  }catch(e){notify(e instanceof SyntaxError||e instanceof TypeError?'Invalid import report.':e.message)}
  finally{setBusy(false)}
 }
 function update(fields){
  setRows(rows.map(r=>r===row?{...r,decision:{...draft,...fields}}:r))
  notify('')
 }
 function download(){
  const decisions=ready.map(r=>r.decision)
  try{ledger(decisions)}catch(e){notify(e.message);return}
  const blob=new Blob([JSON.stringify(decisions,null,2)],{type:'application/json'})
  if(blob.size>524288){notify('Choose a smaller set of decisions. The limit is 512 KiB.');return}
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download='relationship-decisions.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  notify('Use the downloaded JSON with --decisions on your next scan. The project is unchanged.')
 }
 return <fieldset className="hc-relations">
  <legend>Relationship review</legend>
  <label>Load a local content import report <input type="file" accept=".json" disabled={busy||!!rows.length} onChange={load}/></label>
  <p role="status">{error}</p>
  {trace&&<TraceDetails report={trace}/>}
  {!!rows.length&&<>
   <label>Find a feature, operation or file <input type="search" value={filter} onChange={e=>{search(e.target.value);setAt(0)}}/></label>
   <label>Relationship type <select value={kind} onChange={e=>{select(e.target.value);setAt(0)}}>
    <option value="">All</option><option value="endpoint">Operations</option><option value="test">Tests</option>
   </select></label>
   {!row&&<p>No matching suggestions.</p>}
  </>}
  {row&&<>
   <div><button type="button" disabled={!at} onClick={()=>setAt(at-1)}>Previous</button>
    <span aria-live="polite">{at+1} of {visible.length} · {draft.status}</span>
    <button type="button" disabled={at===visible.length-1} onClick={()=>setAt(at+1)}>Next</button></div>
   <strong>{row.label}</strong><p>{row.why}</p>
   <label>Reviewer role <input value={draft.actor} maxLength={120} onChange={e=>update({actor:e.target.value})}/></label>
   <label>Reason without private data <textarea value={draft.reason} maxLength={1024} onChange={e=>update({reason:e.target.value})}/></label>
   <div>{['accepted','rejected','pending'].map((status,i)=><button key={status} type="button" aria-pressed={draft.status===status} onClick={()=>update({status})}>{['Accept','Reject','Defer'][i]}</button>)}</div>
   <p>Export only the {ready.length} decisions in this report. Keep earlier files for other scopes.</p>
   <div><button type="button" disabled={!ready.length} onClick={download}>Download decisions</button></div>
  </>}
  {loaded&&<button type="button" disabled={busy} onClick={()=>{
   if(rows.length&&!window.confirm('Close this report and discard unsaved decisions?'))return
   onReport?.(null);setRows([]);report(null);setLoaded(false);notify('')
  }}>Close report</button>}
 </fieldset>
}
