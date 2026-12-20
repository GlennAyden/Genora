import React from 'react'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'
import {Button,Empty} from './workspace-ui.jsx'

const join=items=>items.filter(Boolean).join(' · ')
const target=t=>join([t?.name||t?.platformId,t?.device,t?.environment,t?.build,t?.revision])
const ids=refs=>refs.map(r=>r.id).join(', ')
const riskAt=(page,id)=>page.risks.find(r=>r.id===id)
const evidenceNames={R1:'Contract evidence',R2:'Feature evidence',R3:'Access evidence',R4:'Timing evidence',R5:'Source gap'}

export function panelTitle(page,{kind,id}){
 const risk=riskAt(page,id)
 const finding=page.findings.find(f=>f.id===id)
 const names={guide:'Flow guide',risk:risk?.category,affected:'Affected features',
  evidence:page.example&&evidenceNames[id]||'Risk evidence',api:'API impact',quality:'Quality Retest',
  finding:finding?.title||finding?.id,repair:'Review correction',retest:'Retest scope'}
 return names[kind]||'Record unavailable'
}

function Card({title,children}){
 return <div className="gdir-card"><h3>{title}</h3>{children}</div>
}

export function Issues({rows}){
 return rows.map((issue,i)=><p className="gdir-warning" key={i}>
 {join([issue.reason,ids(issue.refs||[])])}</p>)
}

function Guide(){
 const {light,toggleTheme}=useDevelopment()
 return <>
 <Card title="Watch"><p>A recorded dependency may need attention. Review its source, affected features and mitigation.</p></Card>
 <Card title="Unknown"><p>Check the missing source or measurement before estimating impact.</p></Card>
 <Card title="Finding"><p>Inspect the recorded observation separately. Review the correction and look for a matching retest.</p></Card>
 <Card title="Controls">
 <p>From the overview, press 1–9 to inspect a row, G for this guide or T for retest scope. Escape goes back one step. Map returns to the original view.</p>
 <div><Button onClick={()=>toggleTheme()}>{light?'Dark':'Light'}</Button></div>
 </Card></>
}

function Source({intent,title,preview}){
 const {demo}=useDevelopment()
 const href=intentURL(intent,demo)
 if(!href)return <small>{title} · {intent?.reason||'No verified link'}</small>
 if(intent.area==='development')return <Button href={href}>{title}</Button>
 if(demo)return preview?<Button onClick={preview}>{title}</Button>:<small>{title} · Simulation reference</small>
 return <Button href={href} target="_blank" rel="noopener" aria-label={title+' in a new tab'}>{title} ↗</Button>
}

function Proof({proof}){
 return proof?<p>{join([proof.ref?.id,proof.runId,proof.result,proof.validity,proof.at])}
 <small>{target(proof.target)}</small>{proof.reason&&<small>{proof.reason}</small>}</p>:
 <p>No matching evidence is available.</p>
}

function ImpactChain({chains}){
 return chains.map(c=><Card key={c.root.id} title={join([c.root.id,c.versions.join(' / ')])}>
 {c.compatibility&&<p>{c.compatibility}</p>}
 {c.features.map(f=><p key={f.id} data-consumer={f.id}>
 <strong>{join([f.id,f.title])}</strong>
 <small>{join([f.direct?'Direct':'Indirect',f.via&&'via '+f.via,f.confirmed?'Mapped':'Candidate · needs verification'])}</small>
 </p>)}
 {c.paths.map((path,i)=><small key={i}>{path.map(r=>r.id).join(' → ')}</small>)}
 </Card>)
}

function RiskDetail({page,pane,show,risk:r}){
 const {data}=useDevelopment()
 const {kind,id}=pane
 const example=page.example
 const evidence=kind==='evidence'
 const chains=page.impact.filter(c=>r.impactIds.includes(c.root.id))
 const shared=chains.filter(c=>c.features.length>1)
 const api=chains.find(c=>c.root.kind==='api')
 const affected=kind==='affected'||example&&id==='R2'
 if(kind==='api')return api?<ImpactChain chains={[api]}/>:<Empty>API source unavailable.</Empty>
 const checks=page.retest.filter(t=>r.caseIds.includes(t.caseId))
 const sources=data.impactAnalysis.nodes.filter(n=>r.impactIds.includes(n.id))
 return <>
 <Card title={join([r.ref?.id,r.assessment,r.severity,r.targets.map(target).join(' + ')])}>
 <p>{r.reason||r.summary}</p>
 <small>{r.source.length?'Sources · '+ids(r.source):'No confirmed source'}</small>
 </Card>
 {affected&&<ImpactChain chains={shared}/>}
 {evidence?<><Card title="Source records">
 {sources.map(n=><p key={n.id}>{join([n.id,n.label,n.status])}<small>{join([n.confidence,n.summary])}</small></p>)}
 {!sources.length&&<p>No linked objects are available.</p>}
 <div className="gdir-actions">
 {api&&<Source intent={api.destination} title="API impact" preview={()=>show('api',id)}/>}
 {r.links.filter(l=>(!api||l.destination?.params?.item!==api.destination?.params?.item)&&
  !(l.destination?.page==='Quality'&&!page.actions.retest)).map((l,i)=>
  <Source intent={l.destination} title={l.title} key={i}/>)}
 </div></Card>
 {checks.map((t,i)=><Card key={i} title={join([t.caseId,t.title,target(t.target)])}><Proof proof={t.last}/></Card>)}
 </>:<>
 {r.mitigation.map((m,i)=><Card key={i} title={join(['Mitigation',m.state])}>
 <p>{m.action}</p>
 {!!m.tasks.length&&<div className="gdir-actions">{m.tasks.map(t=>
  <Source key={t.id} intent={t.destination} title={join([t.id,t.title])}/>)}</div>}
 </Card>)}
 {!r.mitigation.length&&<p>No mitigation is recorded.</p>}
 <div className="gdir-actions">
 {!affected&&!!shared.length&&(example&&id==='R1'&&riskAt(page,'R2')?
  <Button onClick={()=>show('risk','R2')}>Two features</Button>:<Button onClick={()=>show('affected',id)}>Show affected</Button>)}
 <Button kind="primary" onClick={()=>show('evidence',id)}>{example&&id==='R5'?'Check sources':'View evidence'}</Button>
 </div>
 </>}
 <Issues rows={r.limits}/>
 </>
}

function Finding({finding:f,show,repair}){
 const {pageData:page}=useDevelopment()
 return <>
 <Card title={join(['Finding',f.id,f.state,f.severity])}>
 {f.summary&&<p>{f.summary}</p>}
 {f.observed&&<p>Observed · {f.observed}</p>}
 {f.expected&&<p>Expected · {f.expected}</p>}
 <small>{join([f.platformId,...f.caseIds,...f.taskIds])}</small>
 </Card>
 {repair&&<Card title="Recorded correction"><p>{f.repair}</p>
 <p>Verify the affected versions and targets before treating this finding as resolved.</p></Card>}
 {f.proofs.map((p,i)=><Card key={i} title="Evidence"><Proof proof={p}/></Card>)}
 <Issues rows={f.limits}/>
 <div className="gdir-actions">
 {f.repair&&!repair&&<Button onClick={()=>show('repair',f.id)}>Review correction</Button>}
 {f.destination&&<Source intent={f.destination} title="Inspect finding"/>}
 <Source intent={page.actions.retest} title="Quality Retest" preview={()=>show('quality')}/>
 </div></>
}

function RetestScope({page,show,quality}){
 const {demo}=useDevelopment()
 return <>
 <p>{quality&&demo?'Simulation · Quality preview. ':''}Review the proposed checks here. No tests are run and no tasks are changed.</p>
 {!quality&&<div className="gdir-actions">
 <Source intent={page.actions.retest} title="Quality Retest" preview={()=>show('quality')}/>
 </div>}
 {!page.retest.length&&<Empty>No mapped retest cases are available.</Empty>}
 {page.retest.map((item,i)=><div className="gdir-card" key={i} data-case={item.caseId}
  data-target={target(item.target)} data-risks={item.riskIds.join(' ')}>
 <h3>{join([item.caseId,item.title,target(item.target)||'Target unknown'])}</h3>
 <div className="gdir-actions">
 {item.riskIds.map(id=>{
  const risk=riskAt(page,id)
  return risk?<Button key={id} onClick={()=>show('risk',id)}>{join([risk.ref?.id,risk.category])}</Button>:null
 })}
 {item.findingIds.map(id=><Button key={id} onClick={()=>show('finding',id)}>{id}</Button>)}
 </div>
 {item.reason.map((s,j)=><p key={j}>{s}</p>)}
 {!!item.taskIds.length&&<small>Tasks · {item.taskIds.join(', ')}</small>}
 {item.last?<Proof proof={item.last}/>:<small>No matching evidence is available.</small>}
 {!demo&&item.destination&&<div><Source intent={item.destination} title={'View '+item.caseId}/></div>}
 </div>)}
 <Issues rows={page.gaps}/>
 </>
}

export function RiskPanel({page,pane,show}){
 const {kind,id}=pane
 const risk=riskAt(page,id)
 const finding=page.findings.find(f=>f.id===id)
 const body=kind==='guide'?<Guide/>:kind==='retest'||kind==='quality'?
  <RetestScope page={page} quality={kind==='quality'} show={show}/>:
  kind==='finding'||kind==='repair'?finding&&<Finding finding={finding} repair={kind==='repair'} show={show}/>:
  risk&&<RiskDetail page={page} risk={risk} pane={pane} show={show}/>
 return <div className="gdir-panel">{body||<Empty>This record is no longer available.</Empty>}</div>
}
