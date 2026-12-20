import React from 'react'
import {Button} from './workspace-ui.jsx'
import {labels} from './workspace-route.mjs'
import {Picture,pairName,readable} from './development-design-panels.jsx'
import {Comparison,sourceImage} from './development-design-decision-preview.jsx'
import {useDevelopment} from './development-ui.jsx'

function Summary({page,option}){
 const {variant:v,screen,reference,visual}=page
 return <div className="gddc-reference gddc-card" data-source={option?option.sourceId:reference?.sourceId}>
 <Picture src={sourceImage(page,option)} description={labels([screen.name,pairName(v,' '),option?.label||reference?.label])}/>
 <div><h3>{option?'Option '+option.id+'  /  '+option.label:visual.state}</h3>
 <strong>{option?labels([page.example&&option.sourceId?'Archive':null,option.sourceId])||'Source unavailable':
  labels([reference?.label,reference?.sourceId])||'No matching reference'}</strong>
 <p>{option?option.note||'No option notes recorded.':page.example?'No choice saved. Viewing a reference keeps this status.':
  labels([visual.optionId,visual.at,visual.reason])||'Viewing this reference leaves the recorded decision unchanged.'}</p>
 {option&&<span>Preview only · {page.example?'No choice saved':labels([visual.state,visual.optionId])}</span>}
 </div></div>
}

export function Overview({page}){
 const {proposal,evidence,visual,prototype}=page
 return <>
 <Summary page={page}/>
 <div className="gddc-card gddc-intro">
 <h3>{proposal?<>{page.example?'AI proposal':'Proposed edit'}{proposal.id&&'  /  '+proposal.id}</>:'Visual decision'}</h3>
 <p>{proposal?proposal.summary||proposal.title||proposal.reason||'No summary recorded.':
 labels([visual.state,visual.optionId,visual.reason,prototype?.revision&&'Prototype '+prototype.revision])}</p></div>
 <div className="gddc-card gddc-intro"><h3 className="gddc-blue">{evidence.title}</h3><p>{evidence.summary}</p></div>
 <p className="gddc-hint">Close a Workspace tab to return here.</p>
 </>
}

export function Alternatives({page,option,view}){
 return <>
 <div className="gddc-options" role="group" aria-label="Design options">
 {page.options.map(o=><Button key={o.id} data-option={o.id} aria-pressed={o.id===option?.id}
  aria-keyshortcuts={/^[ABC]$/.test(o.id)?o.id:undefined} onClick={()=>view(o.id)}>
 <span className="gddc-thumbnail">{sourceImage(page,o)?<Picture src={sourceImage(page,o)} description=""/>:<small>No image</small>}</span>
 <span className="gddc-option-label">{o.id===option?.id?'Viewing ':'Option '}{o.id}</span>
 </Button>)}
 </div>
 {option&&<Summary page={page} option={option}/>}
 <p className="gddc-hint">{page.canPreview?'Select a thumbnail to inspect it. Only Choose creates a sample draft.':
  page.visual.reason||'Viewing an option leaves the recorded choice unchanged.'}</p>
 {!option?.matches&&<p role="status">No matching image for this view. Only the option details are available.</p>}
 </>
}

export function Compare({page,option}){
 const edit=!option
 return <>
 <Comparison page={page} option={option}/>
 <div className="gddc-card"><h3>{edit?labels(['Small edit',page.proposal.id]):'Preview only'}</h3>
 <p>{edit?page.proposal.reason||page.proposal.summary:option.note}</p>
 {edit&&<p>{page.proposal.flow||labels(page.comparison.differences)}</p>}
 {edit&&page.proposal.caseIds.length>0&&<p>Check again · {labels(page.proposal.caseIds)}</p>}
 {!edit&&page.comparison.reason&&<p>{page.comparison.reason}</p>}</div>
 </>
}

export function Review({page}){
 const {candidate:c,consequences,phase}=page
 const deferred=phase==='deferred',confirmed=phase==='confirmed'
 return <>
 <div className="gddc-card">
 <h3>{labels([c.optionId?'Option '+c.optionId:'Small edit',c.proposedRevision])}</h3>
 <p>{c.reason}</p>
 <p>{deferred?'Revisit this option while the panel is open. All alternatives remain available.':
  confirmed?'This simulation keeps all alternatives and leaves the official decision unchanged.':
  'Confirm a preview for this view only. Project files, approvals and task progress stay unchanged.'}</p>
 </div>
 <div className="gddc-card"><h3>Affected scope</h3>
 <p>{labels(consequences.affected)}</p>
 <p>Official decision · {page.visual.state}</p></div>
 <div className="gddc-card"><h3>Check again</h3>
 {consequences.tasks.map(t=><p key={t.id}>{labels([t.id,t.title,t.status])}</p>)}
 <p>{labels(consequences.recheck)||'No checks linked.'}</p>
 </div>
 </>
}

export function Evidence({page,show}){
 const {visual,prototype,comparison,references,variant,issues,example,actions}=page
 const {follow}=useDevelopment()
 return <>
 <div className="gddc-card"><h3>{visual.state}</h3>
 <p>{labels([page.screen.id,variant.viewId,pairName(variant,' '),variant.theme,variant.orientation,variant.revision])}</p>
 {visual.at&&<p>{labels([visual.optionId,visual.at,visual.reason,...visual.scope])}</p>}
 {references.map((r,i)=><p key={i}>{labels([r.label,r.sourceId,readable(r.validity)])}</p>)}
 {page.reference?.kind==='archive'&&!references.some(r=>r.kind==='capture')&&<p>Reference only · No verified capture</p>}
 <p>{page.evidence.summary}</p></div>
 <div className="gddc-card"><h3>Code prototype</h3>
 {prototype?<><p>{labels([prototype.runtime,prototype.revision,prototype.current?'Current approval':'Approval needs review'])}</p>
 {prototype.approvedRevision&&<p>Recorded approval · {labels([prototype.approvedRevision,prototype.approvedAt])}</p>}
 {prototype.evidence.map((e,i)=><p key={i}>{labels([e.ref,e.at,e.validity])}</p>)}</>:
 <p>No code prototype recorded for this variant.</p>}</div>
 <div className="gddc-card"><h3>{comparison.comparable?'Comparable capture':'Comparison limits'}</h3>
 <p>{comparison.reason||page.evidence.summary}</p>
 {comparison.differences.map((text,i)=><p key={i}>{text}</p>)}
 {issues.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 <div className="gw-bar">
 {example&&<Button onClick={()=>show('states')}>States</Button>}
 {actions.history&&<Button onClick={()=>follow(actions.history)}>Change history</Button>}
 {actions.planning&&<Button onClick={()=>follow(actions.planning)}>Review impact in Planning</Button>}
 </div></div></>
}

export function Help({pane,show}){
 const {light,toggleTheme}=useDevelopment()
 if(pane==='guide')return <>
 <div className="gddc-card"><h3>Review the same view</h3>
 <p>Use R for a small edit to one reference. N opens new design options when available. A, B and C change the preview.</p>
 <p>Use E to check evidence. Escape returns to the previous step. Close the panel to return to Design.</p></div>
 <div className="gddc-card"><h3>Flow</h3>
 <p>Reference → Preview → Review impact → Confirm simulation or defer</p>
 <p>A visual choice, code approval and matching implementation capture are separate records.</p>
 <div className="gw-bar"><Button onClick={toggleTheme}>{light?'Dark':'Light'}</Button></div></div>
 </>
 const states={
  states:['Source states','Preview the available responses without changing any permissions.'],
  empty:['No decision yet','Viewing the reference leaves the official choice open.'],
  restricted:['Restricted source','This simulation hides the source.'],
  summary:['Read-only summary','Only a summary is available. No action can change this decision.'],
  unavailable:['Source unavailable','The source could not be read.'],
  reading:['Reading decisions','Simulating a refresh from the local snapshot.']
 }
 const controls={states:[['No decision yet','empty'],['Restricted source','restricted'],['Source unavailable','unavailable']],
  restricted:[['Read-only summary','summary']],unavailable:[['Retry','reading']],reading:[['Show result','evidence']]}
 const [title,note]=states[pane]
 return <div className="gddc-card"><h3>{title}</h3><p>{note}</p>
 <div className="gw-bar">{controls[pane]?.map(([name,key])=>
 <Button key={key} onClick={()=>show(key)}>{name}</Button>)}</div></div>
}
