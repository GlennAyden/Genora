import React from 'react'
import {named} from './canvas-model.mjs'
import {recordURL} from './record-links.mjs'
import {integrationLink} from './engineering-route.mjs'
import {architectureStatus} from './engineering-model.mjs'
import {diagnostic} from './ui-labels.mjs'
import {fieldLabel} from './guidance.jsx'
import {Trace} from './engineering-trace.jsx'

export const operationTitle=o=>[o.method,o.path,o.operation].filter(Boolean).join(' ')||o.name||o.id
export const languages='?view=Technical&point=31'

function Node({label,items}){
 return <div className="eng-node">
  <small>{label}</small>
  {items.length?items.map(([key,text,sub,href])=>
   <a key={key} href={href}><strong>{text}</strong>{sub&&<span>{sub}</span>}</a>):<span>Not mapped</span>}
 </div>
}
export function SystemMap({m,model,state={},onSelect}){
 const {endpoints,screens,implementations,services,entities}=model
 const op=endpoints.find(o=>o.id===state.id)||endpoints[0]
 const link=(tab,id)=>integrationLink(state,{tab,id})
 if(!op){
  const [items,tab]=implementations.length?[implementations,'implementations']:screens.length?[screens,'handoff']:[services.concat(entities),'data']
  return <div className="eng-box"><h2>{items===screens?'Screen inventory':'Mapped components'}</h2>
   <p>{state.q||state.kind||state.status?'No matching operations.':'No operations mapped in this scope.'}</p>
   <div className="eng-links">{items.slice(0,8).map(x=><a key={x.id} href={link(tab,x.id)}>{x.name||x.id}</a>)}
   {items.length>8&&<a href={link(tab)}>View all {items.length} →</a>}</div></div>
 }
 const rel=model.related(op.id)
 const actions=screens.flatMap(s=>[...s.actions||[],...s.operations||[]].filter(a=>a.id&&(op.actionIds?.includes(a.id)||a.endpointId===op.id)).map(a=>{
  const binding=rel.bindings.find(b=>b.actionId===a.id&&b.screenId===s.id)
  return [a.id,s.name+' → '+a.label,binding?.handler||a.id,link('handoff',s.id)]
 }))
 const consumers=rel.implementations.map(x=>[x.id,named(m.targets,x.platformId)||x.name,x.source||x.id,link('implementations',x.id)])
 const downstream=[...rel.services.map(x=>[x.id,x.name,'Service · '+x.id,link('data',x.id)]),
  ...rel.entities.map(x=>[x.id,x.name,'Data entity · '+x.id,link('data',x.id)])]
 return <div className="eng-box eng-map">
  <div className="eng-heading"><h2>System architecture</h2>
   {endpoints.length>1&&<select aria-label="Map operation" value={op.id} onChange={e=>onSelect(e.target.value)}>
    {endpoints.map(o=><option key={o.id} value={o.id}>{operationTitle(o)} · {o.id}</option>)}</select>}</div>
  <div className="eng-links">{(op.featureIds||[]).map(id=><a key={id} href={recordURL('features',id,m)}>{named(m.features,id)}</a>)}
   <span>Documented relationships</span></div>
  <div className="eng-flow" aria-label="Operation relationships" role="group">
   <div className="eng-inputs">
    {(!!consumers.length||!!m.implementations?.length)&&<Node label="Consumers" items={consumers}/>}
    {(!!actions.length||!!screens.length&&op.kind==='api')&&<Node label="Screen actions" items={actions}/>}
    {(op.trigger||!consumers.length&&!actions.length)&&<Node label="Trigger" items={op.trigger?[[op.id,op.trigger,op.kind,link('contracts',op.id)]]:[]}/>}
   </div>
   <span className="eng-arrow" aria-hidden="true">→</span>
   <Node label="Operation" items={[[op.id,operationTitle(op),op.id,link('contracts',op.id)]]}/>
   <span className="eng-arrow" aria-hidden="true">→</span>
   <Node label="Services & data" items={downstream}/>
  </div>
  <div className="eng-links">
   <a href={link('contracts',op.id)}>Open contract →</a>
   {state.tab!=='architecture'&&<a href={link('architecture',op.id)}>Inspect architecture →</a>}
  </div>
 </div>
}

export function CheckSummary({data,compact=false}){
 const {label,checked,skipped,missing,issues}=architectureStatus(data)
 return <><strong className="eng-verdict" data-attention={!!issues||!!skipped||!!missing}>{label}</strong>
  <p>{!data?'No architecture profile recorded.':checked+(checked===1?' file checked · ':' files checked · ')+skipped+' skipped · '+missing+' missing'}</p>
  {!compact&&!!issues&&<p>{issues} {issues===1?'finding':'findings'} to review</p>}</>
}

export function Architecture({m,state={}}){
 const data=m.content?.architecture
 if(!data)return <p>Static import checks are unavailable for this project profile.</p>
 const {issues=[],roots={},entries=[],skipped=[],nonRelative}=data
 return <article className="architecture">
  <div className="eng-heading"><h2>Code architecture</h2><a href={languages}>Language checks →</a></div>
  <small>Project profile · v{data.version} · Static imports across the project</small>
  <div className="eng-checks"><CheckSummary data={data}/></div>
  <p>{entries.length?entries.length+(entries.length===1?' mapping.':' mappings. Multiple mappings can reference one file.'):'No code files mapped yet.'}</p>
  <p>Import checks do not verify runtime behavior. <a href="?view=Health">Review project health →</a></p>
  {issues.map((x,i)=><div className="eng-issue" key={i}>
   <strong>{x.kind==='regression'?'Regression evidence needed':(m.content?.findings||m.findings)?.some(f=>f.id===x.targetId)?'Related finding':'Review'} · {x.targetId}</strong>
   <p>{x.kind==='regression'?'Still required · ':''}{diagnostic(x.message)}</p><Trace m={m} ids={[x.targetId]}/>
  </div>)}
  {data.platforms?.filter(p=>!state.target||state.target===p.id).map(p=><details className="spec" key={p.id}><summary>{p.name} · {p.technology}</summary>
   <div className="practice"><code>{p.root}</code><p>{fieldLabel(p.guide)}</p>{p.reason&&<p>{p.reason}</p>}
   {m.implementations?.some(x=>x.platformId===p.id)&&<a href={integrationLink(state,{target:p.id,tab:'implementations',id:''})}>View {p.name} implementations →</a>}
   <p>Import checks · {p.checked}. Skipped · {p.skipped}. Missing files · {p.missing}.</p>
   {p.checkedPaths?.map(path=><p key={path}><code>{path}</code> · checked</p>)}
   {p.gaps?.map((x,i)=><p key={i}>{x.path} · {diagnostic(x.reason)}</p>)}</div></details>)}
  <details className="spec"><summary>Directories by capability</summary>
   <div className="practice">{data.reason&&<p>{data.reason}</p>}
    {Object.entries(roots).map(([k,v])=><p key={k}>{k} · <code>{v}/</code></p>)}
    <p>Use only the directories you need. This profile leaves files in place.</p>
   </div>
  </details>
  {!!entries.length&&<details className="spec"><summary>Files and scope</summary><div className="practice">
   {entries.map((x,i)=><p key={i}>{x.targetId} · <code>{x.path}</code>{x.found===false?' · missing':x.found===true?'':' · availability unknown'}</p>)}
   <p>Unresolved non-relative imports · {nonRelative??'Unknown'}. Check aliases and dynamic loading with project tools.</p>
   {!!skipped.length&&<p>Unchecked imports · {skipped.join(', ')}</p>}
  </div></details>}
 </article>
}
