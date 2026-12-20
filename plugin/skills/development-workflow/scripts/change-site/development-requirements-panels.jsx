import React,{useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {selectRequirements} from './development-data.mjs'
import {join,refs,targetName,Inspect,Route,Criterion,Origin,Traceability} from './development-requirements-evidence.jsx'

export function Related(){
 const {pageData:page}=useDevelopment()
 return <div className="gw-stack gdq-panel">
 <p>{join([page.work?.id,page.title,page.active?.stage,page.active?.taskId])}</p>
 {page.requirements.map(r=><div key={r.id} className="gw-stack gdq-card">
 <h3>{join([r.id,r.title])}</h3>
 <p>{join([r.featureId,r.featureName])||'No verified feature.'}</p>
 <p>{join([refs(r.criterionIds),refs(r.origin)])||'No linked criteria or sources.'}</p>
 <div><Route intent={r.destination}>Product</Route></div></div>)}
 {page.features.map(f=><div className="gw-bar" key={f.id}>{join([f.id,f.name])}<Route intent={f.destination}>Feature</Route></div>)}
 <div className="gw-bar"><Route intent={page.actions.task}>Open {page.active?.taskId||'task'}</Route>
 <Route intent={page.actions.roadmap}>Roadmap</Route>
 <Inspect title="Traceability" body={<Traceability/>}/></div>
 </div>
}

function Access(){
 const {pageData:page}=useDevelopment()
 return <>
 <p>These permissions describe the product. They do not change Studio access.</p>
 {page.roles.map(role=><div className="gw-stack gdq-card" key={role.id}>
 <h3>{role.name||role.id}</h3>
 {role.description&&<p>{role.description}</p>}
 {role.access&&<p>{role.access}</p>}
 {page.permissions.filter(p=>p.roleId===role.id).map((p,i)=><p key={i}>{join([p.action,p.allowed?'Allowed':'Denied',p.reason])}</p>)}
 </div>)}
 {!page.permissions.length&&<p>No explicit permissions recorded.</p>}
 </>
}

export function Rules({category}){
 const {pageData:page}=useDevelopment()
 const rules=page.rules.filter(r=>r.category===category)
 return <div className="gw-stack gdq-panel">
 {rules.map((rule,i)=><div key={i} className="gw-stack gdq-card">
 <h3>{rule.summary||rule.title||rule.ref.id}</h3>
 {rule.action&&<p>{rule.action}</p>}
 {rule.condition&&<p>{rule.condition}</p>}
 {rule.recovery&&<p>Recovery · {rule.recovery}</p>}
 <small>{join([rule.ref.id,refs(rule.roleIds)])}</small>
 </div>)}
 {!rules.length&&<p>No rules have been recorded in this category.</p>}
 {category==='access'&&<Access/>}
 {category==='priority'&&<>
 {page.requirements.map(r=><p key={r.id}>{join([r.id,'Priority',r.priority||'Not set'])}</p>)}
 <p>{page.scope.deferred.length?'Deferred · '+refs(page.scope.deferred):'No deferrals recorded.'}</p>
 <p>Deferral leaves the criterion open. Review decisions for the recorded reason.</p>
 <div><Inspect title="Decisions" body={<Decisions/>}/></div></>}
 <div className="gw-bar"><Route intent={page.actions.product}>Product</Route>
 <Inspect title="Requirement sources" body={<Origin/>}/></div>
 </div>
}

export function Decisions(){
 const {pageData:page,open}=useDevelopment()
 return <div className="gw-stack gdq-panel">
 {!page.decisions.length&&<p>No decision is linked to these requirements.</p>}
 {page.decisions.map(d=>{
  const links=page.trace.find(t=>t.decision.id===d.id)
  return <div key={d.id} className="gw-stack gdq-card">
  <h3>{join([d.id,d.title,d.status])}</h3>
  <p>{d.reason||'No rationale recorded. Review this decision.'}</p>
  {links&&<>
  <p>{join([links.state,refs(links.requirements),refs(links.related)])}</p>
  {links.criteria.map(id=><Row key={id} title={id} onClick={()=>open(id,<Criterion id={id}/>)}/>)}
  </>}
  </div>
 })}
 <div className="gw-bar"><Inspect title="Traceability" body={<Traceability/>}/>
 <Inspect title="Related work" body={<Related/>}/></div>
 </div>
}

export function Scope(){
 const {pageData:page}=useDevelopment()
 const {scope}=page
 return <div className="gw-stack gdq-panel">
 <p>{scope.summary||'No scope summary recorded.'}</p>
 <dl><div><dt>Targets</dt><dd>{scope.targets.map(targetName).join(' + ')||'Not recorded'}</dd></div>
 {['included','excluded','deferred','decisions'].map(key=><div key={key}><dt>{key}</dt><dd>{refs(scope[key])||'None recorded'}</dd></div>)}</dl>
 <div className="gw-bar"><Inspect title="Decisions" body={<Decisions/>}/>
 {page.canPreview&&<Inspect title="Review a scope change" body={<ChangePreview revision={page.revision}/>}>Preview change</Inspect>}</div>
 </div>
}

// Review states live only in this dialog. Recompute against the current snapshot
// so losing access, going offline or receiving a newer revision removes the comparison.
export function ChangePreview({revision}){
 const {pageData:page,close}=useDevelopment()
 const [mode,setMode]=useState('review')
 const [selected,select]=useState(null)
 const {preview,previewReason}=selectRequirements(page,{action:'preview',baseRevision:revision})
 if(!preview)return <div className="gw-stack">
 <p role="status">{previewReason||'This preview is no longer available. Check your connection and access.'}</p>
 <div><Button onClick={close}>Review current requirements</Button></div></div>
 const choosing=mode==='review'
 const affected=page.criteria.filter(c=>preview.affected.some(r=>r.kind==='criterion'&&r.id===c.id))
 const detail=affected.find(c=>c.id===selected)
 function escape(e){
  if(e.key==='Escape'&&detail){e.preventDefault();select(null)}
 }
 return <div className="gw-stack gdq-panel" onKeyDown={escape}>
 <p className="gdq-summary">Simulation · {revision} · No changes are saved.</p>
 <p>{preview.reason}</p>
 <dl><div><dt>Targets</dt><dd>{preview.targets.map(targetName).join(', ')||'Not specified'}</dd></div>
 {[['Affected',preview.affected],['Recheck',preview.recheck],['Unchanged',preview.unchanged]].map(([label,list])=>
 <div key={label}><dt>{label}</dt><dd>{refs(list)||'None listed'}</dd></div>)}</dl>
 <p>Permissions and recorded results stay unchanged.</p>
 {choosing?<div className="gw-bar">
 <Button kind="primary" onClick={()=>setMode('accepted')}>Accept preview</Button>
 <Button onClick={()=>setMode('later')}>Decide later</Button>
 <Button onClick={()=>setMode('rejected')}>Reject proposal</Button>
 <Button onClick={close}>Cancel</Button>
 </div>:mode==='accepted'?<>
 <p role="status">Preview accepted locally. Review the affected checks before changing the scope.</p>
 {affected.map(c=><Row key={c.id} title={c.id} detail={c.text} note={c.status} current={c===detail} onClick={()=>select(c.id)}/>)}
 {detail&&<div className="gw-stack gdq-card"><p>{detail.expected}</p>
 <p>{join([refs(detail.caseIds),refs(detail.taskIds),detail.status])}</p>
 <div><Button onClick={()=>select(null)}>Back to preview</Button></div></div>}
 <div><Button onClick={close}>Restore baseline</Button></div>
 </>:mode==='later'?<>
 <p role="status">Decision pending in this preview.</p>
 <div className="gw-bar"><Button onClick={()=>setMode('review')}>Resume review</Button><Button onClick={close}>Cancel</Button></div>
 </>:<>
 <p role="status">Proposal rejected in this preview. The original scope still applies.</p>
 <div><Button onClick={close}>Return to requirements</Button></div>
 </>}
 </div>
}
