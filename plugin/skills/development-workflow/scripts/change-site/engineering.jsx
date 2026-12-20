import {FilterReset,DomainHeader} from './studio-ui.jsx'
import {useViewState} from './view-state.jsx'
import React,{useLayoutEffect,useMemo,useState} from 'react'
import {Guides,Values} from './guidance.jsx'
import {Prompt} from './product.jsx'
import {profileText} from './product-domains.jsx'
import {libraryURL} from './document-search.mjs'
import {featureRouteScope} from './route-scope.mjs'
import {RouteScope} from './route-scope.jsx'
import {statusLabel} from './ui-labels.mjs'
import {architectureStatus,engineeringModel} from './engineering-model.mjs'
import {readEngineering,engineeringTabs,initialTab,integrationLink} from './engineering-route.mjs'
import {Contracts,Services,Implementations,Handoff} from './engineering-records.jsx'
import {SystemMap,Architecture,CheckSummary,languages,operationTitle} from './engineering-map.jsx'
import {StackMap} from './full-stack.jsx'
import {lazyGraph} from './lazy-graph.jsx'
import './engineering.css'
const FlowCanvas=lazyGraph(()=>import('./flow-canvas.jsx').then(({FlowCanvas})=>({default:FlowCanvas})),'full-stack canvas')

const reset={feature:'',target:'',kind:'',status:'',q:'',screen:'',id:''}

function Help({m,prompt,focus,chosen,set}){
 useLayoutEffect(()=>{
  if(location.hash==='#engineering-help'&&!history.state?.studioOrigin)
   document.querySelector('#engineering-help > summary')?.focus()
 },[])
 const items=(m.endpoints||[]).map(x=>({id:x.id,title:operationTitle(x)+' · '+x.id}))
 const item=items.find(x=>x.id===(chosen||(focus||items[0]?.id)))
 const text=[prompt,profileText(m),item&&'Trace '+item.title+' across its consumers, source files, access rules and tests. Identify missing mappings and distinguish documentation from runtime evidence.'].filter(Boolean).join(' ')
 return <details className="eng-box" id="engineering-help" open={!!chosen||location.hash==='#engineering-help'}>
  <summary>Guides and Codex prompt</summary>
  <Prompt key={item?.id} text={text} items={items} chosen={item} update={s=>set(s.item||'*')} baseLabel="Project architecture"/>
  <Guides m={m} domain="Engineering"/>
 </details>
}

export function Engineering({m,docs,href,prompt}){
 const model=useMemo(()=>engineeringModel(m),[m])
 const [id,pick]=useViewState('eng_id')
 const [chosen,set]=useViewState('eng_prompt')
 const unavailable=id&&!model.endpoints.some(x=>x.id===id)
 function select(value){set('');pick(value)}
 const data=m.content?.architecture
 const {issues}=architectureStatus(data)
 const metrics=[
  ['targets','Platforms','architecture'],['implementations','Implementations','implementations'],
  ['endpoints','Operations','contracts'],['services','Services','data'],['entities','Data entities','data'],
  ['screens','Screens','handoff']
 ].filter(([key])=>model[key].length)
 return <section className="eng eng-home">
  <DomainHeader number={3} title="Engineering" description={(profileText(m)||'Architecture, data and integrations')+(!m.schemaVersion?' · Legacy project':'')} actions={<a className="primary" href={integrationLink(id&&!unavailable?{id,tab:'architecture'}:{})}>Open integration →</a>}/>
  {metrics.length?<div className="eng-metrics">{metrics.map(([key,label,tab])=>
   <a key={key} href={integrationLink({tab})}><strong>{model[key].length}</strong>{label}</a>)}
   {!!data&&<a href={integrationLink({tab:'architecture'})}><strong>{data.importsChecked||issues?issues:'—'}</strong>Findings</a>}
  </div>:<p>Technical inventory not mapped yet. Start with the available documents and guides.</p>}
  <div className="eng-layout">
   <div>
    {unavailable&&<p role="status">Operation unavailable · {id}. Showing available records. <button onClick={()=>select('')}>Dismiss</button></p>}
    <SystemMap m={m} model={model} state={{id}} onSelect={select}/>
    {model.availableKinds.length>1&&<div className="eng-links">{model.availableKinds.map(kind=>
     <a key={kind} href={integrationLink({tab:'contracts',kind})}>{kind.toUpperCase()} · {model.endpoints.filter(e=>e.kind===kind).length}</a>)}</div>}
   </div>
   <div className="eng-box">
    <h2>Architecture checks</h2><CheckSummary data={data} compact/>
    <div className="eng-links"><a href={languages}>Language checks →</a><a href="?view=Health">Health →</a></div>
    {!!model.targets.length&&<><hr/><h3>Platforms</h3>{model.targets.map(t=>
     <a className="eng-target" key={t.id} href={integrationLink({target:t.id,tab:model.implementations.some(i=>i.platformId===t.id)?'implementations':'architecture'})}>
      <strong>{t.name||t.id}</strong><span>{t.technology||t.platform} →</span></a>)}</>}
   </div>
  </div>
  <div className="eng-heading"><div className="eng-links"><a href={libraryURL({domain:'Engineering'})}>Documents →</a>
   {docs.map(d=><a key={d.url} href={d.url}>View source · {d.title} →</a>)}
   {!docs.length&&<span>No Engineering documents in this version.</span>}</div>
   <a href={href}>Review this domain →</a></div>
  <Help key={id} m={m} prompt={prompt} focus={unavailable?null:id} chosen={chosen} set={set}/>
 </section>
}

function Filters({state,all,update}){
 const select=(name,key,options)=>(options.length>1||!!state[key])&&<select aria-label={name} value={state[key]} onChange={e=>update({[key]:e.target.value,id:''})}>
  <option value="">All {name.toLowerCase()}</option>
  {state[key]&&!options.some(([id])=>id===state[key])&&<option value={state[key]}>Unknown · {state[key]}</option>}
  {options.map(([id,label])=><option key={id} value={id}>{label||id}</option>)}
 </select>
 const asOptions=items=>items.map(x=>[x.id,x.name||x.title])
 return <div className="eng-filter">
  {!!all.endpoints.length&&<input type="search" aria-label="Search operations" placeholder="Search operations, paths, errors…" value={state.q}
   onChange={e=>update({q:e.target.value,id:''},true)}/>}
  {!state.screen&&select('Features','feature',asOptions(all.features))}
  {select('Platforms','target',asOptions(all.targets))}
  {select('Operation types','kind',all.availableKinds.map(k=>[k,k.toUpperCase()]))}
  {select('Operation statuses','status',all.availableStatuses.map(k=>[k,statusLabel(k)]))}
  {Object.keys(reset).some(k=>k!=='id'&&state[k])&&<FilterReset onClick={()=>update(reset)}>Reset</FilterReset>}
 </div>
}

function useIntegration(m){
 const read=()=>readEngineering(location.search)
 const [raw,set]=useState(read)
 const tabs=engineeringTabs(m),tab=initialTab(m,raw,tabs)
 const state={...raw,tab}
 function update(patch,replace=false){
  const next={...state,...patch}
  const close=state.id&&patch.id===''&&!Object.keys(patch).some(k=>k!=='id')
  const entry={...history.state,studioOrigin:null,engClosed:close?state.id:null}
  history[replace?'replaceState':'pushState'](entry,'',integrationLink(next))
  set(next)
 }
 useLayoutEffect(()=>{
  const pop=()=>set(read())
  window.addEventListener('popstate',pop)
  return ()=>window.removeEventListener('popstate',pop)
 },[])
 useLayoutEffect(()=>{
  const root=document.querySelector('.eng-integration')
  if(!root||history.state?.studioOrigin?.mode==='Integrasi')return
  const focusId=state.id||history.state?.engClosed
  if(!focusId||tab==='architecture'||tab==='flow')return
  const record=Array.from(root.querySelectorAll('[data-eng-id]')).find(x=>x.dataset.engId===focusId)
  const row=record?.querySelector('.eng-row')||record
  row?.focus({preventScroll:true})
  row?.scrollIntoView({block:'nearest'})
 },[raw,tab])
 return {state,tabs,update,unknownTab:raw.tab&&raw.tab!==tab?raw.tab:''}
}

export function Integration({m}){
 const {state,tabs,update,unknownTab}=useIntegration(m)
 const {tab,feature,screen,kind,target,status,q}=state
 const all=useMemo(()=>engineeringModel(m),[m])
 const model=useMemo(()=>engineeringModel(m,state),[m,feature,screen,kind,target,status,q])
 const filter=useMemo(()=>featureRouteScope(m),[m,feature,screen])
 const props={m,model,state}
 const rows={flow:m.content?.flow?.nodes||[],architecture:model.endpoints,implementations:model.implementations,contracts:model.endpoints,data:[...model.services,...model.entities],handoff:model.screens}[tab]
 const missing=state.id&&!rows.some(row=>row.id===state.id)
 const invalid={}
 if(target&&!all.targets.some(x=>x.id===target))invalid.target=''
 if(kind&&!all.availableKinds.includes(kind))invalid.kind=''
 if(status&&!all.availableStatuses.includes(status))invalid.status=''
 const unknown=[unknownTab,...Object.keys(invalid).map(key=>state[key])].filter(Boolean)
 function select(e){
  const record=e.target.closest('.eng-row')?.closest('[data-eng-id]')
  if(!record||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return
  e.preventDefault()
  const id=record.dataset.engId
  update({id:id===state.id?'':id})
 }
 function escape(e){
  if(e.key!=='Escape'||e.defaultPrevented||!e.target.closest('.eng-record[data-open=true]')||e.target.matches('input,select,textarea'))return
  e.preventDefault()
  update({id:''})
 }
 return <section className="eng eng-integration" onClick={select} onKeyDown={escape}>
  <div className="eng-heading"><h1>Integration</h1><a href="?view=Engineering">← Engineering</a></div>
  <RouteScope filter={filter} view="Integration" clear={integrationLink(state,{screen:'',feature:'',id:''})}/>
  {!filter?.missing&&<>
   <div className="eng-tabs" role="navigation" aria-label="Integration sections">{tabs.map(([key,label])=>
    <a key={key} aria-current={tab===key?'page':undefined} href={key==='flow'?integrationLink({tab:key,id:state.id||state.screen}):integrationLink(state,{tab:key,id:''})}>{label}</a>)}</div>
   {tab==='flow'?<FlowCanvas initial={state.q} m={m} flow={m.content?.flow} focus={state.id} onFocus={id=>update({id})}/>:<>
   <Filters state={state} all={all} update={update}/>
   <div className="eng-count" role="status">
    {!!all.endpoints.length&&<span>{model.endpoints.length} of {all.endpoints.length} {all.endpoints.length===1?'operation':'operations'}</span>}
    {!!all.screens.length&&<span>{model.screens.length} of {all.screens.length} {all.screens.length===1?'screen':'screens'}</span>}
    {!!unknown.length&&<strong>Unavailable selection · {unknown.join(' · ')} <button onClick={()=>update({tab,...invalid},true)}>Dismiss</button></strong>}
    {missing&&<strong>Record not found in this scope · {state.id} <button onClick={()=>update({id:''},true)}>Clear selection</button></strong>}
   </div>
   {tab==='architecture'&&<>
    {!missing&&<SystemMap {...props} onSelect={id=>update({id})}/>}
    {!missing&&<StackMap {...props}/>}
    <Architecture m={m} state={state}/>
    {m.engineeringReview&&<article><h2>Engineering decisions</h2><Values data={m.engineeringReview} names={m.content.engineeringLabels}/></article>}
   </>}
   {tab==='implementations'&&<Implementations {...props}/>}
   {tab==='contracts'&&<Contracts {...props}/>}
   {tab==='data'&&<Services {...props}/>}
   {tab==='handoff'&&<Handoff {...props}/>}
   </>}
  </>}
 </section>
}
