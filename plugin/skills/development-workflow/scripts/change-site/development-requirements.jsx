import React from 'react'
import {Button,Empty} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {WorkHeader,SwitchWork,PathStages,StageToolbar} from './development-discovery-header.jsx'
import {Inspect,Route,Origin,Coverage,Traceability,Criterion,Status,targetName,passed,summary} from './development-requirements-evidence.jsx'
import {Related,Rules,Scope,Decisions,ChangePreview} from './development-requirements-panels.jsx'
import './development-requirements.css'

const trail=items=>items.filter(Boolean).join('　/　')
const detail=items=>items.filter(Boolean).join('  ·  ')
const groups=[
 ['functional','Functional requirements'],['quality','Quality constraints'],
 ['access','Roles & permissions'],['recovery','Exceptions & recovery'],['priority','Priority & deferral']
]

function CompactBar(){
 const {pageData:page,preview,url}=useDevelopment()
 return <StageToolbar requirements>
 {page.actions.discovery?<Route intent={page.actions.discovery} focus={page.selection} id="requirements-back"><span aria-hidden="true">←</span> Discovery</Route>:
 <Button href={url('all-developments')}>← List</Button>}
 <Inspect title="Path stages" body={<PathStages/>} id="requirements-stages">Stages</Inspect>
 <Button onClick={preview} aria-haspopup="dialog">Views</Button>
 </StageToolbar>
}

function Header(){
 const {pageData:page,demo,preview}=useDevelopment()
 const {work,draft,request,requirements,roles,active,actions}=page
 const primary=requirements.length===1?requirements[0]:null
 const role=roles.map(r=>r.name||r.id).join(', ')
 const platforms=(page.scope.targets||work?.targets||draft?.targets||[]).map(targetName).join(' + ')
 const source=work?.id||draft?.draftId
 const title=page.title||work?.title||draft?.title||primary?.title||'Requirements'
 const mode=demo?'Simulation':'Read only'
 const p=active?.progress||work?.progress
 const progress=p?.total!=null&&p.done!=null&&!p.unknown?p.done+' of '+p.total+' tasks':null
 const req=primary?.id||(requirements.length?requirements.length+' requirements':null)
 const linked=detail([primary?.featureId,primary?.featureName])
 const context=trail([linked,active?.stage||work?.stage,progress,active?.taskId])
 return <>
 {work&&<WorkHeader work={work}/>}
 <div className="gdq-head">
 <div><h2>Requirements</h2>
 <p className="gdq-wide">{trail([source,role,platforms,mode])}</p>
 <p className="gdq-compact">{trail([source,req,mode])}</p></div>
 <div className="gdq-tools gdq-wide">
 <Button onClick={preview} aria-haspopup="dialog">View states</Button>
 <Inspect title="Path stages" body={<PathStages/>}/>
 <Route intent={actions.validation} kind="primary" focus={page.selection} id="requirements-validation">Final validation <span aria-hidden="true">→</span></Route>
 </div></div>
 <div className="gdq-intro gdq-box">
 <div className="gdq-lead">
 <h3 className="gdq-wide">{trail([req,title])}</h3>
 <h3 className="gdq-compact">{title}</h3>
 <p className="gdq-compact">{[detail([role,platforms]),progress].filter(Boolean).join('  /  ')}</p>
 <p className="gdq-quote">{request?.original?'“'+request.original+'”':request?.summary||page.reason||'No request is linked to this work.'}</p>
 {context&&<p className="gdq-wide">{context}</p>}</div>
 <div className="gdq-intro-actions">
 <Inspect title={request?.original?'Original request':'Request source'} body={<Origin/>} id="requirements-source">
 {request?.original?'Original request':'Request source'} <span className="gdq-wide" aria-hidden="true">→</span></Inspect>
 <Inspect title="Related work" body={<Related/>} id="requirements-related"/>
 </div></div>
 </>
}

function Acceptance(){
 const {pageData:page,open}=useDevelopment()
 const {criteria,coverage,selection,actions}=page
 return <div className="gdq-accept gdq-box">
 <div className="gdq-heading"><h3>Acceptance criteria</h3>
 <Status label={passed(coverage)} state={coverage.passed==null?'Unknown':'Passed'}/></div>
 <div className="gdq-rows">
 {criteria.map(c=>{
  const current=c.id===selection?.criterion
  const targets=c.targets.map(targetName).join(' + ')
  const cases=c.caseIds.join(', ')||(c.status==='Test needed'?'No case':'Case unknown')
  return <button key={c.id} className="gdq-row" data-criterion={c.id} data-return={'criterion-'+c.id}
   aria-haspopup="dialog" aria-current={current?'true':undefined}
   onClick={()=>open(c.id,<Criterion id={c.id} target={current?selection.target:null}/>)}>
   <span className="gdq-id">{c.id}</span><span className="gdq-target">{targets||'Target unknown'}</span>
   <span className="gdq-text">{c.text||'Description unavailable'}</span>
   <span className="gdq-meta">{[detail([cases,c.kind]),c.taskIds.join(', ')].filter(Boolean).join('  /  ')}</span>
   <Status label={c.status}/><span className="gdq-arrow" aria-hidden="true">›</span>
  </button>
 })}
 {!criteria.length&&<Empty state={page.availability?.criteria}>{page.reason||'No criteria have been shared for this scope.'}</Empty>}
 </div>
 <div className="gdq-coverage gdq-wide">
 <Inspect title="Evidence & coverage" body={<Coverage/>} id="requirements-coverage">Evidence &amp; coverage <span aria-hidden="true">→</span></Inspect>
 <p>{summary(coverage)}</p></div>
 <div className="gdq-compact gdq-check-actions">
 <Inspect title="Evidence & coverage" body={<Coverage/>} id="requirements-evidence">Evidence</Inspect>
 <Route intent={actions.validation} kind="primary" focus={selection} id="requirements-mobile-validation">Final validation <span aria-hidden="true">→</span></Route>
 <Inspect title="Traceability" body={<Traceability/>} id="requirements-mobile-trace"/>
 </div></div>
}

function Boundaries(){
 const {pageData:page,open}=useDevelopment()
 return <div className="gdq-boundaries gdq-box">
 <h3>Rules &amp; boundaries</h3><div className="gdq-rules">
 {groups.map(([key,title])=>{
  const rules=page.rules.filter(r=>r.category===key)
  const description=rules.length>1?rules.length+' recorded rules':rules[0]?.summary
  return <button key={key} data-return={'requirements-'+key} aria-haspopup="dialog"
   onClick={()=>open(title,<Rules category={key}/>)}>
   <span>{title}<small>{description||'Review available sources'}</small></span><span className="gdq-arrow" aria-hidden="true">›</span>
  </button>
 })}</div></div>
}

function CurrentScope(){
 const {pageData:page,url}=useDevelopment()
 return <>
 <div className="gdq-scope">
 <div><h3>Current scope</h3><p>{page.scope.summary||'No scope summary recorded.'}</p></div>
 <Inspect title="Scope" body={<Scope/>}/>
 <Inspect title="Decisions" body={<Decisions/>}/>
 <Inspect title="Traceability" kind="gdq-wide" body={<Traceability/>}/>
 {page.canPreview?<Inspect title="Review a scope change" kind="primary" id="requirements-preview" body={<ChangePreview revision={page.revision}/>}>
 Preview change <span aria-hidden="true">→</span></Inspect>:<p>{page.previewReason||'Preview is available in an online simulation only.'}</p>}
 </div>
 <div className="gdq-compact gw-bar"><Button href={url('all-developments')}>All developments</Button>
 {page.work&&<SwitchWork/>}<Route intent={page.actions.handoff}>Handoff</Route><Route intent={page.actions.roadmap}>Roadmap</Route></div>
 </>
}

export default function Requirements(){
 const {pageData:page,url}=useDevelopment()
 if(!page.work&&!page.draft)return <><CompactBar/><div className="gw-panel gw-stack gdq-empty" aria-busy={page.state==='pending'}>
 <h1>Requirements</h1><p role="status">{page.reason||'Select a development to inspect its requirements.'}</p>
 <div className="gw-bar"><SwitchWork/><Button href={url('all-developments')}>All developments</Button></div>
 </div></>
 return <>
 <CompactBar/>
 <div className="gdq" data-state={page.state} aria-busy={page.state==='pending'}>
 <Header/>
 {page.state==='pending'&&<p className="gdq-issue" role="status">Some records are still loading. Coverage is incomplete.</p>}
 {page.issues.map((issue,i)=><p key={i} className="gdq-issue" role="status">{issue.reason}</p>)}
 <div className="gdq-grid"><Acceptance/><Boundaries/></div>
 <CurrentScope/>
 </div></>
}
