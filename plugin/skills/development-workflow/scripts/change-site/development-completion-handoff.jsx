import React,{useEffect,useSyncExternalStore} from 'react'
import {Button,Empty} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {Route,targetName} from './development-requirements-evidence.jsx'
import {openHandoff,reviewItems,criterionLabel} from './development-completion-handoff-panels.jsx'
import ClosureExample from './development-completion-handoff-example.jsx'
import './development-completion-handoff.css'

const phone=matchMedia('(max-width:600px)'),compact=matchMedia('(max-width:1099px)')
function subscribe(update){
 for(const q of [phone,compact])q.addEventListener('change',update)
 return ()=>{for(const q of [phone,compact])q.removeEventListener('change',update)}
}
const layout=()=>phone.matches?'phone':compact.matches?'tablet':'desktop'

function Toolbar({screen,control,show}){
 const {url,demo,pageData:page,follow,openStageViews,openStageWorkspace,light,toggleTheme,focusContext}=useDevelopment()
 const desktop=screen==='desktop',mobile=screen==='phone'
 const history=page.actions.history
 return <div className="gdh11-top">
 {desktop?<><a href={url('overview')}>Development</a><span>/</span></>:control('source','Development')}
 {!mobile&&<button className="gdh11-name" data-return={desktop?'handoff-source':'handoff-work'}
 aria-haspopup="dialog" onClick={()=>show('source')}>
 {page.work?.title||page.title||'Development'}
 {desktop&&page.work&&<span className="gdh11-chip">{page.work.id}</span>}</button>}
 {desktop?<><Button data-return="handoff-history" disabled={!history} onClick={()=>follow(history,null,focusContext)}>History</Button>
 <Button data-return="handoff-workspace" aria-label={demo?'Workspace · simulation':'Open Workspace in a new tab'}
 onClick={()=>openStageWorkspace({area:'workspace',page:'Overview'})}>Workspace ↗</Button>
 <Button data-return="handoff-theme" onClick={toggleTheme}>{light?'Dark':'Light'}</Button></>:control('map','Map')}
 <Button data-return="handoff-views" aria-haspopup="dialog" onClick={openStageViews}>Views</Button>
 </div>
}

function Outcome({mobile,show,count}){
 const {pageData:page,demo}=useDevelopment()
 const {work,summary,result,criteria}=page
 const sample=demo&&page.example&&work.id==='CHG-001'
 const status=sample&&work.bucket==='active'?'Active':work.status||'Status unknown'
 const open=criteria.filter(c=>summary.openIds.includes(c.id))
 const goal=sample?(mobile?'Resume at the same second on any device':'Resume the same lesson across devices'):
  result?.goal||work.goal||work.title
 return <div className="gdh11-box gdh11-outcome">
 <div>
 <div className="gdh11-state"><span className="gdh11-chip">{status} · {count?count+' tasks':'Progress unknown'}</span>
 <span>{work.id}{mobile?' · ':' / '}{summary.open==null?'Open checks unknown':summary.open+' open'+(mobile?'':summary.open===1?' check':' checks')}</span></div>
 <button className="gdh11-goal" data-return="handoff-goal" onClick={()=>show('goal')} aria-haspopup="dialog">{goal}</button>
 {sample?<p>Same account and saved position on a laptop and phone.</p>:<p>{result?.outcome||page.reason}</p>}
 </div>
 <div className="gdh11-open">
 {open.slice(0,2).map(c=>{
  const hint=c.state==='Test needed'?'No test mapped':sample&&c.id==='AC-2'&&c.state==='Needs review'?
   (mobile?'Capture needed':'Fresh capture needed'):c.state
  return <button key={c.id} data-open-id={c.id} data-return={'handoff-open-'+c.id} onClick={()=>show('criterion',c.id)} aria-haspopup="dialog">
   {[c.id,c.targets.map(targetName).join(' + ')].filter(Boolean).join(' · ')}<small>{hint}</small></button>
 })}
 {open.length>2&&<Button onClick={()=>show('limits')}>View all {open.length} open checks</Button>}
 {!open.length&&<Button onClick={()=>show('limits')}>{summary.open===0?'Review verification limits':'Review coverage'}</Button>}
 </div></div>
}

function Criteria({show,control}){
 const {pageData:page}=useDevelopment()
 return <div className="gdh11-box gdh11-list">
 <div className="gdh11-caption"><h2>Acceptance criteria</h2>{control('limits','Limits ›','gdh11-link')}</div>
 <div className="gdh11-rows">
 {page.criteria.map(c=>{
  const cases=c.caseIds.join(', ')||(c.state==='Test needed'?'No test mapped':'No confirmed case')
  return <button key={c.id} data-return={'handoff-'+c.id} data-criterion={c.id} data-status={c.state}
   aria-haspopup="dialog" onClick={()=>show('criterion',c.id)}>
   <b>{c.id}</b><span>{criterionLabel(page,c)}<small>{[c.targets.map(targetName).join(' + '),cases].filter(Boolean).join('  ·  ')}</small></span>
   <span className="gdh11-status">{c.state==='Test needed'?'Missing test':c.state}</span>
   <span className="gdh11-arrow" aria-hidden="true">›</span></button>
 })}
 {!page.criteria.length&&<Empty>{page.reason||'No acceptance criteria are available for this development.'}</Empty>}
 </div></div>
}

function References({show,screen}){
 const api=useDevelopment()
 return <div className="gdh11-box gdh11-references">
 <div className="gdh11-caption"><h2>Decision &amp; references</h2></div>
 {reviewItems(api).map(([key,title,detail])=><button key={key} aria-haspopup="dialog"
  data-return={'handoff-'+key} onClick={()=>show(key)}>
  <span>{title}{screen==='desktop'&&<small>{detail}</small>}</span><span className="gdh11-arrow" aria-hidden="true">›</span>
 </button>)}
 </div>
}

function More({screen,control}){
 const {demo,pageData:page,follow,focusContext}=useDevelopment()
 const mobile=screen==='phone',history=page.actions.history
 const example=demo&&page.canSimulate
 return <>
 <div className="gdh11-more">
 {mobile?<>{control('review','Review')}{control('related','Related')}</>:<><b>More options</b>{control('plan','Plan vs actual')}</>}
 {control('follow','Follow-up')}
 {!mobile&&control('find','Find record')}
 {example?control('example','Closure demo'):control('source','Current stage','', 'current')}
 </div>
 <div className="gdh11-footer">
 <span>{demo?'SIMULATION':'READ ONLY'} / {page.work.id}{!mobile&&' · No external actions'}</span>
 {mobile?control('find','Find record ›','gdh11-link'):control('states',demo?'Other states':'Source status')}
 {screen==='desktop'&&control('map','Map  M')}
 </div>
 {screen==='tablet'&&<div className="gdh11-links">
 <Button data-return="handoff-history" disabled={!history} onClick={()=>follow(history,null,focusContext)}>History</Button>
 <Route intent={page.actions.validation} id="handoff-validation">Final validation</Route>
 {control('source','Source stage','','stage')}
 </div>}
 </>
}

export default function CompletionHandoff(){
 const api=useDevelopment()
 const {pageData:page,url}=api
 const screen=useSyncExternalStore(subscribe,layout)
 const show=(kind,id)=>openHandoff(kind,api,id)
 const control=(name,label,kind='',key=name)=><Button kind={kind} aria-haspopup="dialog" data-return={'handoff-'+key}
  onClick={()=>show(name)}>{label}</Button>
 const progress=page.work?.progress
 const known=progress&&progress.done!=null&&progress.total!=null&&!progress.unknown
 const count=known?progress.done+' / '+progress.total:null
 useEffect(()=>{
  function shortcut(event){
   if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.altKey||event.metaKey||
    event.target.closest('input,select,textarea,[contenteditable=true]')||document.querySelector('#gw dialog[open]'))return
   const name={m:'map',v:'views'}[event.key.toLowerCase()]
   const trigger=name&&document.querySelector('.gdh11 [data-return="handoff-'+name+'"]')
   if(trigger&&!trigger.disabled){
    event.preventDefault()
    trigger.focus({preventScroll:true})
    trigger.click()
   }
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[])
 return <div className="gdh11" data-stage={page.stage} data-state={page.state} data-progress={count?.replaceAll(' ','')}
  data-open={page.summary?.open} data-revision={page.revision} data-work-id={page.work?.id}>
 {page.completedExample?<ClosureExample screen={screen} control={control} show={show}/>:<>
 <Toolbar screen={screen} control={control} show={show}/>
 <div className="gdh11-content">
 <div className="gdh11-intro">
 <div><h1>Completion &amp; handoff</h1><p>{known?progress.done+' of '+progress.total+' tasks complete':'Task progress unavailable'}
 {page.work&&'  /  Review the evidence or continue in another tool.'}</p></div>
 {page.work&&<div className="gdh11-actions">
 {page.closure.archived?control('review','View archive'):control('prepare','Prepare handoff','primary')}
 {control('closure','Review closure')}</div>}
 </div>
 {!page.work?<div className="gdh11-box gdh11-empty">
 <Empty>{page.state==='pending'?'Loading the development snapshot…':page.reason||'Choose a development to review its handoff.'}</Empty>
 <Button href={url('all-developments')}>All Developments</Button>
 </div>:<>
 {page.issues.map((item,i)=><p role="status" key={i}>{item.reason}</p>)}
 <Outcome mobile={screen==='phone'} show={show} count={count}/>
 <div className="gdh11-columns"><Criteria show={show} control={control}/>
 {screen!=='phone'&&<References screen={screen} show={show}/>}</div>
 <More screen={screen} control={control}/>
 </>}
 </div></>}
 </div>
}
