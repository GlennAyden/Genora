import {statusLabel,diagnostic} from './ui-labels.mjs'
import React from 'react'
import {statusKey} from './review-filters.mjs'
import {useViewState} from './view-state.jsx'
import {caseMetrics} from './validation-model.mjs'
import {matrixPage,isCoverageGap,coverageGapURL} from './testing-view.mjs'
import {named} from './canvas-model.mjs'
import {RegressionPanel,TargetEvidence} from './regression-panel.jsx'
import {retestQueue,scopedRetests} from './regression-view.mjs'
import './testing.css'

const typeLabels={unit:'Unit',api:'API',integration:'Integration',database:'Database',e2e:'E2E',visual:'Visual',manual:'Manual',criteria:'Criteria',unknown:'Unspecified'}
export const kindName=kind=>typeLabels[kind]||kind||'Unspecified'
const stateLabels={current:'Current revision',outdated:'Older revision',unknown:'Unknown revision',missing:'Report not found',invalid:'Invalid report'}
const caution=status=>['Gagal','Terhambat','Perlu diuji ulang','Berkas belum terkonfirmasi','Belum dibuat','Pemetaan belum lengkap'].includes(status)
const numbers=new Intl.NumberFormat('en-US',{maximumFractionDigits:2})
function Notes({items,authored}) {
 const rows=[...new Set((items||[]).filter(Boolean))]
 return rows.length?<ul className="tc-notes">{rows.map(x=><li key={x}>{authored===x?x:diagnostic(x)}</li>)}</ul>:null
}

function CaseSummary({cases,info,onPick,rows}){
 const {metrics}=caseMetrics(cases,info)
 const gaps=rows.filter(isCoverageGap)
 return <div className="tc-summary" role="group" aria-label="Unique test cases">
  {[{label:'Cases',ids:[...cases.keys()]},...metrics.filter(x=>x.ids.length||x.label!=='Blocked')].map(({label,ids})=>
   <button key={label} type="button" disabled={!ids.length} onClick={()=>onPick(ids,label)}><span>{label}</span><b>{ids.length}</b></button>)}
  {!!rows.length&&(gaps.length?<a href={coverageGapURL(location.search)} title="Required coverage gaps by feature and test type"><span>Coverage gaps</span><b>{gaps.length}</b></a>:<div><span>Coverage gaps</span><b>0</b></div>)}
 </div>
}

function Impact({m,impact:current,cases,info,onPick,g,filter,changes=[],rows=[]}){
 const working=!g&&!filter&&m.content.reviewedImpact
 const options=changes.map(x=>x.id)
 if(working)options.push('~working')
 const [selected,setSelected]=useViewState('tc_impact',options)
 const scope=g||(!filter&&(working&&selected==='~working'?{title:'Working changes',testImpact:working}:changes.find(change=>change.id===selected)))
 const impact=scope?scope.testImpact:current
 const items=retestQueue(impact,cases)
 const [mode,setMode]=React.useState('')
 const canFilter=items.length>1&&!!impact?.regression
 const visible=items.filter(x=>!canFilter||!mode||(mode==='regression'?x.regression||info[x.caseId]?.regression:x.status!=='ready'))
 const ids=[...new Set(items.map(i=>i.caseId).filter(id=>cases.has(id)))]
 const subset=scope&&!g?new Map(ids.map(id=>[id,cases.get(id)])):cases
 const basis=[...new Set([...(impact?.paths||[]),...(impact?.ids||[])])]
 return <div className="tc-impact" id="impact" tabIndex={-1}>
  <div className="tc-line"><h3>Impact and retesting</h3>{!filter&&!g&&!scope&&<small>Entire project</small>}
   {ids.length>1&&ids.length!==subset.size&&<button type="button" onClick={()=>onPick(ids,'Affected cases')}>View {ids.length} affected cases →</button>}
  </div>
  {!g&&!filter&&options.length>0&&<label className="tc-line tc-scope">Retest scope
   <select aria-label="Impact scope" value={selected} onChange={e=>{setMode('');setSelected(e.target.value)}}>
    <option value="">Changes since the last index and pending results</option>
    {working&&<option value="~working">Working changes</option>}
    {changes.map(x=><option key={x.id} value={x.id}>{x.id} · {x.title}</option>)}
   </select>
  </label>}
  {selected&&scope&&<small className="tc-scope-name">{scope.title} · Retest only</small>}
  {(subset.size>0||(!scope&&!filter&&rows.some(isCoverageGap)))&&<CaseSummary cases={subset} info={info} onPick={onPick} rows={scope||filter?[]:rows}/>}
  <RegressionPanel key={g?.id||filter?.id||selected} m={m} impact={impact} compare={!g&&!filter&&(!scope||selected==='~working')}/>
  {!!items.length&&<div className="tc-line rp-filter"><h4>Retesting priorities</h4>
   {canFilter&&<select aria-label="Filter retest cases" value={mode} onChange={e=>setMode(e.target.value)}>
    <option value="">All suggested tests</option><option value="regression">Regressions only</option><option value="attention">Needs attention</option>
   </select>}
  </div>}
  {!!items.length&&!visible.length&&<p role="status">No cases match this filter.</p>}
  {!items.length&&<p className="tc-muted">{(!cases.size&&!scope)?'No cases mapped. Retest impact is unknown. Link tests to features or code to trace changes.':filter?'No recommended retests mapped to this feature.':scope?'No test cases linked to this change yet.':'No retests recommended for the detected changes.'}</p>}
  {visible.map(item=>{
   const {caseId,reason}=item
   const test=cases.get(caseId)
   return <div className="tc-item" key={caseId}>
    <div><small>{[item.priority&&'#'+item.priority,caseId,test&&kindName(test.kind),(item.regression||info[caseId]?.regression)&&'Regression'].filter(Boolean).join(' · ')}</small>
     <strong>{test?.name||caseId}</strong>
     <p>{diagnostic(reason)}</p>
     {test?.testCommand&&<code>{test.testCommand}</code>}
     <TargetEvidence row={item}/>
    </div>
    {test&&<div className="tc-action"><span className="tc-state" data-attention={caution(info[caseId]?.status)}>{statusLabel(info[caseId]?.status)||'Unknown'}</span><button type="button" data-case-id={caseId} aria-label={'View details for '+caseId} onClick={()=>onPick([caseId],caseId)}>View case →</button></div>}
   </div>
  })}
  {basis.length>0&&<details><summary>Trace sources</summary><code>{basis.join(' · ')}</code></details>}
  <Notes items={impact?.limits}/>
 </div>
}

function Gate({features,selection}){
 return <div className="tc-gate" id="readiness" tabIndex={-1}>
  <div className="tc-line"><h3>Feature readiness</h3></div>
  {selection&&<small>{selection}</small>}
  {!features.length&&<p className="tc-muted">No features in this selection.</p>}
  {features.map(f=>{
   const gate=f.readiness
   const first=gate?.before?.[0]||gate?.after?.[0]
   return <div key={f.id} data-gate-feature={f.id}>
    <div className="tc-line"><b>{f.name||f.id}</b><span className="tc-state" data-good={!!gate?.done}>{!gate?'Not assessed':gate.done?'Requirements met':gate.ready?'Incomplete':'Not ready'}</span></div>
    {first&&!gate.done&&<p className="tc-muted">First blocker · {diagnostic(first)}</p>}
    {gate&&!gate.done&&<details><summary>Reasons and blockers</summary>
     {!!gate.before?.length&&<><b>Prerequisites</b><Notes items={gate.before}/></>}
     {!!gate.after?.length&&<><b>Completion</b><Notes items={gate.after}/></>}
    </details>}
   </div>
  })}
 </div>
}

function Matrix({needs,rows,features,cases,onPick,g}){
 const [feature,setFeature]=useViewState('tc_feature',features.map(f=>f.id))
 const [page,setPage]=useViewState('tc_page')
 const statuses=[...new Set(rows.map(r=>r.status))]
 const [selected,setStatus]=useViewState('tc_status',[...statuses.map(statusKey),'gaps'])
 const status=selected==='gaps'?'gaps':statuses.find(s=>statusKey(s)===selected)||''
 const [mode,setMode]=useViewState('tc_view',['detail'])
 const [kind,setKind]=useViewState('tc_kind',rows.filter(r=>r.featureId===feature).map(r=>r.kind))
 const slice=matrixPage(features,rows,feature,status,page)
 const target=row=>feature===row.featureId&&kind===row.kind?'true':undefined
 const kinds=[...new Set(slice.rows.map(r=>r.kind))]
 const state=row=><span className="tc-state" data-good={row.status==='Lulus'} data-attention={caution(row.status)}>{statusLabel(row.status)}</span>
 function action(row){
  const ids=row.caseIds.filter(id=>cases.has(id))
  return <>{!!ids.length&&<button type="button" onClick={()=>onPick(ids,row.featureId+' · '+kindName(row.kind))} aria-label={'View cases for '+row.featureId+' · '+kindName(row.kind)}>{ids.length} {ids.length===1?'case':'cases'} →</button>}
   {!ids.length&&'—'}{g&&row.caseIds.length>ids.length&&<small>{row.caseIds.length} for this feature</small>}</>
 }
 const notes=row=><Notes items={row.gaps} authored={needs?.find(n=>n.kind===row.kind&&n.featureId===row.featureId)?.reason}/>
 const visible=slice.rows
 const selection=[feature&&named(features,feature),feature&&kind&&kindName(kind),status==='gaps'?'Coverage gaps':status&&statusLabel(status)].filter(Boolean).join(' · ')
 function clear(){setPage('');setFeature('');setStatus('');setKind('')}
 return <><div id="matrix" tabIndex={-1} className="tc-matrix">
  <div className="tc-line"><h3>Feature coverage</h3>
   {!!rows.length&&<div className="tc-options">
   {features.length>1&&<select value={feature} aria-label="Filter feature coverage" onChange={e=>{setPage('');setKind('');setFeature(e.target.value)}}>
    <option value="">All features</option>{features.map(f=><option key={f.id} value={f.id}>{f.name||f.id}</option>)}
   </select>}
   <select aria-label="Filter by test status" value={selected} onChange={e=>{setPage('');setKind('');setStatus(e.target.value)}}>
    <option value="">All statuses</option>{(rows.some(isCoverageGap)||status==='gaps')&&<option value="gaps">Coverage gaps</option>}{statuses.map(x=><option key={x} value={statusKey(x)}>{statusLabel(x)}</option>)}
   </select>
   <button type="button" onClick={()=>setMode(mode?'':'detail')}>{mode?'Compact matrix':'Detailed table'}</button>
   {(status||feature)&&<button type="button" onClick={clear}>Clear filters</button>}
   </div>}
  </div>
  {!!rows.length&&<small className="tc-muted">Filters apply to coverage and readiness{selection?' · '+selection:''}</small>}
  {slice.pages>1&&<div className="tc-line tc-paging">
   <button type="button" disabled={slice.page===1} onClick={()=>setPage(String(slice.page-1))}>Previous features</button>
   <span role="status">Page {slice.page} of {slice.pages} · {slice.total} features</span>
   <button type="button" disabled={slice.page===slice.pages} onClick={()=>setPage(String(slice.page+1))}>Next features</button>
  </div>}
  {g&&rows.length>0&&<p className="tc-muted">Status and readiness cover all related features. Case details are limited to this change.</p>}
  {!visible.length?<p className="tc-muted">{status?'No results for these filters.':'No features or test types mapped yet. Link a feature to a case or declare its testing needs.'}</p>:mode?
   <table><thead><tr><th>Feature</th><th>Test type</th><th>Status and requirements</th><th>Cases</th></tr></thead>
   <tbody>{visible.map(row=><tr key={JSON.stringify([row.featureId,row.kind])} data-feature-id={row.featureId} data-kind={row.kind} aria-current={target(row)}>
     <th scope="row">{named(features,row.featureId)}<small>{row.featureId}</small></th>
     <td>{kindName(row.kind)}{row.required&&<small>Required</small>}</td>
     <td>{state(row)}{notes(row)}</td><td>{action(row)}</td>
   </tr>)}</tbody></table>:
   <div className="tc-compact" data-wide={kinds.length>5} style={{'--kinds':kinds.length}}>
    <div className="tc-columns" aria-hidden="true"><span>Feature</span>{kinds.map(k=><span key={k}>{kindName(k)}</span>)}</div>
    {slice.groups.map(({feature:f,items})=><section className="tc-feature" data-feature-id={f.id} key={f.id}>
     <div><b>{f.name||f.id}</b><small>{f.id}</small></div>
     {kinds.map(k=>{
      const row=items.find(x=>x.kind===k)
      return row?<div key={k} data-kind={k} aria-current={target(row)}><small className="tc-type">{kindName(k)}</small>
       <div className="tc-cell">{state(row)}{row.required&&<small>Required</small>}
        {!!row.caseIds.length&&action(row)}</div>
       {!!row.gaps?.length&&<details><summary aria-label={'Details for '+f.id+' · '+kindName(k)}>Details</summary>{notes(row)}</details>}
      </div>:<div key={k} className="tc-empty">—</div>
     })}
    </section>)}
   </div>}
 </div>
 <Gate features={slice.features} selection={selection}/></>
}

const originLabel=origin=>origin.split('+').map(x=>({metadata:'Metadata',repository:'Repository',jest:'Jest'})[x]||x).join(' · ')
function Files({files,cases,onPick,limits,reports,g,discovery,runs}){
 const [term,setTerm]=useViewState('tc_file')
 const [only,setOnly]=useViewState('tc_unmapped',['1'])
 const expanded=React.useRef(!!only||!!term||location.hash==='#inventory')
 const visible=files.filter(x=>!g||x.caseIds.some(id=>cases.has(id)))
 const unavailable=!discovery||discovery.state==='unavailable'
 const status=unavailable?'Discovery unavailable':discovery.state==='partial'?'Partial discovery':''
 const unmapped=visible.filter(f=>!f.caseIds.length).length
 const rows=visible.filter(x=>!only||!x.caseIds.length).filter(x=>[x.path,...x.caseIds.filter(id=>cases.has(id))].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 return <details className="tc-inventory" id="inventory" tabIndex={-1} open={expanded.current}>
  <summary>Test file inventory · {unavailable&&!visible.length?status:[visible.length,status].filter(x=>x!=='').join(' · ')}</summary>
  <p className="tc-muted">{visible.length>0&&<>{visible.length} files · {unmapped} unmapped · </>}{cases.size} registered cases · {runs} recorded runs</p>
  {!g&&discovery?.declarations!=null&&<p>Estimated node:test declarations · {discovery.declarations} across {discovery.inspected} files. Static count only. Dynamic or aliased tests may be missed.</p>}
  {!g&&discovery?.scriptTests?.inspected>0&&<p>JS/TS sample · {discovery.scriptTests.declarations} declaration patterns in {discovery.scriptTests.inspected} files, including {discovery.scriptTests.parameterized} parameterized templates. {discovery.scriptTests.staticRows} literal rows · {discovery.scriptTests.dynamicTables} tables of unknown size. Static signals may overlap node:test. No execution inferred.</p>}
  {!g&&!!discovery?.skipped&&<p>{discovery.skipped} files skipped during declaration counting due to read or size limits.</p>}
  {discovery?.canOptIn&&<p>Open Studio with <code>--discover-tests</code> to {unavailable?'scan this legacy project and ':''}estimate node:test declarations without running tests.</p>}
  {!g&&reports.filter(x=>x.tool==='jest').map((r,i)=><div key={i} className="tc-item">
   <div><b>Jest · {stateLabels[r.state]}</b><code>{r.path}</code><small>{[r.revision,diagnostic(r.reason)].filter(Boolean).join(' · ')}</small></div>
  </div>)}
  {(only||visible.some(x=>!x.caseIds.length))&&<label className="tc-unmapped"><input type="checkbox" checked={!!only} onChange={e=>setOnly(e.target.checked?'1':'')}/>Unmapped only</label>}
  {visible.length>0&&<input type="search" value={term} onChange={e=>setTerm(e.target.value)} aria-label="Search test files" placeholder="Search by file path or case ID…"/>}
  {!rows.length&&<p>{term||only?'No matching results.':'The available mappings do not establish whether tests exist. Register test files or import a test report.'}</p>}
  {rows.map((f,i)=>{
   const ids=f.caseIds.filter(id=>cases.has(id))
   return <div className="tc-item" key={i}>
    <div><code>{f.path}</code><small>{[f.found===true?'Found':f.found===false?'Not found':'Unconfirmed',originLabel(f.origin),!ids.length&&'Unmapped'].filter(Boolean).join(' · ')}</small></div>
    {!!ids.length&&<button type="button" onClick={()=>onPick(ids,f.path)}>{ids.length} {ids.length===1?'case':'cases'} →</button>}
   </div>
  })}
  <Notes items={discovery?.canOptIn&&unavailable?limits.filter(x=>!x.startsWith("Pemindaian otomatis memerlukan")):limits}/>
 </details>
}

function Reports({m,reports}){
 const listed=reports.filter(x=>x.tool!=='jest')
 return <div className="tc-reports" id="reports" tabIndex={-1}>
  <h3>Code coverage</h3>
  {!listed.length&&<p className="tc-muted">No code coverage reports yet. Attach a report for the current code revision.</p>}
  {listed.map((r,i)=><div key={i} data-report-state={r.state}>
   <div className="tc-line"><b>{[r.tool==='istanbul'?'Istanbul':r.tool,r.revision,r.platformId&&named(m.targets,r.platformId),r.device,r.environment].filter(Boolean).join(' · ')}</b>
    <span className="tc-state" data-good={r.state==='current'}>{stateLabels[r.state]||r.state}</span>
   </div>
   <code>{r.path}</code>
   {r.reason&&<p>{diagnostic(r.reason)}</p>}
   {r.state==='current'&&<div className="tc-metrics">{r.metrics.map(metric=><div key={metric.name}>
    <span>{{lines:'Lines',functions:'Functions',branches:'Branches',statements:'Statements'}[metric.name]||metric.name}</span>
    <b>{Number.isFinite(metric.pct)?numbers.format(metric.pct)+'%':'Not measured'}</b>
    {Number.isFinite(metric.total)&&Number.isFinite(metric.covered)&&<small>{metric.covered} of {metric.total}</small>}
   </div>)}</div>}
  </div>)}
 </div>
}

export function TestingCoverage({m,g,filter,onPick}){
 const data=m.content.testing
 if(!data)return <div className="testing-coverage"><h2>Coverage unavailable</h2><div id="impact" tabIndex={-1}>Link cases and test results to trace retest impact.</div></div>
 const scoped=g||filter
 const impact=g?g.testImpact:filter?scopedRetests(m,filter):data.impact
 const info=data.caseInfo||{}
 const cases=new Map((m.cases||[]).map(c=>[c.id,c]))
 const runCount=m.runs?.filter(r=>cases.has(r.caseId)).length||0
 if(filter?.kind==='screen')return <div className="testing-coverage">
  <h2>Testing and coverage</h2>
  <p>{cases.size? 'Cases linked to this screen, its actions or acceptance criteria. Results are shown by target.':'No cases mapped to this screen or its criteria.'}</p>
  <Impact {...{m,impact,cases,info,onPick,g,filter}}/>
  <Files files={data.files} discovery={data.discovery} runs={runCount} limits={data.limits} reports={data.reports} cases={cases} onPick={onPick} g={scoped}/>
  <a href="?view=Testing#coverage">View project coverage →</a>
 </div>
 const featureIds=new Set(filter?[filter.id]:[...(g?.scope.features||[]),...(impact?.featureIds||[]),...[...cases.keys()].flatMap(id=>info[id]?.featureIds||[])])
 const features=m.content.features.filter(f=>!scoped||featureIds.has(f.id))
 const rows=data.matrix.filter(x=>!scoped||featureIds.has(x.featureId))
 return <div className="testing-coverage">
  <div className="tc-line"><h2>Testing and coverage</h2>{!filter&&<small>{g?'Change '+g.id:'Entire project'}</small>}</div>
  <Impact {...{m,impact,cases,info,onPick,g,filter,rows}} changes={m.content.changePages?.items}/>
  <Matrix needs={m.testing?.needs} {...{rows,features,cases,onPick,g}}/>
  {scoped?<a className="tc-project-report" href="?view=Testing#reports">Project code coverage →</a>:<Reports m={m} reports={data.reports}/>}
  <Files files={data.files} discovery={data.discovery} runs={runCount} limits={data.limits} reports={data.reports} cases={cases} onPick={onPick} g={scoped}/>
 </div>
}
