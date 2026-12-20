import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {integrationLink} from './engineering-route.mjs'
import {directory} from './directory.mjs'
import {registryModel,typeOf} from './registry-model.mjs'
import {registryTab,simulationTarget} from './registry-tools.mjs'
import {blankScenario,findTargets,readScenario,scenarioNames,scenarioURL,sensitiveText,simPoint} from './simulation-route.mjs'
import {valueText} from './simulation-contract.mjs'
import {traceImpact,simulate} from './simulation.mjs'
import {Impact,Paths,Compatibility,Regression,Readiness,Record,Notes} from './simulation-results.jsx'
import './simulation.css'

const topics=directory.find(g=>g.items[0].view==='Simulasi').items
const titles=['Impact','What-if','Breaking changes','Dependencies','Regression','Readiness']
function current(){
 const p=new URLSearchParams(location.search)
 return {point:simPoint(p.get('point')),selected:p.get('id'),fields:readScenario(p,location.hash,history.state?.simulationFields)}
}
function Share({point,id,fields,close}){
 const ref=useRef(null)
 const [include,allow]=useState(false),[status,report]=useState('')
 const blocked=sensitiveText(fields.value)
 const link=new URL(scenarioURL(point,id,fields,null,include),location.href).href
 useLayoutEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 async function copy(){
  try{await navigator.clipboard.writeText(link);report('Link copied')}
  catch{ref.current.querySelector('textarea').select();report('Select and copy the link manually.')}
 }
 return <dialog className="si-share" ref={ref} aria-labelledby="share-title" onCancel={close}>
  <h2 id="share-title">Copy scenario</h2>
  <p>Review the link before sharing. It opens this target on the same Studio site.</p>
  {!!fields.value&&<>
   <p>{blocked?'Potentially sensitive input excluded.':"By default, the recipient must enter the private value. Included text is visible in the link and browser history."}</p>
   {!blocked&&<label><input type="checkbox" checked={include} onChange={e=>{allow(e.target.checked);report('')}}/> Include this input in the link</label>}
   {!blocked&&<pre>{fields.value}</pre>}
  </>}
  <textarea aria-label="Scenario link" readOnly rows={4} value={link} onFocus={e=>e.target.select()}/>
  <div className="si-line"><button className="primary" onClick={copy}>Copy link</button><button onClick={close}>Close</button><span role="status">{status}</span></div>
 </dialog>
}
function Editor({model,id,fields,change,update,choose,reset,input}){
 const [query,setQuery]=useState(''),[kind,setKind]=useState(''),[platform,setPlatform]=useState('')
 const {rows,types,platforms}=model
 const options=findTargets(rows,query,kind,platform,platforms)
 const {action,field,value}=fields
 const match=options.some(x=>x.id===id)
 const targets=rows.filter(x=>x.type==='targets')
 function clear(){setKind('');setQuery('');setPlatform('')}
 const typed=change.actual!=null&&typeof change.actual!=='string'
 return <article className="sim-controls">
  <div className="si-line si-heading"><h2>Scenario</h2><button onClick={()=>{clear();reset();input.current.focus()}}>Reset</button></div>
  <div className="si-grid si-search">
   <label>Find target<input type="search" ref={input} placeholder="Name, ID or type" value={query} onChange={e=>setQuery(e.target.value)}
    onKeyDown={e=>{if(e.key==='Enter'&&options.length&&!e.nativeEvent.isComposing){e.preventDefault();choose(options[0].id);clear()}}}/></label>
   <label>Record type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">All types</option>{types.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   {!!targets.length&&<label>Platform<select value={platform} onChange={e=>setPlatform(e.target.value)}><option value="">All platforms</option>{targets.map(x=><option key={x.id} value={x.id}>{x.name||x.id}</option>)}</select></label>}
  </div>
  {(query||kind||platform)&&<div className="si-line"><span role="status">{options.length?options.length+' matches · Select a target below':'No matching targets. Current target retained.'}</span><button onClick={clear}>Clear filters</button></div>}
  <div className="si-grid">
   <label>Target<select data-sim-id="" value={match?id:''} onChange={e=>{choose(e.target.value);clear()}}>
    {!match&&<option value="" disabled>Choose a match</option>}
    {options.map(x=><option key={x.id} value={x.id}>{x.id} · {x.name||typeOf(x)}</option>)}
   </select></label>
   <label>Scenario<select data-sim-action="" value={action} onChange={e=>update({...blankScenario,action:e.target.value})}>
    {Object.entries(scenarioNames).map(([key,title])=><option key={key} value={key}>{title}</option>)}
   </select></label>
   {action==='change'&&<label>Attribute<select data-sim-field="" value={field} onChange={e=>update({field:e.target.value,value:'',omitted:false})}>
    <option value="">General change</option>
    {field&&!change.known&&<option value={field} disabled>{field} · unmapped</option>}
    {change.keys.map(k=><option key={k} value={k}>{k}</option>)}
   </select></label>}
   {['change','add'].includes(action)&&<label>{action==='add'?'New feature or service name':field?'Replacement value':'Change description'}
    <input value={value} autoComplete="off" aria-invalid={!!change.error} aria-describedby="si-assumption" placeholder={typed?'JSON · '+(Array.isArray(change.actual)?'array':typeof change.actual):field?'Enter a new value':'Optional'} onChange={e=>update({value:e.target.value,omitted:false})}/>
   </label>}
  </div>
  {field&&<div className="si-diff"><div>Current<code>{valueText(change.actual)}</code></div><div>Proposed<code>{value||'Not supplied'}</code></div></div>}
  <p id="si-assumption" className={change.error?'si-warning':''} aria-live="polite">{change.assumption}</p>
 </article>
}
export function Simulation({m,go}){
 const model=useMemo(()=>registryModel(m),[m])
 const [route,set]=useState(current)
 const [share,show]=useState(false)
 const input=useRef(null),heading=useRef(null)
 const {point,selected,fields}=route
 const id=simulationTarget(model.index,selected)
 const scope=useMemo(()=>id?traceImpact(m,id):null,[m,id])
 const result=useMemo(()=>scope&&simulate(m,{id,...fields},scope),[m,id,fields,scope])
 const params=new URLSearchParams(location.search)
 const href=next=>scenarioURL(next,id,fields,params)
 const topic=topics.find(t=>t.point===point)
 useLayoutEffect(()=>{
  if(!history.state?.studioOrigin&&point)heading.current?.focus({preventScroll:true})
  function restore(){show(false);set(current())}
  window.addEventListener('popstate',restore)
  return ()=>window.removeEventListener('popstate',restore)
 },[])
 function commit(next,state,target,push=false,depth=''){
  const data={...history.state,studioOrigin:null,simulationPaths:{depth,kind:'',platform:''},simulationFields:{...state,id:target}}
  history[push?'pushState':'replaceState'](data,'',scenarioURL(next,target,state,params))
  set({point:next,selected:target,fields:state})
  if(push){
   go('Simulasi',{simTab:next})
   requestAnimationFrame(()=>{heading.current?.focus({preventScroll:true});window.scrollTo(0,0)})
  }
 }
 const update=patch=>commit(point,{...fields,...patch},id)
 const choose=key=>{if(key!==id)commit(point,{...blankScenario,action:fields.action},key)}
 const reset=()=>commit(point,blankScenario,simulationTarget(model.index,null))
 function tab(next,label,className,depth=''){
  return <a className={className} href={href(next)} aria-current={!className&&next===point?'page':undefined} onClick={e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
   e.preventDefault()
   if(next!==point||depth)commit(next,fields,id,true,depth)
   else if(className==='si-stat')document.querySelector('.simulation article')?.scrollIntoView({block:'center'})
   else if(next==='26'){input.current?.focus();input.current?.scrollIntoView({block:'center'})}
  }}>{label}</a>
 }
 const has=key=>!point||point===key
 const direct=scope?.chain.filter(x=>x.depth===1).length
 const entry=model.index.get(id)
 const props={model,result,id,tab,graph:registryTab(new URLSearchParams(),'02',id)}
 const empty=scope&&!scope.chain.length&&!scope.tests.length&&!scope.gates.length&&!scope.bugs.length
 return <section className="home simulation" data-simulation={point||'all'}>
  <small>IMPACT &amp; SIMULATION</small>
  <h1 data-focus={point} ref={heading} tabIndex={-1}>{topic?.name||'Change simulation'}</h1>
  {!id?<article role="status">
   <h2>{selected?'Target not found':'No simulation targets'}</h2>
   <p>{selected?selected+' is not in the current index. No simulation was calculated.':'Add IDs and relationships to the project source to trace changes.'}</p>
   <div className="si-line">{!!model.rows.length&&<button onClick={reset}>Use default target</button>}<a href="?view=Relationships">Browse entities →</a></div>
  </article>:<>
   <nav aria-label="Impact & Simulation">{tab('','All')}{topics.map((t,i)=><React.Fragment key={t.point}>{tab(t.point,titles[i])}</React.Fragment>)}</nav>
   <div className="si-bar">
    <div className="si-target">
     <strong title={entry.name}>{id} · {entry.name||typeOf(entry)}</strong>
     <span>{fields.action==='baseline'?'Current revision':fields.action==='add'?'Add consumer':fields.action==='remove'?'Remove':'Modify'+(fields.field?' · '+fields.field:'')} · Read-only{model.revision&&' · '+String(model.revision).slice(0,10)}</span>
    </div>
    <div className="si-line">{point!=='26'&&tab('26','Edit scenario','si-edit')}<button onClick={()=>show(true)}>Copy scenario</button></div>
   </div>
   {point&&point!=='26'&&fields.action!=='baseline'&&<p className="si-context" role="status">{result.change.assumption}</p>}
   {has('26')&&<Editor {...{model,id,fields,change:result.change,update,choose,reset,input}}/>}
   {result.columns.length>0&&<article data-column-simulation="">
    <h3>Column impact · Simulation only</h3>
    <p>Recorded consumers remain in scope. Static links may be incomplete.</p>
    {result.columns.map(row=><details key={row.field}>
     <summary>{row.change} · {row.field} · {row.total??'Unknown'} consumers</summary>
     <p>{row.status} {row.id&&<a href={integrationLink({tab:'flow',q:row.id})}>Trace all links →</a>}</p>
     {row.consumers.map(item=><p key={item.id}><a href={integrationLink({tab:'flow',q:item.id})}>{item.label}</a> · {item.distance} steps · {item.relation} · {item.confidence}</p>)}
    </details>)}
   </article>}
   <div className="si-stats" aria-label="Mapped scope">
    {[[direct,'Direct','28'],[scope.chain.length-direct,'Indirect','28'],[scope.gates.length,'Features','30'],[scope.tests.length,'Linked tests','29']].map(([count,label,key])=>
     <React.Fragment key={label}>{tab(key,<><b>{count}</b>{label}</>,'si-stat',key==='28'?label.toLowerCase():'')}</React.Fragment>)}
   </div>
   {empty&&<article className="si-empty"><h2>Limited mapping</h2><p>No consumers, linked tests or feature assessments are mapped in the registry. Static column references are listed separately.</p><Record model={model} id={id}/></article>}
   {!point&&!empty&&<div className="si-line si-next"><Record id={id} model={model}/><a href={props.graph}>Focus in graph →</a></div>}
   {!empty&&point==='25'&&<Impact {...props}/>}
   {has('27')&&(!empty||result.proposed)&&<Compatibility {...props}/>}
   {!empty&&has('28')&&<Paths key={id+'-'+(history.state?.simulationPaths?.depth||'')} {...props}/>}
   {!empty&&has('29')&&<Regression {...props}/>}
   {!empty&&has('30')&&<Readiness {...props}/>}
   {point==='26'&&<div className="si-line si-next">{tab('25','Review impact →','si-edit')}{tab('27','Check compatibility','si-edit')}</div>}
   <details className="si-limits"><summary>Simulation limits</summary>
    <Notes items={result.limits}/><a href="?view=Relationships">Browse project relationships</a>
   </details>
   {share&&<Share point={point} id={id} fields={fields} close={()=>show(false)}/>}
  </>}
 </section>
}
