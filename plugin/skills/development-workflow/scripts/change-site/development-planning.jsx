import React,{useEffect,useMemo,useSyncExternalStore} from 'react'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {Button} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {selectPlanning} from './development-data.mjs'
import arrows from './development-planning-arrows.json'
import {PlanPanel,planGroups,progressText,checkTitle,refText} from './development-planning-panels.jsx'
import './development-planning.css'

const mobile=matchMedia('(max-width:729px)'),desktop=matchMedia('(min-width:1100px)')
function subscribe(fn){
 for(const m of [mobile,desktop])m.addEventListener('change',fn)
 return ()=>{for(const m of [mobile,desktop])m.removeEventListener('change',fn)}
}
const sizeOf=()=>mobile.matches?'phone':desktop.matches?'desktop':'tablet'
const join=parts=>parts.filter(Boolean).join('  ·  ')

function Header({page,size,show,roadmap}){
 const {demo,toggleTheme,light,openStageViews,openStageWorkspace,openSettings}=useDevelopment()
 const {change}=useSimulation()
 const {work,plan,preview}=page
 const wide=size==='desktop',small=size==='phone'
 const mode=demo?'Simulation':'Read only'
 const title=work?.title||page.title||'Development'
 const crumb=wide?['Development',title,work?.id]:[work?.id,small?mode:title]
 const next=wide?'Tablet':small?'Desktop':'Mobile'
 function views(){
  if(!demo)return openStageViews()
  change({viewport:next})
  openSettings('Developer Tools')
 }
 const state=preview?'Preview':small&&plan?.state==='AI proposal'?'AI':plan?.state
 const progress=progressText(work?.progress)
 return <>
 <div className="gdp8-top">
 <button data-return="planning-flow" aria-haspopup="dialog" onClick={()=>show('flow')}>{crumb.filter(Boolean).join(wide?'　 /　 ':small?' / ':'　/　')}</button>
 {wide&&<Button kind="gdp8-workspace" data-return="planning-workspace" onClick={()=>openStageWorkspace(page.actions.workspace)}
  aria-label={demo?'Workspace preview':'Open Workspace in a new tab'}>Workspace ↗</Button>}
 {!small&&<Button kind="gdp8-handoff" data-return="planning-handoff" aria-haspopup="dialog" onClick={()=>show('handoff')}>Handoff</Button>}
 <Button kind="gdp8-theme" data-return="planning-theme" aria-keyshortcuts="L" onClick={toggleTheme}>{light?'Dark':'Light'}</Button>
 <Button kind="gdp8-views" data-return="planning-views" aria-keyshortcuts="V" onClick={views} aria-haspopup="dialog"
  title={demo?'Preview '+next+' in Developer Tools':'Stage views'}>{demo?(next==='Mobile'?'Phone':next)+' ›':'Views'}</Button>
 {!small&&<Guide show={show}/>}
 </div>
 <div className="gdp8-title"><h1>Planning</h1>
 {plan&&<span className="gdp8-tag" role="status">{[state,plan.revision].filter(Boolean).join(small&&preview?' · ':' ·  ')||'Unversioned'}</span>}
 {(plan||page.diff)&&<Button kind="gdp8-revise" data-return="planning-revise" aria-keyshortcuts="R" aria-haspopup="dialog"
  onClick={()=>show('revise')}>{preview?'Review preview':page.canRevise?'Revise plan':'Compare revisions'}</Button>}
 {!small&&roadmap}</div>
 <p className="gdp8-summary">{small?join([title,[work?.stage,progress].filter(Boolean).join(' ')]):page.summary||title}</p>
 </>
}
function Guide({show}){
 return <Button kind="gdp8-guide" aria-keyshortcuts="G" data-return="planning-guide" aria-haspopup="dialog" onClick={()=>show('guide')}>Guide</Button>
}

function Order({page,groups,small,show,roadmap}){
 const {assignments,phases,plan}=page
 const {demo}=useDevelopment()
 const count=(n,name)=>n+' '+name+(n===1?'':'s')
 return <div className="gdp8-order">
 <div className="gdp8-pair"><h2>Execution order</h2>{small?roadmap:demo&&<span className="gdp8-tag">Simulation</span>}</div>
 {!small&&<p>{join([phases.length&&count(phases.length,'phase'),assignments.length&&count(assignments.length,'task'),
  plan?.targets?.map(refText).filter(Boolean).join(' + ')])}</p>}
 <div className="gdp8-steps">
 {groups.map((g,i)=><div key={g.key} className="gdp8-step">
  {!small&&<span className={'gdp8-dot '+g.tone} aria-hidden="true">
  {g.phase&&groups[i+1]?.phase&&!page.orderConflict&&<img alt="" src={g.tone==='done'?arrows.down:arrows.downPending}/>}
  </span>}
  <button data-return={'planning-group-'+i} data-phase={g.phase?.id} data-tasks={g.ids.join(' ')}
  data-milestones={g.milestones.join(' ')} className={'gdp8-row '+g.tone} aria-haspopup="dialog"
  aria-keyshortcuts={i<4?String(i+1):undefined} onClick={()=>show('phase',g)}>
  <span>{g.code}</span><span>{small&&page.example&&g.task?.taskId==='T10'?'Account isolation':g.name}<small>{g.caption}</small></span>
  <span aria-hidden="true">›</span></button></div>)}
 </div>
 </div>
}

function Checks({page,show}){
 const held=page.blocker
 return <div className="gdp8-checks">
 <div className="gdp8-pair"><Button aria-keyshortcuts="C" data-return="planning-checks" aria-haspopup="dialog" onClick={()=>show('checks')}>Plan checks  ›</Button>
 {held&&<span className="gdp8-tag">{held.label}</span>}</div>
 {page.workstreams.map((s,i)=>
 <button key={i} className="gdp8-row" data-return={'planning-check-'+s.kind} aria-haspopup="dialog" onClick={()=>show('check',s)}>
 <span>{String(i+1).padStart(2,'0')}</span><span>{checkTitle(s)}<small>{s.summary||s.reason||'Not reported'}</small></span>
 <span aria-hidden="true">›</span></button>)}
 {!page.workstreams.length&&<p>{page.readiness?.status||'No checks reported for this plan.'}</p>}
 </div>
}

function Task({row,compact=false,alert=false,page,connect}){
 const {follow}=useDevelopment()
 const {taskId,title,label,status,destination}=row
 const tone=label==='Blocked'?'hold':label==='Reopened'?'current':status==='Done'?'done':''
 const key='planning-'+(alert?'alert-':'')+taskId
 const props={'data-return':key,disabled:!destination,onClick:()=>follow(destination),'aria-haspopup':'dialog',
  'aria-keyshortcuts':page.example&&!alert?taskId.slice(-1):undefined}
 if(alert)return <button {...props} className="gdp8-row hold"><span>{taskId}</span>
 <span>{title} on hold<small>{page.holdShort||row.blockedReason||'Review prerequisites'}</small></span><span aria-hidden="true">›</span></button>
 if(compact)return <Button {...props} kind={tone==='current'?'selected':''} title={title}>
  {taskId} · {page.example?title.split(' ')[0]:title}</Button>
 return <div className="gdp8-node"><button {...props} className={'gdp8-card '+tone} data-label={label}>
 <span><small>{taskId}  /  {label||status||'Unknown'}</small>{title}</span><span aria-hidden="true">›</span>
 </button>{connect&&<img alt="" src={tone==='done'?arrows.right:arrows.rightPending}/>}</div>
}

function Dependencies({page,small,show}){
 const {chain,blocked,active}=page
 const dep=<Button aria-keyshortcuts="D" data-return="planning-dependencies" aria-haspopup="dialog" onClick={()=>show('dependencies')}>Dependencies{!small&&' ›'}</Button>
 if(small){
  const short=chain.filter(t=>t.taskId===active?.taskId||t.taskId===blocked[0]?.taskId)
  return <div className="gdp8-short">
  {short.map(t=><Task key={t.taskId} row={t} page={page} compact/>)}
  {dep}<Button kind="primary" data-return="planning-checks" aria-keyshortcuts="C" aria-haspopup="dialog" onClick={()=>show('checks')}>Plan checks</Button>
  </div>
 }
 return <div className="gdp8-dependencies">
 <div className="gdp8-pair"><div>
 <h2>{page.blocker?.title||'Dependencies'}</h2>
 <p>{page.blocker?.reason||page.reason||'Inspect prerequisites and task ownership.'}</p>
 </div>{dep}</div>
 {chain.length>0&&<div className="gdp8-chain">
 {chain.map((row,i)=><Task key={row.taskId} page={page} row={row}
  connect={!page.orderConflict&&chain[i+1]?.depends.includes(row.taskId)}/>)}</div>}
 </div>
}

function Bottom({page,show,size}){
 const {demo}=useDevelopment()
 const small=size==='phone',tablet=size==='tablet'
 const progress=progressText(page.work?.progress)
 return <div className="gdp8-bottom">
 <Button data-return="planning-links" aria-haspopup="dialog" onClick={()=>show('links')}>{small?'Stages':'Stage links'}</Button>
 {small?<><Button data-return="planning-handoff" aria-haspopup="dialog" onClick={()=>show('handoff')}>Handoff</Button><Guide show={show}/></>:<>
 <Button data-return="planning-notes" aria-haspopup="dialog" onClick={()=>show('notes')}>Notes</Button>
 {!tablet&&<small>Open a task for its steps and evidence.</small>}
 <Button kind="gdp8-results" data-return="planning-results" aria-haspopup="dialog" onClick={()=>show('results')}>
 {tablet&&progress?'Results · '+progress:'Plan vs results'}</Button>
 <Button data-return="planning-examples" aria-haspopup="dialog" onClick={()=>show('examples')}>{demo?'Examples':'Sources'}</Button>
 </>}</div>
}

function useKeys(page,show,small){
 useEffect(()=>{
  function key(e){
   if(e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey||e.isComposing||
    e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('#gw dialog[open]'))return
   const k=e.key.toLowerCase()
   const name=({r:'revise',d:'dependencies',g:'guide',l:'theme',v:'views',c:'checks',s:'check-start'})[k]||
    (/^[1-4]$/.test(k)?'group-'+(Number(k)-1):page.example&&/^[6-8]$/.test(k)?'T0'+k:null)
   if(!name)return
   const trigger=document.querySelector('.gdplanning [data-return="planning-'+name+'"]')
   if(trigger&&!trigger.disabled){e.preventDefault();trigger.focus();trigger.click()}
   else if(small&&k==='s'){
    const check=page.workstreams.find(s=>s.kind==='start')
    if(check){e.preventDefault();show('check',check)}
   }
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[page,show,small])
}

export default function Planning(){
 const {pageData,open,follow,url}=useDevelopment()
 const [options,setOptions]=usePageState('planning',{})
 const page=useMemo(()=>selectPlanning(pageData,options),[pageData,options])
 const groups=useMemo(()=>planGroups(page),[page])
 const size=useSyncExternalStore(subscribe,sizeOf),small=size==='phone'
 const {plan,work,actions,reason,state}=page
 function show(kind,item){
  const target=kind==='phase'?{...options,phaseId:item.phase?.id}:options
  if(kind==='phase')setOptions(target)
  open(PlanPanel.title(kind,item,page),<PlanPanel key={kind} kind={kind} item={item} options={target} change={setOptions}/>)
 }
 useKeys(page,show,small)
 const roadmap=actions.roadmap&&<Button kind="gdp8-roadmap primary" data-return="planning-roadmap" onClick={()=>follow(actions.roadmap)}>
 Roadmap {size==='desktop'?' ›':'↗'}</Button>
 return <div className="gdplanning" data-revision={plan?.revision} data-active-revision={plan?.activeRevision}
  data-state={state} data-progress={progressText(work?.progress)} data-preview={page.preview}>
 <Header page={page} show={show} size={size} roadmap={roadmap}/>
 {!work||(!plan&&!groups.length)?<div className="gdp8-empty" aria-busy={state==='pending'}>
 <h2>{state==='pending'?'Loading plan':'No plan available'}</h2>
 <p>{reason||'Select a development to review its plan and assignments.'}</p>
 <div className="gw-bar"><Button href={url('all-developments')}>All Developments</Button>
 {actions.requirements&&<Button onClick={()=>follow(actions.requirements)}>Requirements</Button>}{small&&roadmap}</div></div>:<>
 {(page.previewReason||reason)&&<p role="status">{page.previewReason||reason}</p>}
 {page.orderConflict&&<p role="status">A dependency cycle prevents confirmation of the execution order.</p>}
 {small&&page.blocked[0]&&<Task row={page.blocked[0]} page={page} alert/>}
 <div className="gdp8-grid"><Order groups={groups} page={page} show={show} small={small} roadmap={roadmap}/>
 {!small&&<Checks page={page} show={show}/>}</div>
 <Dependencies page={page} small={small} show={show}/>
 </>}
 <Bottom page={page} show={show} size={size}/>
 </div>
}
