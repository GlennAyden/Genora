import React from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {titles,intentURL} from './development-route.mjs'
import {openHistory} from './development-change-history-panels.jsx'
import courseIcons from './development-history-course.json'
import statusIcons from './development-stage-status.json'
import './development-stage.css'

export const stagePages=new Set(['impact-analysis','design','planning','implementation','final-validation','completion-handoff','change-history'])
const mainPages=['overview','all-developments','roadmap']
function useStage(){
 const {route,data,url,demo}=useDevelopment()
 const path=data.developmentPath
 const active=path.stages.find(s=>s.key===path.currentStage)
 const viewed=path.stages.find(s=>s.page===route.page&&s.key===route.stage)||path.stages.find(s=>s.page===route.page)
 const href=s=>s&&path.work&&(intentURL(s.action,demo)||url('development-path',{change:path.work.id,stage:s.key}))
 return {path,active,viewed,href}
}
export function StageContext(){
 const {url}=useDevelopment()
 const {path,active,viewed,href}=useStage()
 return <div className="gw-stack">
 <h3>{path.title||'Development path'}</h3>
 {path.reason&&<p>{path.reason}</p>}
 {active&&<p>Current work · {active.label}{path.review?.taskId&&' / '+path.review.taskId}</p>}
 {path.stages.map(s=><Row key={s.key} title={s.label} detail={s.reason} note={s.state} current={s===viewed} href={href(s)||undefined}/>)}
 <div className="gw-bar">
 {path.work&&<Button href={url('development-path',{change:path.work.id,stage:viewed?.key})}>Development path</Button>}
 <Button href={url('all-developments')}>All Developments</Button>
 </div></div>
}
export function StageViews(){
 const {openSettings,light,toggleTheme,openStageContext,preview,url}=useDevelopment()
 return <div className="gw-stack"><Row title="Stage context" onClick={openStageContext}/>
 <Row title={light?'Dark':'Light'} detail="Studio theme" onClick={toggleTheme}/>
 <Row title="Developer Tools" detail="Preview size, sample project and access" onClick={()=>openSettings('Developer Tools')}/>
 <Row title="Simulation" onClick={preview}/>
 {mainPages.map(p=><Row key={p} title={titles[p]} href={url(p)}/>)}</div>
}
export function StageProgress({modern=false}){
 const {path,active,href}=useStage()
 const progress=path.work?.progress
 const known=progress&&progress.total>0&&progress.done!=null&&!progress.unknown
 const count=known?Math.min(10,progress.total):0
 const target=href(active)
 const Element=target?'a':'div'
 return <Element className="gds-progress" href={target||undefined} data-return="active-progress">
 <span>{active?.label||'Progress unavailable'}{known&&<b>{progress.done}{path.currentStage&&modern?' / ':'/'}{progress.total}</b>}</span>
 {known&&<span className="gds-ticks" aria-hidden="true">{Array.from({length:count},(_,i)=>
 <i key={i} data-done={(i+1)*progress.total<=progress.done*count}/>)}</span>}
 <span>{path.review?.taskTitle||path.work?.status}</span></Element>
}
function PathSide(){
 const {url,openStageContext,demo,route,data}=useDevelopment()
 const design=route.page==='design'
 const running=route.page==='implementation'
 const {path,active,viewed,href}=useStage()
 const progress=running?data.implementation.scope?.progress??path.work?.progress:path.work?.progress
 const known=progress?.total>0&&progress.done!=null&&!progress.unknown
 const history=path.related.history
 function flow(){
  const button=document.querySelector('.gd-body [data-return="'+route.page+'-flow"]')
  if(button)button.click()
  else openStageContext()
 }
 return <div className="gds-design" data-area={route.page} role="navigation" aria-label="Development">
 <div className="gds-wordmark">Genora Studio</div>
 <a className="gds-jump" href={url('all-developments')}>‹  All Developments</a>
 <strong>Development path</strong>
 <div className="gds-order">
 {path.stages.map((step,i)=>{
  const selected=viewed===step
  const link=href(step)
  const Tag=selected||!link?'button':'a'
  return <Tag key={step.key} data-return={'rail-'+step.key} data-destination={step.page}
   title={step.label+' · '+step.state} aria-current={selected?'page':undefined}
   {...(Tag==='button'?{onClick:selected?flow:openStageContext}:{href:link})}>
   <span>{String(i+1).padStart(2,'0')}</span>{!design&&step.page==='completion-handoff'&&step.label==='Completion & handoff'?'Completion':step.label}
   {selected?<span>·  Flow</span>:<span aria-hidden="true">›</span>}
  </Tag>
 })}
 {!path.stages.length&&<a href={url('all-developments')}>Select a development</a>}
 </div>
 {active&&<div className="gds-mini-progress">
 <b>{design?path.review?.taskTitle||path.title:running?'Change progress':'Recorded progress'}</b>
 <span>{running&&known?<>{progress.done}/{progress.total} tasks{data.implementation.scope?.remaining!=null&&<>  ·  {data.implementation.scope.remaining} remain</>}</>:<>{active.label}{known&&<>  ·  {progress.done}/{progress.total} tasks</>}</>}</span>
 {known&&<div className="gds-ticks" aria-hidden="true">{Array.from({length:Math.min(10,progress.total)},(_,i)=>
 <i key={i} data-done={(i+1)*progress.total<=progress.done*Math.min(10,progress.total)}/>)}</div>}
 </div>}
 <button className="gds-jump" onClick={openStageContext} aria-haspopup="dialog" data-return="stage-context">Stage context</button>
 {intentURL(history,demo)&&<a className="gds-jump" href={intentURL(history,demo)}>Change history</a>}
 </div>
}
function ClosedSide({page}){
 const {url}=useDevelopment()
 const trigger=id=>document.querySelector('.gd-body [data-return="handoff-'+id+'"]')?.click()
 return <nav className="gds-rail gds-closed" data-area="completion-handoff" aria-label="Development">
 <div className="gds-logo"><span>G</span>Genora Studio</div>
 <div className="gds-pages"><strong>Development</strong>
 <a href={url('all-developments')}>All developments</a>
 <a href={url('all-developments',{status:'completed'})}>Completed filter</a></div>
 <strong>{page.title}</strong>
 {['Outcome','Web evidence','Documents','Follow-up','Releases'].map((label,i)=>
 <button key={label} className="gds-example-link" onClick={()=>trigger(['goal','web','documents','follow','release'][i])}>{label}</button>)}
 <button className="gds-context" onClick={()=>trigger('exit')}>Exit example</button></nav>
}
function CourseHistory(){
 const api=useDevelopment()
 const {pageData:page,url}=api
 const {work}=page
 const task=api.data.roadmap.tasks.find(t=>t.id===page.actions.task?.params?.task)
 const road=url('roadmap',{change:work.id})
 const progress=work.progress
 return <nav className="gds-rail gds-course" data-area="change-history" aria-label="Development">
 <div className="gds-logo"><span>G</span>Genora Studio</div>
 <div className="gds-pages"><strong>Development</strong>
 <a href={url('overview')}>Overview</a><a href={url('all-developments')}>All developments</a><a href={road}>Course roadmap</a></div>
 <strong>{work.title}</strong>
 <div className="gds-course-list">
 {['Request','Catalog','Design decision','Change history'].map((name,i)=>{
   const item=page.items.find(r=>r.id==='F0'+(i+1))
   return i===3?<div key={name} aria-current="page"><img src={courseIcons.active} alt=""/>{name}</div>:
   <button key={name} onClick={()=>openHistory(api,'event',item)} disabled={!item}>
    <img alt="" src={i===2?courseIcons.pending:courseIcons.idle}/>{name}</button>
 })}</div>
 <a className="gds-progress" href={road}><span>Design decision<b>{progress.done} / {progress.total}</b></span>
 <span className="gds-course-meter"><i style={{width:(progress.percent??0)+'%'}}/></span>
 <span>{task?.title||work.status}</span></a>
 <a className="gds-context" href={url('development-path',{change:work.id})}>Open course path</a>
 </nav>
}
export default function StageSide(){
 const {route,pageData}=useDevelopment()
 if(route.page==='change-history'&&pageData?.example&&pageData.work?.id==='CHG-002'&&pageData.work.progress)return <CourseHistory/>
 if(route.page==='completion-handoff'&&pageData?.completedExample)return <ClosedSide page={pageData}/>
 if(!['impact-analysis','final-validation','completion-handoff','change-history'].includes(route.page))return <PathSide/>
 return <ImpactSide/>
}
function StageMark({step,selected,modern,completion}){
 const state=completion?(selected&&step.state!=='current'?'upcoming':step.state==='current'?'selected':step.state==='upcoming'?'current':step.state):selected?'selected':step.state
 const icon=modern&&Object.hasOwn(statusIcons,state)&&statusIcons[state]
 return <i aria-hidden="true" className={icon?'gds-status':undefined}>
 {icon?<><img src={icon} alt=""/>{step.state==='current'&&<img src={statusIcons.inner} alt=""/>}
 {state==='done'&&<span>✓</span>}</>:state==='done'?'✓':''}</i>
}
function ImpactSide(){
 const {url,openStageContext,route}=useDevelopment()
 const completion=route.page==='completion-handoff'
 const history=route.page==='change-history'
 const modern=route.page==='final-validation'||completion||history
 const {path,active,viewed,href}=useStage()
 function inspect(){
  if(completion||history){
   const source=document.querySelector(history?'.gd-body [data-return="history-source"]':'.gd-body [data-return="handoff-source"]')
   if(source){source.click();return}
  }
  if(modern){openStageContext();return}
  const trigger=document.querySelector('.gd-body [data-return="map-guide"]')
  if(trigger)trigger.click()
  else openStageContext()
 }
 return <nav className="gds-rail" data-area={route.page} aria-label="Development">
 <div className="gds-logo"><span>G</span>Genora Studio</div>
 <div className="gds-pages"><strong>Development</strong>
 {mainPages.map((p,i)=><a href={url(p)} key={p}><span aria-hidden="true">{['⌂','≡','↗'][i]}</span>{modern&&p==='all-developments'?'All developments':titles[p]}</a>)}</div>
 <strong>{path.title||'Development path'}</strong>
 <div className="gds-stages">{path.stages.map(s=>{
  const selected=s===(history?active:viewed),link=href(s)
  const handoff=modern&&!completion&&s.page==='completion-handoff'&&link
  const Tag=selected&&!history||!link||handoff?'button':'a'
  return <Tag key={s.key} data-destination={s.page} data-state={s.state}
   aria-current={selected?'page':undefined} title={s.label+' · '+s.state} data-return={'rail-'+s.key}
   {...(Tag==='button'?{onClick:selected?inspect:handoff?()=>document.querySelector(history?'.gd-body [data-return="history-handoff"]':'.gd-body [data-return="validation-handoff"]')?.click():openStageContext}:{href:link})}>
   <StageMark step={s} selected={selected} modern={modern} completion={completion||history}/>{s.label}</Tag>
 })}</div>
 {active&&<StageProgress modern={modern}/>}
 <button className="gds-context" onClick={completion||history?inspect:openStageContext} aria-haspopup="dialog" data-return="stage-context">{completion||history?'Source stage':'Stage context'}</button>
 </nav>
}
