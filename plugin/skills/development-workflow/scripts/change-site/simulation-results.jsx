import React,{useState} from 'react'
import {destinationFor} from './navigation.mjs'
import {relationship} from './record-links.mjs'
import {typeOf} from './registry-model.mjs'
import {diagnostic,statusLabel} from './ui-labels.mjs'
import {targetLabel} from './project-panels.jsx'
import {runtimeLabel} from './testing-view.mjs'
import {resultLabel} from './validation-model.mjs'
import {toolState,saveTool} from './registry-tools.mjs'
import {Time} from './studio-time.jsx'
import {pathTo} from './simulation.mjs'

export function Notes({items}){
 return items.length?<ul>{items.map((x,i)=><li key={i}>{x}</li>)}</ul>:null
}
export function Record({id,model,compact=false,secondary=true}){
 if(!id)return null
 const {m,index}=model
 const item=index.get(id),fallback=relationship(id)
 const records=item&&(m.content?.[item.type]??m[item.type])
 const absent=Array.isArray(records)&&!records.some(x=>x.id===id)
 const href=item&&!absent?destinationFor(item,m):fallback
 return <span className="si-record">
  <a href={href} title={item?.name}>{id}{!compact&&item?.name&&item.name!==id?' · '+item.name:''}</a>
  {secondary&&href!==fallback&&<a className="si-secondary" href={fallback} aria-label={'View relationships for '+id}>View relationships</a>}
 </span>
}
function List({model,items}){
 return <div className="si-list">{items.map(item=><Record key={item.id} id={item.id} model={model}/>)}</div>
}
function Conclusion({result}){
 const {change,assessment,proposed,consumers}=result
 const text={
  baseline:'Choose Edit scenario to explore a change. Only recorded relationships are shown.',
  add:'One hypothetical consumer would use this target. Existing dependencies are context. Load, access and integration remain unverified.',
  same:'The replacement matches the declaration. Existing findings and test results are unchanged.',
  remove:'Review direct consumers first. Documentation and test references are tracked separately.',
  change:'Check compatibility with consumers before implementation. The graph shows existing links only.'
 }[change.mode]
 return <><h2>{change.mode==='baseline'?'Scope of analysis':assessment}</h2><p>{text||change.assumption}</p>
  {proposed&&change.mode!=='add'&&<p>{consumers.length} direct product or implementation references. Runtime failures have not been established.</p>}
 </>
}
export function Impact({result,model,id,tab,graph}){
 const groups=new Map()
 for(const row of result.chain){
  if(!groups.has(row.group))groups.set(row.group,[])
  groups.get(row.group).push(row)
 }
 return <>
  <article><Conclusion result={result}/>
   <div className="si-line"><Record id={id} model={model}/><a href={graph}>Focus in graph →</a></div>
  </article>
  <div className="si-grid">
   <article><h2>Mapped reach</h2>
    {[...groups].map(([key,items])=><details key={key}><summary>{key} · {items.length}</summary><List model={model} items={items}/></details>)}
    {!groups.size&&<p>No dependency paths recorded.</p>}
    {tab('28','Inspect dependency paths →','si-more')}
   </article>
   <article><h2>Features in scope</h2>
    {result.gates.length?<List model={model} items={result.gates}/>:<p>No linked features to assess.</p>}
    {tab('30','Review readiness →','si-more')}
   </article>
  </div>
 </>
}
export function Paths({model,result,id,graph}){
 const [filters,setFilters]=useState(()=>toolState('simulationPaths',{kind:'',platform:'',depth:''}))
 const {kind,platform,depth}=filters
 function update(patch){
  const next={...filters,...patch}
  saveTool('simulationPaths',next)
  setFilters(next)
 }
 const {chain,byId}=result
 const types=[...new Set(chain.map(x=>x.group))]
 const targets=[...new Set(chain.flatMap(x=>[...model.platforms.get(x.id)||[]]))]
 const rows=chain.filter(x=>(!kind||x.group===kind)&&(!platform||model.platforms.get(x.id)?.has(platform))&&(!depth||(depth==='direct'?x.depth===1:x.depth>1)))
 return <article>
  <div className="si-heading si-line"><h2>Impact paths · {rows.length} of {chain.length}</h2><a href={graph}>Focus in graph →</a></div>
  {!chain.length?<p>No consumers mapped. Other dependencies may exist.</p>:<>
   <p>One discovery path per record. Open the graph to inspect other relationships.</p>
   <div className="si-line si-filter">
    <select aria-label="Path depth" value={depth} onChange={e=>update({depth:e.target.value})}><option value="">All levels</option><option value="direct">Direct</option><option value="indirect">Indirect</option></select>
    <select aria-label="Reference group" value={kind} onChange={e=>update({kind:e.target.value})}><option value="">All groups</option>{types.map(x=><option key={x}>{x}</option>)}</select>
    {!!targets.length&&<select aria-label="Path platform" value={platform} onChange={e=>update({platform:e.target.value})}><option value="">All platforms</option>{targets.map(x=><option key={x} value={x}>{model.index.get(x)?.name||x}</option>)}</select>}
    {(kind||platform||depth)&&<button onClick={()=>{update({kind:'',platform:'',depth:''})}}>Clear filters</button>}
   </div>
   {!rows.length&&<p>No paths match these filters.</p>}
   {['Direct','Indirect'].map((label,i)=>{
    const items=rows.filter(x=>i?x.depth>1:x.depth===1)
    if(!items.length)return null
    return <div className="sim-chain" key={label}><h3>{label} · {items.length}</h3>
     {items.map(node=><details key={node.id} data-sim-node={node.id} className="si-node">
      <summary>Level {node.depth} · {node.id} · {model.index.get(node.id)?.name||'Unresolved record'} <small>{typeOf(model.index.get(node.id)||{})}</small></summary>
      <div className="si-trail">
       <Record model={model} id={id} compact secondary={false}/>
       {pathTo(node,byId).map(step=><React.Fragment key={step.id}>
        <span>→ <code>{step.field}</code> →</span><Record model={model} id={step.id} compact={step!==node} secondary={step===node}/>
       </React.Fragment>)}
      </div>
     </details>)}
    </div>
   })}
  </>}
 </article>
}
export function Compatibility({model,result,id,tab}){
 const {change,consumers}=result
 return <article><Conclusion result={result}/>
  <Record id={id} model={model}/>
  {result.proposed&&<Notes items={result.breaking}/>}
  {!!change.unmapped?.length&&<p>Unmapped IDs · {change.unmapped.join(', ')}</p>}
  {change.mode==='add'?<p>Proposed consumer · {change.label||'Name not specified'} → {id}</p>:
   !!consumers.length&&<><h3>Direct consumers to review</h3><List model={model} items={consumers}/></>}
  {tab('28','View dependency paths →','si-more')}
 </article>
}
export function Regression({model,result}){
 const {tests,bugs,gaps,proposed,change}=result
 return <article>
  <div className="si-heading si-line"><h2>Findings and tests</h2><a href="?view=Testing">Open Testing →</a></div>
  <p>Latest recorded results only. Simulation does not run tests.</p>
  {bugs.map(f=><div key={f.id} className="si-line">
   <Record id={f.id} model={model}/><span>{f.state} · {f.severity}</span>
   {f.regressionCaseId||f.regression?.caseId?<Record id={f.regressionCaseId||f.regression.caseId} model={model} compact secondary={false}/>:<span>No regression test mapped</span>}
   {!!f.regression?.missing?.length&&<span className="si-warning">Missing regression evidence · {f.regression.missing.map(diagnostic).join(' · ')}</span>}
  </div>)}
  {!bugs.length&&<p>No linked findings recorded.</p>}
  {!!gaps.length&&<details><summary>Required coverage gaps · {gaps.length}</summary>
   {gaps.map((x,i)=><div className="si-line" key={i}><Record model={model} id={x.featureId} compact secondary={false}/>{x.kind} · {statusLabel(x.status)}</div>)}
   <a href="?view=Testing#matrix">Review coverage →</a>
  </details>}
  <h3>{!proposed?'Linked tests':change.mode==='add'?'Existing tests to review':'Tests to rerun'} · {tests.length}</h3>
  {change.mode==='add'&&<p>New consumer tests are not mapped. Review access, load and compatibility separately.</p>}
  {!tests.length&&<p>No linked tests identified.</p>}
  {tests.map(t=><div className="sim-row" key={t.id} data-sim-test={t.id}>
   <div className="si-line si-heading"><Record model={model} id={t.id}/><b>{statusLabel(t.status)||'Not assessed'}</b></div>
   <p>{['Check failure first','Recheck regression','Review dependency','Review feature'][t.priority]} · {t.reason}</p>
   {!t.targets.length&&<p>No per-target results recorded.</p>}
   {t.targets.map((x,i)=><div className="si-result" key={i}>
    <div>{targetLabel(model.m,x)||'Target not recorded'}<small>{x.run&&runtimeLabel(x.run)} <Time at={x.run?.at}/></small></div>
    <strong data-result={x.result}>{resultLabel(x.result)}{x.outdated&&x.result!=='unverified'&&' · Retest required'}</strong>
    <div className="si-line"><Record model={model} id={x.runId} compact secondary={false}/>
     {x.run?.evidenceIds?.map(k=><Record key={k} model={model} id={k} compact secondary={false}/>)}
     {x.run&&!x.run.evidenceIds?.length&&<small>No evidence linked</small>}
    </div>
   </div>)}
  </div>)}
 </article>
}
export function Readiness({result,model,tab}){
 const {gates,proposed,assessment,change}=result
 return <article>
  <div className="si-heading si-line"><h2>Readiness by feature</h2>{model.m.content?.testing&&<a href="?view=Testing#readiness">Feature readiness →</a>}</div>
  <p>Recorded requirements and test evidence apply to the current revision. A simulation cannot approve a release.</p>
  {!gates.length&&<p>No linked features to assess.</p>}
  {gates.map(g=><div key={g.id} className="sim-gate" data-sim-gate={g.id}>
   <Record model={model} id={g.id}/>
   <div className="si-grid">
    <div><h3>Current revision · {!g.assessed?'Not assessed':g.ready?'Ready':'Blocked'}</h3>
     {!!g.blockers.length&&<details><summary>Existing blockers · {g.blockers.length}</summary><Notes items={g.blockers}/></details>}
     {!!g.targetIssues.length&&<details><summary>Required target results · {g.targetIssues.length}</summary><Notes items={g.targetIssues}/></details>}
     {!!g.unknown.length&&<details><summary>Unverified · {g.unknown.length}</summary><Notes items={g.unknown}/></details>}
    </div>
    <div><h3>{change.mode==='baseline'?'No proposal':'Proposed change · '+g.outcome}</h3>
     {proposed?<><p>{assessment}. No test evidence for the proposal.</p><Notes items={g.additional}/></>:
      <p>{change.mode==='same'?'No additional impact. Existing issues remain.':change.mode==='baseline'?'Choose a scenario to compare.':change.assumption}</p>}
    </div>
   </div>
  </div>)}
  {tab('29','Inspect regression evidence →','si-more')}
 </article>
}
