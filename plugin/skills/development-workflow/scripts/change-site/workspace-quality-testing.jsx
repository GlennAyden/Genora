import React,{useState} from 'react'
import {Button,Panel,Row,Select,Details,Empty} from './workspace-ui.jsx'
import {label,labels,link,matches,unique} from './workspace-route.mjs'
import {useQuality,tests,qlink,Lines,Paged,CaseDetail,groupBy,plural,tone,display,qualityStatus} from './workspace-quality-common.jsx'
import {Coverage,Visual} from './workspace-quality-views.jsx'
import {FindTests,Gaps} from './workspace-quality-sheets.jsx'
import {matchesScope,casesInScope,hasResultScope,scopedEvidence} from './workspace-quality-scope.mjs'

function Side({retest,runtime,targets,earlier}){
 const {q,open,data,scope,item}=useQuality()
 const cases=casesInScope(q,scope,item)
 const evidence=()=>open('Other evidence',<Lines rows={scopedEvidence(q,scope,item)}/>)
 const issues=<Row title="Criteria without tests" detail={labels([plural(q.summary.unmappedCriteria,'gap'),'Open requirements'])} onClick={()=>open('Criteria without tests',<Gaps/>)}/>
 const back=<Button href={runtime?qlink('Cases & evidence',item,scope):qlink('Cases & evidence')}>{runtime?'Open cases':'Show all cases'}</Button>
 if(retest)return <Panel title="Retesting priorities">
 <Row title="Needs attention" detail="Cases with incomplete results" href={qlink('Retest',null,{...scope,filter:'attention'})}/>
 <Row title="Source comparison" detail="Baseline and tracked file changes" onClick={()=>open('Source comparison',<><Details record={q.scope.sourceScope}/><Lines rows={q.retest.paths}/></>)}/>
 <Row title="Trace impact" detail="Changes and affected tests" onClick={()=>open('Trace impact',<Lines rows={q.retest.items} select={r=>open(r.caseId,<CaseDetail id={r.caseId}/>)}/>)}/>
 <Row title="Regression plan" detail="Access, recovery and permanent tests" onClick={()=>open('Regression plan',<><Details record={q.retest.regression?.coverage}/><Lines rows={q.retest.regression?.cases} select={r=>open(r.caseId,<CaseDetail id={r.caseId}/>)}/></>)}/>
 {issues}<Row title="Change scope" detail={q.retest.source||'No impact report'} onClick={()=>open('Change scope',<Details record={q.retest}/>)}/>{back}</Panel>
 if(runtime)return <Panel title="Environment & history">
 <Paged rows={targets} size={3}>{([id,name])=>{
  const target=q.platforms.find(t=>t.id===id)
  const count=target?.total?target.total===target.passed?target.passed+' passed':target.total-target.passed+' open':'No result'
  return <Row key={id} title={name+'　/　'+count} detail={unique(q.results.filter(r=>r.platformId===id).map(r=>r.environment)).join(', ')||'Environment not recorded'} href={qlink('Runtimes',item,{feature:scope.feature,target:id})}/>
 }}</Paged>
 <Row title="Earlier runs" detail="Compare like-for-like environments" onClick={earlier}/>
 <Row title="Platform scope" detail="Inspect project dependencies" href={link('Architecture')}/>{back}</Panel>
 return <Panel title="Evidence explorer">
 <Paged size={2} rows={data.features.items.filter(f=>!f.ambiguous&&cases.some(c=>c.featureIds.includes(f.id)))}>{f=><Row title={'Feature　/　'+label(f)} key={f.id} detail={plural(cases.filter(c=>c.featureIds.includes(f.id)).length,'case')} href={qlink('Cases & evidence',null,{...scope,feature:f.id})}/>}</Paged>
 <Row title="Case history" detail="Compare executions" onClick={earlier}/>
 <Row title="Other evidence" detail="Linked records" onClick={evidence}/>
 <Row title="Regression & findings" detail="From a finding to a permanent test" onClick={()=>open('Regression & findings',<Lines rows={q.findings}/>)}/>
 {issues}{back}</Panel>
}
function Inventory({section}){
 const {data,q,p,item,open,scope,go,close}=useQuality()
 const runtime=section==='Runtimes',retest=section==='Retest',filter=p.get('filter')||''
 const [search,set]=useState('')
 const [kind,choose]=useState('')
 const platforms=new Map(data.project.targets.map(t=>[t.id,label(t)]))
 const targets=unique([...platforms.keys(),...q.results.map(r=>r.platformId)]).map(t=>[t,platforms.get(t)||t])
 const grouped=groupBy(q.results,'caseId')
 const suggestions=new Map(q.retest.items.map(s=>[s.caseId,s]))
 const regression=new Set(q.retest.regression?.cases?.filter(r=>r.regression).map(r=>r.caseId))
 const scoped=r=>matchesScope(r,scope)
 const narrowed=hasResultScope(scope)
 const earlier=()=>open('Earlier runs',<Lines rows={q.runs.filter(r=>scoped(r)&&(!item||item===r.caseId)&&(!scope.feature||q.cases.some(c=>c.id===r.caseId&&c.featureIds.includes(scope.feature))))} select={r=>open(r.id,<CaseDetail id={r.caseId} runId={r.id}/>)}/>)
 const rows=[]
 for(const c of q.cases){
  if(item&&item!==c.id||kind&&kind!==c.kind||scope.feature&&!c.featureIds.includes(scope.feature)||!matches(search,c.id,c.name,c.kind))continue
  const entries=(grouped.get(c.id)||[]).filter(scoped)
  if(narrowed&&!entries.length)continue
  const suggestion=suggestions.get(c.id)
  const attention=entries.some(r=>r.required&&r.result!=='passed')||!narrowed&&display(c.status)!=='Passed'
  if(retest){
   if(filter==='regression'&&!c.regression&&!regression.has(c.id))continue
   if(filter==='attention'&&!attention)continue
   if(!filter&&q.retest.source&&!suggestion&&!attention)continue
  }
  const reason=labels([suggestion?.reason,...suggestion?.reasons||[]])
  if(runtime&&entries.length){
   for(const r of entries)rows.push({c,r,detail:labels([c.id,platforms.get(r.platformId)||r.platformId,c.kind,r.device||'Device unknown',r.environment,r.revision]),status:qualityStatus(r.result)})
  }else rows.push({c,attention,detail:labels([c.id,...unique(entries.map(r=>platforms.get(r.platformId)||r.platformId)),c.kind,reason]),status:runtime?'No run':narrowed?unique(entries.map(r=>qualityStatus(r.result))).join(' / '):qualityStatus(c.status)})
 }
 if(retest)rows.sort((a,b)=>Number(b.attention)-Number(a.attention))
 const reset=()=>{set('');choose('');go(qlink(section))}
 const route=patch=>qlink(section,item,{...scope,...('target' in patch?{env:null,device:null,revision:null}:{}),...patch})
 const pick=(c,r)=>open(c.id+'　/　'+label(c),<CaseDetail id={c.id} selected={r}/>)
 const find=()=>open('Find tests or IDs',<FindTests {...{targets,section,kind,search}} apply={(query,type)=>{set(query);choose(type);close()}}/>)
 const filterLabel=filter==='attention'?'Needs attention':filter==='regression'?'Regressions only':'All suggestions'
 return <>
 <div className="gq-controls">{retest?<>{[['','All suggestions'],['attention','Needs attention'],['regression','Regressions only']].map(([key,name])=><Button key={key} href={route({filter:key})} aria-current={filterLabel===name?'page':undefined}>{name}</Button>)}
 <Button onClick={()=>open('Change scope',<><Details record={q.retest}/><Lines rows={q.retest.items} select={r=>open(r.caseId,<CaseDetail id={r.caseId}/>)}/></>)}>Change　⌄</Button></>:<>
 <Button aria-current={!scope.target?'page':undefined} href={route({target:null})}>All targets</Button>
 {targets.length>3?<Select label="Target" value={scope.target||''} onChange={target=>go(route({target}))} options={[['','Choose target'],...targets]}/>:
 targets.slice().sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=><Button key={id} aria-current={id===scope.target?'page':undefined} href={route({target:id})}>{name}</Button>)}
 <Button onClick={find}>{kind||'Filters'}　↓</Button></>}
 <Button onClick={reset}>Reset</Button></div>
 <div className="gq-grid gq-tall"><Panel title={section+'　/　'+plural(rows.length,runtime?'result':'case')}>
 <p>{retest?'Retest priority follows open evidence and changed scope.':runtime?'Latest results by case, platform and environment.':'Recorded tests and evidence for the selected scope.'}</p>
 {!!Object.keys(scope).length&&<small>{labels(Object.values(scope))}</small>}
 <Paged rows={rows} size={5} pageKey={JSON.stringify([p.toString(),kind,search])} state={q.availability.cases}>{({c,r,detail,status},i)=>
 <Row key={i} title={label(c)} detail={detail} onClick={()=>pick(c,r)}><span data-tone={tone(status)}>{status}</span></Row>}</Paged>
 <div className="gw-between">{runtime?<Button onClick={earlier}>Earlier runs</Button>:<Button onClick={find}>{search||'Search tests or IDs…'}</Button>}
 {retest?<Button kind="selected" onClick={()=>open('Trace impact',<Lines rows={q.retest.items} select={r=>open(r.caseId,<CaseDetail id={r.caseId}/>)}/>)}>Trace impact　↗</Button>:runtime?<Button kind="selected" onClick={()=>open('Environment matrix',<Lines rows={q.runtimes.filter(r=>scoped(r)&&(!item||item===r.caseId)&&(!scope.feature||q.cases.some(c=>c.id===r.caseId&&c.featureIds.includes(scope.feature)))).map(r=>({...r,name:labels([r.caseId,r.platformId,r.environment]),status:r.level}))}/>)}>Environment matrix</Button>:<Button kind="selected" onClick={()=>open('Other evidence',<Lines rows={scopedEvidence(q,scope,item)}/>)}>Other evidence</Button>}</div>
 </Panel><Side {...{runtime,retest,targets,earlier}}/></div></>
}
export function Testing({section}){
 const {scope}=useQuality()
 return <div className="gq-stack">
 <div className="gq-controls" role="navigation" aria-label="Testing sections">{tests.map(t=><Button key={t} href={qlink(t,null,scope)} aria-current={t===section?'page':undefined}>{t}</Button>)}</div>
 {section==='Visual'?<Visual/>:section==='Coverage'?<Coverage/>:<Inventory section={section} key={section}/>}</div>
}
