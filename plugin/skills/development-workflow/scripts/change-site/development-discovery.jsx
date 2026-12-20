import React from 'react'
import {Button} from './workspace-ui.jsx'
import {intentURL} from './development-route.mjs'
import {useDevelopment} from './development-ui.jsx'
import {WorkHeader,SwitchWork,PathStages,StageToolbar} from './development-discovery-header.jsx'
import {Cases,QuestionReview,Reproduction,Evidence,Decisions,Sources,Related,Note,DraftHistory} from './development-discovery-panels.jsx'
import './development-discovery.css'

const join=list=>list.filter(Boolean).join(' · ')
const progress=p=>p?.total!=null&&p.done!=null?p.done+' of '+p.total:null
function Inspect({title,children,body,kind='',id}){
 const {open}=useDevelopment()
 return <Button kind={kind} data-return={id||'discovery-'+title} aria-haspopup="dialog"
  onClick={()=>open(title,body)}>{children||title}</Button>
}

function OperationsBar(){
 const {url}=useDevelopment()
 return <div className="gdx-bar">
 <strong>Genora Studio</strong><span>Development 　/ 　Discovery 　/ 　Operations</span>
 <Button href={url('all-developments')}>All developments <span aria-hidden="true">→</span></Button>
 </div>
}

function CompactBar(){
 const {url,preview}=useDevelopment()
 return <StageToolbar>
 <Button href={url('all-developments')} data-return="discovery-list"><span aria-hidden="true">←</span> List</Button>
 <Inspect title="Switch case" id="discovery-cases" body={<Cases/>}>Cases</Inspect>
 <Button onClick={preview} aria-haspopup="dialog">View</Button>
 </StageToolbar>
}

function Next({operations}){
 const {returnToOperations,pageData:page,draftContext,follow,demo}=useDevelopment()
 if(operations)return <Button data-return="return-operations" kind="primary gdx-next"
 onClick={()=>returnToOperations()}>Return to Operations <span aria-hidden="true">↗</span></Button>
 const next=page.actions.requirements
 const href=intentURL(next,demo)
 if(!href)return null
 const props=draftContext?{onClick:()=>follow(next,draftContext)}:{href}
 return <Button kind="primary gdx-next" data-return="discovery-requirements" {...props}>Requirements <span aria-hidden="true">→</span></Button>
}

function Heading({operations}){
 const {pageData:page,data,preview,demo,url,follow,draftContext}=useDevelopment()
 const {work,request}=page
 const badge=page.badge||(work?'Recorded work':'Draft')
 const title=page.title||work?.title||request.label||'Discovery'
 const id=work?.id||request.origin?.id||page.draft?.draftId
 return <>
 {work?<WorkHeader work={work}/>:<div className="gdx-draft-head">
 <div><h1>{title}</h1><p>{[id,data.project.title,demo?'Draft simulation':'Read-only draft'].filter(Boolean).join('　/　')}</p></div>
 {draftContext?.requestId?<Button onClick={()=>follow({area:'development',page:'new-development'},draftContext)}>
 <span aria-hidden="true">←</span> Discovery</Button>:
 <Button href={url('all-developments')}>All developments</Button>}</div>}
 <div className="gdx-head">
 <div className="gdx-context">
 <div><h2>Discovery</h2><span className={work?'recorded':''}>{badge}</span></div>
 <p>{page.contextLabel}</p></div>
 <div className="gdx-small-head">
 <div>Discovery　/　{demo?'Simulation':'Read only'}</div>
 <h1>{title}</h1><p>{[id,badge].filter(Boolean).join('  ·  ')}</p>
 </div>
 <div className="gdx-tools">
 <Inspect title="Switch case" body={<Cases/>}/>
 <Button onClick={preview} aria-haspopup="dialog">View states</Button>
 <Next operations={operations}/>
 </div></div>
 </>
}

function Request({operations}){
 const {pageData:page,demo}=useDevelopment()
 const {request,interpretation}=page
 const title=request.original?operations?'Source request':'Original request':operations?'Source summary':'Request summary'
 const body=request.original||request.summary
 return <div className="gdx-box gdx-request">
 <div className="gdx-quote">
 <h3>{title}</h3><p>{request.original?'“'+body+'”':body||'No original request or summary was shared.'}</p>
 {page.contextLabel&&<small>{page.contextLabel}</small>}</div>
 <div className="gdx-interpretation"><h3>AI interpretation<span>  /  {demo?'Simulation':'Read only'}</span></h3>
 <p>{interpretation.summary||'No interpretation is recorded.'}</p></div>
 </div>
}

function ActiveTask({compact=false}){
 const {pageData:page,demo}=useDevelopment()
 const href=intentURL(page.actions.task,demo)
 return href&&page.active?.taskId?<Button data-return={compact?'discovery-small-task':'discovery-task'} href={href}
 kind={compact?'gdx-small-action':'gdx-large-action'}>Open {page.active.taskId}</Button>:null
}

function Active({operations}){
 const {pageData:page}=useDevelopment()
 const {active,work}=page
 const amount=progress(active?.progress)
 const position=join([active?.stage||work?.stage,active?.taskId])
 const trail=[amount&&amount+' tasks',active?.attemptId&&'Attempt '+active.attemptId.replace(/^0+(?=\d)/,'')].filter(Boolean).join('  /  ')
 const investigation=page.kind==='Investigation'||page.draft?.kind==='Investigation'
 return <div className="gdx-box gdx-active">
 <div className="gdx-position">
 <div>{work?'Active work  /  Reading Discovery':operations?'Operations  /  Draft preview':'Request  /  Draft preview'}</div>
 <h3>{work?position||'Stage unknown':investigation?'Draft only  ·  No execution':'Read-only draft'}</h3>
 <p>{work?trail||'Progress unavailable':operations?'Return to Operations for the source.':'No work has been started.'}</p>
 </div>
 <div className="gdx-links">
 {work?<Inspect title="Sources" id="discovery-small-sources" kind="gdx-small-action" body={<Sources/>}/>:
 <Inspect title="Request context" body={<Sources/>}/>}
 <Inspect title="Development path" body={<PathStages/>}>{work?'Path stages':'Draft flow'}</Inspect>
 <ActiveTask/>
 </div></div>
}

function Info({heading,children,kind}){
 return <div className={'gdx-box gdx-'+kind}><h3>{heading}</h3><p>{children||'Not recorded.'}</p></div>
}

function Context(){
 const {pageData:page}=useDevelopment()
 const {interpretation,scope}=page
 const limits=scope.summary||join([scope.included.length&&'Included · '+scope.included.join(', '),
  scope.excluded.length&&'Excluded · '+scope.excluded.join(', '),scope.deferred.length&&'Deferred · '+scope.deferred.join(', '),scope.permission])
 return <>
 <Info heading="Problem" kind="problem">{interpretation.problem}</Info>
 <Info heading="Current condition" kind="current">{interpretation.current}</Info>
 <div className="gdx-box gdx-outcomes">
 <Info heading="Expected outcome" kind="goal">{interpretation.goal}</Info>
 <Info heading="Scope & limits" kind="limits">{limits}</Info>
 </div>
 </>
}

function Questions(){
 const {pageData:page}=useDevelopment()
 return <div className="gdx-questions">
 {page.questions.map((q,i)=><div key={i} className="gdx-question">
 <div className="gdx-prompt"><h3>{q.state==='open'?'Open question':join(['Question',q.state])}</h3><p>{q.text}</p></div>
 {!page.work&&page.matches.length?<Inspect title="Clarify source" body={<Related/>}/>:
 <Inspect title="Review question" id={'discovery-question-'+i} body={<QuestionReview questionId={q.id} index={i}/>}/>}
 </div>)}
 {!page.questions.length&&<div className="gdx-question">
 <div className="gdx-prompt"><h3>{page.reproduction?'Reproduction':'Clarification'}</h3>
 <p>{page.reproduction?.observed||page.reason||'No question has been recorded.'}</p></div>
 {page.reproduction?<Inspect title="Reproduction steps" body={<Reproduction/>}/>:
 <Inspect title={page.request.origin?'Clarify source':'See missing source'} body={<Sources/>}/>}</div>}
 </div>
}

function Proof({operations}){
 const {pageData:page}=useDevelopment()
 const {evidence}=page
 const mobile=page.request.origin?.kind==='incident'
 const denied=page.availability.evidence==='denied'
 return <div className="gdx-box gdx-proof"><div>
 <h3>Evidence</h3><strong>{denied?'Access restricted':evidence?.title||'No linked evidence'}</strong>
 <p>{denied?'Evidence is not shared with this view.':evidence?.summary||'No evidence is available for this scope.'}</p></div>
 {!denied&&<Inspect title="Evidence by platform" body={<Evidence/>}>{operations?mobile?'Check evidence':'Review proof':'Review evidence'}</Inspect>}
 </div>
}

function Journal({operations}){
 const {pageData:page,demo}=useDevelopment()
 const {work,request,actions}=page
 const history=work&&intentURL(actions.history,demo)
 const amount=progress(page.active?.progress)
 const live=work?.bucket==='active'
 const section=request.returnTo?.params?.section
 const labels=section==='Privacy'?['Export finding','Other reviews']:section==='Access control'?['Role definitions','Account isolation']:
 request.origin?.kind==='incident'?['Verification','Case history']:['Source','Evidence']
 return <div className="gdx-box gdx-journal">
 <h3>{work?'Decisions & sources':'Draft & permissions'}</h3>
 <p>{work?(live?'The record is active. ':'')+(amount?'Reading this stage keeps progress at '+amount+'.':'Reading Discovery keeps the recorded progress unchanged.'):
 'Only inspect this draft. No work was saved, started or approved.'}</p>
 {operations?<><div className="gdx-links">
 <Inspect title={labels[0]} body={<Sources/>}>{labels[0]} <span aria-hidden="true">↗</span></Inspect>
 <Inspect title={labels[1]} body={<Evidence/>}>{labels[1]} <span aria-hidden="true">↗</span></Inspect>
 </div>
 <Inspect title="Development history" kind="gdx-history" body={<DraftHistory/>}>Development history <span aria-hidden="true">→</span></Inspect>
 <small>Review the draft before opening project history.</small></>:
 <div className="gdx-links">
 <Inspect title="Decision log" body={<Decisions/>}/>
 <Inspect title="Note preview" body={<Note/>}/>
 <Inspect title="Sources" kind={work?'gdx-large-action':''} body={<Sources/>}/>
 {work&&<ActiveTask compact/>}
 <Inspect title="Related work" body={<Related/>}/>
 <Inspect title="Existing project" body={<Sources existing/>}/>
 {history?<Button href={history} data-return="discovery-history">History</Button>:!work&&<Inspect title="Draft history" body={<DraftHistory/>}/>}
 </div>}
 </div>
}

export default function Discovery(){
 const {pageData:page,url,demo,returnToOperations}=useDevelopment()
 const operations=page.request?.area==='Operations'
 if(!page.request&&!page.work)return <><CompactBar/><div className="gw-panel gw-stack gdx-empty" aria-busy={page.state==='pending'}>
 <h1>Discovery</h1>
 <p role="status">{page.reason||'Select a work item or a request to view its discovery record.'}</p>
 <div className="gw-bar">
 {page.actions.back?.page==='Operations'&&<Button data-return="return-operations" onClick={()=>returnToOperations()}>Return to Operations</Button>}
 <Inspect title="Switch case" kind="gdx-full-only" body={<Cases/>}/><Button href={url('all-developments')}>All developments</Button>
 </div>
 </div></>
 return <>
 <CompactBar/>
 {operations&&<OperationsBar/>}
 <div className={'gdx'+(operations?' gdx-operations':'')}>
 <div className="gdx-layout">
 <Heading operations={operations}/>
 {!!page.issues.length&&<div className="gdx-issues">{page.issues.map((issue,i)=><p key={i} role="status">{issue.reason}</p>)}</div>}
 <div className="gdx-grid">
 <Request operations={operations}/>
 <Active operations={operations}/>
 <div className="gdx-main"><Context/><Questions/></div>
 <div className="gdx-side"><Proof operations={operations}/><Journal operations={operations}/></div>
 <div className="gdx-compact-nav">
 <Button kind="gdx-full-only" href={url('all-developments')}>All developments</Button>
 {page.work&&<SwitchWork/>}
 {['handoff','roadmap'].map(key=>intentURL(page.actions[key],demo)&&<Button key={key} href={intentURL(page.actions[key],demo)}>
 {key==='handoff'?'Handoff':'Roadmap'}</Button>)}
 </div>
 </div></div>
 {page.reproduction&&!!page.questions.length&&<Inspect title="Reproduction steps" body={<Reproduction/>}/>}
 </div></>
}
