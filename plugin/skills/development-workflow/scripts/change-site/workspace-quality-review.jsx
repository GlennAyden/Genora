import React,{useEffect,useMemo,useState} from 'react'
import {workspaceReview} from './workspace-data-review.mjs'
import {Button,Details,Panel,Row,Select,Empty} from './workspace-ui.jsx'
import {labels,matches,unique} from './workspace-route.mjs'
import {statuses,reviewState,reviewData,pendingReview} from './review-state.mjs'
import {changeNote} from './review-filters.mjs'
import {strictJSON} from './strict-json.mjs'
import {useQuality,qlink,display,plural,Search,Paged,Lines} from './workspace-quality-common.jsx'

// Isolate the preview from persisted checklists. Discard it when the snapshot is unloaded.
const previews=new WeakMap()
function ImportPreview({review,inspect}){
 const [source,set]=useState(''),[error,show]=useState('')
 function parse(){
  try{
   const raw=strictJSON(source)
   const incoming=reviewData(raw,review,new Set(review.items.map(i=>i.id)))
   inspect(incoming)
  }catch{show('Check the project, revision and review format. Your draft was left unchanged.')}
 }
 return <div className="gw-stack"><textarea rows={8} aria-label="Incoming JSON" placeholder="Paste a review draft" value={source} onChange={e=>set(e.target.value)}/>
 <Button onClick={parse}>Compare draft</Button>{error&&<p role="alert">{error}</p>}</div>
}
function Drafts({review,entries,tools,initial,domain,readOnly}){
 const {open,q,data,close}=useQuality()
 const [message,show]=useState('')
 const changes=Object.keys(entries).filter(id=>entries[id]?.note!==initial[id]?.note||entries[id]?.state!==initial[id]?.state)
 const compare=()=>tools.compare(initial)
 const identity=()=>open('Project identity',<Details record={{id:review.id,revision:review.revision,title:data.project.title}}/>)
 const recover=()=>open('Recover',<><p>Preview the previous notes. The active draft will stay unchanged.</p><div className="gw-bar"><Button onClick={compare}>Compare draft</Button><Button onClick={close}>Cancel</Button></div></>)
 return <div className="gq-validation gq-drafts"><div className="gq-metrics">
 {[['Scope',data.project.title,'Link a matching project',identity],['Storage','Local draft','Session preview',tools.exportDraft],['Earlier revision',plural(q.review.stale,'note'),'Review before replacing',recover],['Needs review',plural(changes.length,'change'),'Compare visible notes',compare]].map(([k,v,n,action])=><button key={k} className="gq-metric" onClick={action}>{k}<strong>{v}</strong><small>{n}</small></button>)}</div>
 <div className="gq-grid gq-tall"><Panel title="Saved drafts">
 <Row title="Active tab" detail={labels(['Current revision',review.revision])} note="Active" onClick={tools.exportDraft}/>
 {q.review.recovery.length?<Lines rows={q.review.recovery.map(r=>({...r,name:r.source,description:r.revision}))}/>:
 <Row title="Browser backup" detail="No earlier draft recorded" note="Unavailable" onClick={recover}/>}
 <Row title="Incoming JSON" detail="Verify project and folder before importing" note={readOnly?'Read-only':'Preview'} onClick={tools.importDraft}/>
 <div className="gw-bar"><Button onClick={compare}>Compare visible notes</Button><Button onClick={recover}>Recover</Button><Button kind="selected" onClick={compare}>Resolve changes</Button></div>
 <h2>Save recovery</h2><p role="status">{message||'Preview a failed save without changing the active review.'}</p>
 <div className="gw-bar"><Button disabled={readOnly} onClick={()=>show('Save failed · Your note was retained in this preview.')}>Simulate save failure</Button><Button disabled={readOnly||!message.startsWith('Save failed')} onClick={()=>show('Retry preview complete. Your notes are still in this session.')}>Retry save</Button></div>
 </Panel>
 <Panel title="Draft actions">
 <Row title="Link a project" detail="Confirm project and folder identity" onClick={identity}/>
 <Row title="Import JSON" detail="Preview before replacing a local draft" onClick={tools.importDraft}/>
 <Row title="Export project draft" detail="Review the contents of the file" onClick={tools.exportDraft}/>
 <Row title="Compare draft" detail="Compare notes and inspect conflicts" onClick={compare}/>
 <Row title="Review older evidence" detail="Check against the active revision" href={qlink('Review',null,{status:pendingReview})}/>
 <Row title="Return to checklist" detail={labels([domain,'Manual assessment'])} href={qlink('Review',null,{domain})}/></Panel>
 </div></div>
}
export function QualityReview({readOnly=false}){
 const {model}=useQuality()
 const [catalog,setCatalog]=useState()
 const [attempt,retry]=useState(0)
 const source=model.review
 const review=useMemo(()=>workspaceReview(source,catalog),[source,catalog])
 useEffect(()=>{
  if(review.state!=='pending')return
  let active=true
  const url=new URL('assets/review-catalog.js',location.href)
  if(attempt)url.searchParams.set('retry',String(attempt))
  import(url.href).then(({default:data})=>{if(active)setCatalog(data??null)},()=>{if(active)setCatalog(null)})
  return ()=>{active=false}
 },[source,attempt,review.state])
 if(review.state==='pending')return <p role="status">Loading the review checklist…</p>
 if(review.state==='empty')return <Empty>No checks are defined for this project.</Empty>
 const partial=review.state==='partial'
 const message=<div className="gq-notice gw-between" role="alert"><span>{review.warning}</span>
  <Button onClick={()=>{setCatalog(undefined);retry(n=>n+1)}}>Retry</Button></div>
 if(review.state==='unavailable')return message
 return <>{partial&&message}<Checklist review={review} source={source}
  standards={catalog?.standards||source.standards||[]} readOnly={readOnly||partial}/></>
}
function Checklist({review,source,standards,readOnly}){
 const {q,p,tab,item,open,close}=useQuality()
 const items=review.items||[],domains=review.domains||[],revision=review.revision
 const initial=Object.fromEntries(q.review.groups.flatMap(g=>g.items.filter(i=>i.note||i.revision).map(r=>[r.id,{state:r.status,note:r.note||'',revision:r.revision}])))
 const [entries,set]=useState(()=>previews.get(source)||initial)
 const [domain,choose]=useState(()=>items.find(i=>i.id===item)?.domain||domains.find(d=>d===p.get('domain'))||domains[0])
 const [query,search]=useState(''),[group,setGroup]=useState(''),[status,setStatus]=useState(p.get('status')||'')
 const [focus,pick]=useState(item),[message,show]=useState('')
 const current=i=>reviewState(entries[i.id],revision)
 const scoped=items.filter(i=>i.domain===domain)
 const filtered=scoped.filter(i=>(!group||i.group===group)&&(!status||status===current(i)||i.id===focus)&&matches(query,i.id,i.label,i.text,i.group))
 const selected=filtered.find(i=>i.id===focus)||filtered[0]
 function change(patch){
  if(readOnly)return
  const entry=changeNote(entries[selected.id],patch,revision)
  if(!entry){show('Add evidence or a reason before changing the status.');return}
  const next={...entries,[selected.id]:entry}
  set(next);previews.set(source,next);show('Preview only · Your notes stay in this session.')
 }
 function compare(incoming){
  const keys=unique([...Object.keys(entries),...Object.keys(incoming)])
  open('Compare draft',<><Paged rows={keys}>{id=><details key={id}><summary>{id} · {JSON.stringify(entries[id])===JSON.stringify(incoming[id])?'Unchanged':'Needs review'}</summary>
   <h3>Active tab</h3><Details record={entries[id]}/><h3>Comparison</h3><Details record={incoming[id]}/></details>}</Paged><p>Preview only. No notes replaced.</p></>)
 }
 const tools={compare,
  importDraft:readOnly?undefined:()=>open('Import JSON',<ImportPreview review={review} inspect={compare}/>),
  exportDraft:()=>open('Export project draft',<pre>{JSON.stringify({schema:1,project:review.id,revision,checks:entries},null,2)}</pre>)}
 if(tab==='Saved drafts')return <Drafts {...{review,initial,entries,tools,domain,readOnly}}/>
 const assessed=items.filter(i=>current(i)!==statuses[0]&&current(i)!==pendingReview)
 function select(id){pick(id);show('')}
 function browseGroups(){
  const groups=unique(scoped.map(i=>i.group))
  open('Browse groups',<><Row title="All groups" onClick={()=>{setGroup('');select(null);close()}}/>
   {groups.map(name=><Row key={name} title={name} current={name===group}
    detail={plural(scoped.filter(i=>i.group===name).length,'check')}
    onClick={()=>{setGroup(name);select(null);search('');setStatus('');close()}}/>)}</>)
 }
 return <div className="gq-stack">
 <div className="gq-controls">{domains.map(d=><Button key={d} aria-pressed={d===domain} onClick={()=>{choose(d);setGroup('');setStatus('');search('');select(null)}}>{d}　{assessed.filter(i=>i.domain===d).length}/{items.filter(i=>i.domain===d).length}</Button>)}</div>
 <div className="gw-between gq-review-head"><div><h2>{plural(items.length,'check')}</h2><small>{assessed.length} assessed　/　Local draft　·　Preview only</small></div>
 <div className="gw-bar"><Button onClick={()=>open('Standards',<Lines rows={standards}/>)}>Standards　·　{standards.length}</Button>
 <Button disabled={readOnly} onClick={tools.importDraft}>Import JSON</Button><Button onClick={tools.exportDraft}>Export draft</Button><Button href={qlink('Saved drafts')}>Saved drafts</Button></div></div>
 {q.review.warning&&<small>{q.review.warning}</small>}
 <div className="gq-pair">
 <Panel title={domain+'　/　Checklist'}><div className="gq-controls"><Search label="Find checks or IDs…" value={query} set={search}/>
 <Select label="Status" options={[[ '', 'Status'],...[...statuses,pendingReview].map(t=>[t,display(t)])]} value={status} onChange={t=>{select(null);setStatus(t)}}/>
 <Select label="Groups" options={[[ '', 'Groups'],...unique(scoped.map(i=>i.group))]} value={group} onChange={setGroup}/></div>
 <Paged rows={filtered} size={6} selected={selected} pageKey={JSON.stringify([domain,group,status,query])}
 footer={(start,end,pager)=><div className="gq-browse"><button onClick={browseGroups}>{start+1}–{end} of {plural(filtered.length,'check')}　·　Browse groups　↗</button>{pager}</div>}>
 {i=><div key={i.id} className={i===selected?'gq-picked':''}><Row title={i.label||i.text} detail={labels([i.id,display(current(i))])} onClick={()=>select(i.id)}/></div>}</Paged></Panel>
 <Panel title="Manual assessment" css="gq-editor">{selected?<><h3>{selected.label||selected.text}</h3><small>{labels([domain,selected.id,revision])}</small>
 <select aria-label="Change status" disabled={readOnly} value={current(selected)} onChange={e=>change({state:e.target.value})}>
 {[...statuses,...(current(selected)===pendingReview?[pendingReview]:[])].map(s=><option key={s} value={s}>{display(s)}　/　Change status</option>)}</select>
 <label>Evidence and notes<textarea readOnly={readOnly} placeholder="Add a reference, finding or reason…" rows={4} value={entries[selected.id]?.note||''} onChange={e=>change({note:e.target.value})}/></label>
 <div className="gw-bar"><Button href={'?view=Review&rv_check='+encodeURIComponent(selected.id)+'#review-list'}>Guidelines</Button>
 <Button onClick={()=>open('Copy link',<input aria-label="Check link" readOnly onFocus={e=>e.target.select()} value={new URL(qlink('Review',selected.id),location.href).href}/>)}>Copy link</Button>
 <Button onClick={()=>open('Original wording',<p>{selected.text}</p>)}>Original wording</Button></div>
 <p role="status">{readOnly?'Read-only preview · Return to edit notes.':message||'Select a status and attach the supporting evidence.'}</p>
 <div className="gw-bar"><Button disabled={readOnly} kind="selected" onClick={()=>show('Draft retained in the preview. No project files changed.')}>Save draft</Button>
 <Button disabled={filtered.length<2} onClick={()=>select(filtered[(filtered.indexOf(selected)+1)%filtered.length].id)}>Review next　→</Button></div>
 </>:<Empty/>}</Panel>
 </div></div>
}
