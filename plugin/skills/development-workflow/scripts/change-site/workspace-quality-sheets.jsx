import React,{useState} from 'react'
import {Button,Details,Empty,Row,Select} from './workspace-ui.jsx'
import {label,labels,link,matches} from './workspace-route.mjs'
import {casesInScope,scopedEvidence} from './workspace-quality-scope.mjs'
import {useQuality,QualitySheet,CaseDetail,Lines,Search,qlink,plural,qualityStatus} from './workspace-quality-common.jsx'

export function Gaps({record}){
 const {data,q,scope}=useQuality(),[index,select]=useState(0)
 if(record)return <QualitySheet section="Coverage" detail={labels([record.featureId,record.kind])}
 note="These checks describe a single row of the coverage matrix." actions={<Button href={link('Product','Requirements')}>Requirements</Button>}>
 {record.gaps.map((reason,i)=><Row key={i} title={label(reason)}/>)}
 {!record.gaps.length&&<Empty>No tests mapped to this category.</Empty>}</QualitySheet>
 if(q.summary.unmappedCriteria==null)return <QualitySheet section="Coverage" detail="Acceptance coverage unavailable"
 note="Check the source records for missing or ambiguous IDs." actions={<Button href={qlink('Import & integrity')}>Check sources</Button>}>
 <Empty state={q.availability.acceptance}/></QualitySheet>
 const criteria=new Map(data.product.criteria.map(c=>[c.id,c]))
 const gaps=q.coverage.unmappedCriteriaIds.map(id=>({id,c:criteria.get(id)}))
 return <QualitySheet section="Coverage" detail={labels([plural(gaps.length,'gap'),gaps.length?index+1+'–'+Math.min(index+6,gaps.length):null,'Open a requirement to review the gap.'])}
 note="Acceptance gaps and recorded runs are counted separately." actions={<>
 {index>0&&<Button onClick={()=>select(index-6)}>Previous 6</Button>}
 {index+6<gaps.length&&<Button kind="selected" onClick={()=>select(index+6)}>Next 6</Button>}
 <Button href={qlink('Coverage',null,scope)}>Coverage</Button><Button href={qlink('Cases & evidence')}>All cases</Button></>}>
 {gaps.slice(index,index+6).map(({id,c})=><Row key={id} title={c?.text||id}
 detail={labels([id,'Test needed'])} href={link('Product','Requirements',c?.linked?c.requirementId:null)}/>)}
 {!gaps.length&&<Empty>No unmapped acceptance criteria.</Empty>}
 </QualitySheet>
}
export function FinalValidation(){
 const {q,data,scope}=useQuality()
 return <div className="gw-stack">
 <Details record={{project:data.project.title,revision:data.project.revision,...scope,validation:q.summary.status}}/>
 <h3>Required checks</h3><Lines rows={q.gates}/>
 <Row title="Cases & evidence" href={qlink('Cases & evidence',null,scope)}/>
 <Row title="Release readiness" href={link('Releases','Readiness',null,scope)}/></div>
}
export function RequiredChecks(){
 const {open,data,q,scope}=useQuality()
 const criteria=new Map(data.product.criteria.filter(c=>c.linked).map(c=>[c.id,c]))
 return <QualitySheet section="Validation" detail="Evidence is assessed separately for each target and revision."
 note="Verify each target before sign-off." actions={<>
 <Button kind="selected" href={qlink('Retest',null,{...scope,filter:'attention'})}>Review blockers</Button>
 <Button onClick={()=>open('Final validation',<FinalValidation/>)}>Final validation</Button></>}>
 {q.cases.slice(0,3).map(c=>{
  const id=c.criterionIds[0]
  return <Row key={c.id} title={(id||c.id)+'　/　'+(criteria.get(id)?.text||label(c))}
   detail={labels([c.kind,qualityStatus(c.status)])} onClick={()=>open(c.id+'　/　'+label(c),<CaseDetail id={c.id}/>)}/>
 })}
 <Row title="Missing links" detail={plural(q.summary.unmappedCriteria,'acceptance gap')} onClick={()=>open('Criteria without tests',<Gaps/>)}/>
 <Row title="Public export" detail="Review privacy and documentation before sharing." onClick={()=>open('Public export',<Details record={q.scope.sharing}/>)}/>
 <Row title="Workflow evidence" detail="Check open tasks and revision gaps." onClick={()=>open('Workflow evidence',<Lines rows={q.health.workflow?.checks}/>)}/>
 </QualitySheet>
}
export function FindTests({targets,section,apply,kind,search}){
 const {data,q,open,scope,item}=useQuality(),[query,set]=useState(search),[type,choose]=useState(kind)
 const rows=casesInScope(q,scope,item)
 const filtered=rows.filter(c=>(!type||c.kind===type)&&matches(query,c.name,c.id,c.kind))
 const features=data.features.items.filter(f=>!f.ambiguous&&rows.some(c=>c.featureIds.includes(f.id)))
 return <QualitySheet section={section} detail="Filter the current selection by target, feature or case." actions={<>
 <Button kind="selected" href={qlink(section)} onClick={()=>apply('','')}>Show all cases</Button>
 <Button onClick={()=>open('Other evidence',<Lines rows={scopedEvidence(q,scope,item)}/>)}>More evidence</Button></>}>
 {targets.map(([id,name])=>{const next={target:id,feature:scope.feature}
  return <Row key={id} title={name} current={scope.target===id} detail={plural(casesInScope(q,next,item).length,'case')} href={qlink(section,item,next)}/>})}
 {features.map(f=><Row key={f.id} title={label(f)} detail={plural(rows.filter(c=>c.featureIds.includes(f.id)).length,'case')} href={qlink(section,null,{...scope,feature:f.id})}/>)}
 <Search label="Search tests or IDs…" value={query} set={set}/>
 <Select label="Test type" value={type} options={[['','All types'],...new Set(rows.map(c=>c.kind).filter(Boolean))]} onChange={choose}/>
 <Button onClick={()=>apply(query,type)}>Apply search　·　{filtered.length}</Button>
 {query&&(!filtered.length?<Empty>No matching results</Empty>:filtered.slice(0,6).map(c=><Row key={c.id} title={label(c)} detail={c.id} onClick={()=>open(c.id+'　/　'+label(c),<CaseDetail id={c.id}/>)}/>))}
 </QualitySheet>
}
