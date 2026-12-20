import React,{useState} from 'react'
import {Button,Details,Empty,Row,Pager,Select,useWorkspace} from './workspace-ui.jsx'
import {unavailable,shareOf} from './workspace-settings-consumption.mjs'
import {link} from './workspace-route.mjs'
import {fmt,domainLabel} from './usage-model.mjs'

const reader=row=>row.docId?link('Knowledge','Reader',row.docId):null
function TaskDetails({task:t}){
 return <><Details record={{task:t.task,date:t.date,estimated:t.total,selected:t.selected,
  reduction:t.reduction!=null?t.reduction.toFixed(1)+'%':null,measurement:t.status}}/>
 {t.status==='linked'&&t.actual&&<><h3>Actual usage</h3><Details record={t.actual}/></>}
 {t.files.map((f,i)=><Row key={i} title={f.name} detail={f.stale?'Review required':f.reused?'Reused':null} note={fmt(f.selected)} href={reader(f)}/>)}</>
}
function UsageList({usage,tasks,actual}){
 const [q,search]=useState(''),[domain,filter]=useState(''),[start,move]=useState(0),[item,pick]=useState(null)
 const items=(tasks?usage.tasks:usage.sources).filter(x=>!actual||x.status==='linked'&&x.actual)
 const rows=items.filter(x=>(!domain||domainLabel(x.domain)===domain)&&(x.task||x.name||'').toLowerCase().includes(q.trim().toLowerCase()))
 const domains=Array.from(new Set(usage.domains.map(x=>domainLabel(x.name))))
 function reset(){move(0);pick(null)}
 return <><div className="gw-controls"><input type="search" aria-label={tasks?'Search tasks':'Search sources'} value={q} onChange={e=>{search(e.target.value);reset()}} placeholder={tasks?'Search tasks':'Search sources'}/>
 {!tasks&&<Select label="Source domain" options={[[ '', 'All domains'],...domains]} value={domain} onChange={d=>{filter(d);reset()}}/>}</div>
 {!rows.length&&<Empty>{q||domain?'No matching records':actual?'No matching usage has been imported.':'No records available'}</Empty>}
 {rows.slice(start,start+12).map((r,i)=><React.Fragment key={i}>
 <Row title={r.task||r.name||'Unnamed task'} note={fmt(actual?r.actual.total:tasks?r.selected:r.tokens)}
 detail={tasks?r.status:domainLabel(r.domain)+(usage.total>0&&r.tokens!=null?'　·　'+(100*r.tokens/usage.total).toFixed(1)+'%':'')} onClick={()=>pick(r===item?null:r)}/>
 {item===r&&(tasks?<TaskDetails task={r}/>:<><Details record={r}/>{reader(r)&&<Button href={reader(r)}>Open document　↗</Button>}</>)}
 </React.Fragment>)}
 <Pager start={start} set={n=>{move(n);pick(null)}} size={12} total={rows.length}/></>
}
export function Usage({usage,section,pick}){
 const {data}=useWorkspace()
 const state=data.settings.availability
 const noTasks=unavailable(usage,state,true),noSources=unavailable(usage,state,false)
 const {sources=[],tasks=[],domains=[],total}=usage
 const linked=tasks.filter(x=>x.status==='linked'&&x.actual).length
 if(section==='Usage by domain')return noSources?<Empty>{noSources}</Empty>:<>
 {domains.map(({name,count,total})=><Row key={name} title={domainLabel(name)} detail={count+' sources'} note={fmt(total)}/>)}
 {!domains.length&&<Empty>No indexed sources</Empty>}</>
 if(section==='Source revision')return <Details record={{project:data.project.title,revision:data.project.revision,mode:usage.mode,estimated:total}}/>
 return <>{section==='Utilities'?<>
 <Row title="Token usage　/　Sources" detail={noSources||sources.length+' records'} note={noSources||total==null?'Unavailable':fmt(total)+' estimated'} onClick={()=>pick('Sources')}/>
 <Row title="Token usage　/　Tasks" detail={noTasks||tasks.length+' task records'} onClick={()=>pick('Tasks')}/>
 <Row title="Actual usage" detail={noTasks||(linked?linked+' matched imports':'No matching usage has been imported.')} onClick={()=>pick('Actual usage')}/>
 <Row title="Context Builder" detail="Review selected sources before handoff." onClick={()=>pick('Handoff context')}/>
 <Row title="Function map" detail="Open the relevant Workspace screen." onClick={()=>pick('Function map')}/>
 <Row title="Design system" detail="Components, tokens and assets in Design." href={link('Design','Library')}/>
 </>:section==='Estimation method'?<p>Source totals estimate the indexed text. Task estimates use the selected context. A matching import counts input plus output. Cached input is already included in input. Earlier, invalid and unrelated measurements stay separate.</p>:
 (section==='Sources'?noSources:noTasks)?<Empty>{section==='Sources'?noSources:noTasks}</Empty>:
 <UsageList usage={{sources,tasks,domains,total}} tasks={section!=='Sources'} actual={section==='Actual usage'}/>}
 <div className="gw-bar">{['Sources','Tasks','Actual usage','Estimation method'].filter(k=>k!==section).map(k=><Button key={k} onClick={()=>pick(k)}>{k}</Button>)}
 {section==='Actual usage'&&<Button onClick={()=>pick('Imported usage example')}>Example only</Button>}
 <Button href="?view=TokenUsage">Token Usage　↗</Button></div></>
}

export function UtilityPage({tasks}){
 const {data,showSettings,params,open,go}=useWorkspace()
 const {usage,availability}=data.settings
 const {total,domains}=usage
 const [start,jump]=useState(0)
 const filter=params.get('usageDomain')||''
 const href=(name,domain)=>link('Settings',name,null,{usageDomain:domain})
 const message=unavailable(usage,availability,tasks)
 const rows=tasks?usage.tasks:usage.sources.filter(s=>!filter||domainLabel(s.domain)===filter).sort((a,b)=>(b.tokens??-1)-(a.tokens??-1))
 const offset=start<rows.length?start:0
 const cols=tasks?['Task','Date','Context estimate','Selected','Actual']:['Source','Domain','Estimated share','Tokens','Share']
 const title=tasks?'Task estimates':message|| (total==null?'Estimate unavailable':fmt(total)+' estimated tokens')
 return <><div className="gs-actionbar gs-use-bar">
 <Button kind={!tasks?'selected':''} href={href('Sources')}>Sources</Button>
 <Button kind={tasks?'selected':''} href={href('Tasks')}>Tasks</Button>
 {!tasks&&<Select label="Source domain" options={[[ '', 'All domains'],...new Set(domains.map(x=>domainLabel(x.name)))]}
 value={filter} onChange={domain=>{jump(0);go(href('Sources',domain))}}/>}
 <Button onClick={()=>showSettings('Usage by domain')}>Usage by domain　↗</Button></div>
 <div className="gw-panel gs-page-report gs-token-report">
 <div className="gw-between"><h3>{title}</h3><button onClick={()=>showSettings(tasks?'Actual usage':'Source revision')}>{tasks?'Actual usage':'Source revision'}　↗</button></div>
 <p>{tasks?'Task estimates and imported measurements use separate scopes.':'Archive text only　/　'+(data.project.revision||'Revision unavailable')+'　/　Excludes instructions, chat and images.'}</p>
 {message?<Empty>{message}</Empty>:<>
 <div className="gs-line gs-labels">{cols.map(c=><span key={c}>{c}</span>)}</div>
 {rows.slice(offset,offset+7).map((r,i)=>{
  const share=shareOf(r.tokens,total)
  const inspect=()=>tasks?open(r.task||'Task',<TaskDetails task={r}/>):open(r.name,<><Details record={r}/>{reader(r)&&<Button href={reader(r)}>Open document　↗</Button>}</>)
  return <button key={i} className="gs-line" onClick={inspect}>{tasks?
   <><b>{r.task||'Unnamed task'}</b><span>{r.date||'Unknown'}</span><span>{fmt(r.total)}</span><span>{fmt(r.selected)}</span><span>{fmt(r.actual?.total)}</span></>:
   <><b>{r.name}</b><span>{domainLabel(r.domain)}</span>
   <span className="gs-meter">{share!=null&&<i style={{width:share+'%'}}/>}</span>
   <span>{fmt(r.tokens)}</span><span>{share==null?'—':share.toFixed(1)+'%'}</span></>}</button>
 })}
 {!rows.length&&<Empty>{filter?'No matching records':tasks?'No recorded tasks':'No indexed sources'}</Empty>}
 <Pager start={offset} set={jump} size={7} total={rows.length}/></>}
 <div className="gw-between gs-token-foot"><button onClick={()=>showSettings('Estimation method')}>Estimation method　↗</button>
 <a href={href(tasks?'Sources':'Tasks')}>{tasks?'View source estimates':'View task estimates'}　→</a></div>
 </div></>
}
