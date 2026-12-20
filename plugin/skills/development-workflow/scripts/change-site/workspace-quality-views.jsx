import React,{useState} from 'react'
import {Button,Row,Panel,Details,Empty,Select} from './workspace-ui.jsx'
import {label,labels,link,unique,matches,safeMedia} from './workspace-route.mjs'
import {useQuality,qlink,Lines,CaseDetail,Search,groupBy,plural,tone,display} from './workspace-quality-common.jsx'
import {Gaps} from './workspace-quality-sheets.jsx'

export function Coverage(){
 const {q,data,scope,open}=useQuality(),[search,set]=useState(''),[limit,more]=useState(30)
 const matrix=q.coverage.matrix
 const features=new Map(data.features.items.map(f=>[f.id,label(f)]))
 const groups=groupBy(matrix,'featureId')
 const kinds=unique(matrix.map(m=>m.kind))
 const ids=unique([...features.keys(),...groups.keys()]).filter(id=>(!scope.feature||scope.feature===id)&&matches(search,features.get(id),id,...(groups.get(id)||[]).flatMap(r=>r.caseIds)))
 const cases=new Map(q.cases.map(c=>[c.id,c]))
 function cell(group,kind){
  const record=group.find(m=>m.kind===kind)
  const gaps=record?.gaps||[]
  const status=gaps.length?plural(gaps.length,'gap'):record?.status?display(record.status):'—'
  const inspect=()=>record?.gap&&!record.caseIds.length?open('Matrix gaps',<Gaps record={record}/>):open(kind,<>{!record?<Empty>No test mapped to this category.</Empty>:<>
   <Details record={record}/><Lines rows={record.caseIds.map(id=>cases.get(id)||{id})} select={c=>open(label(c),<CaseDetail id={c.id}/>)}/>
   {record.gap&&<Row title="Acceptance criteria" href={link('Product','Requirements')}/>}</>}</>)
  return <td key={kind}><button onClick={inspect} data-tone={tone(status)}>{status}</button></td>
 }
 return <><Panel title="Coverage by feature" action={<div className="gw-bar"><Search label="Search tests or IDs…" value={search} set={set}/><Button href={qlink('Cases & evidence')}>All cases</Button></div>}>
 {ids.length&&kinds.length?<div className="gq-table" tabIndex={0}><table><thead><tr><th>Feature</th>{kinds.map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>
 {ids.slice(0,limit).map(id=><tr key={id}><th><a href={link('Features','Passport',id)}>{features.get(id)||id}　›</a></th>{kinds.map(k=>cell(groups.get(id)||[],k))}</tr>)}
 </tbody></table>{ids.length>limit&&<Button onClick={()=>more(limit+30)}>Show more</Button>}</div>:<Empty state={q.availability.coverage}/>}
 <small>—　No test mapped to this category. Select a gap to see the acceptance criteria.</small></Panel>
 <Panel title="Evidence and readiness">
 <div className="gq-controls"><Row title={plural(q.summary.total,'recorded case')} detail="Open cases and evidence" href={qlink('Cases & evidence')}/>
 <Row title={plural(q.summary.unmappedCriteria,'acceptance gap')} detail={q.summary.gaps==null?'Coverage matrix unavailable':plural(q.summary.gaps,'matrix row')+' with gaps'} onClick={()=>open('Criteria without tests',<Gaps/>)}/>
 <Row title="Code coverage & test inventory" detail={q.coverage.code?'Review source reports':'No current report'} href="?view=Testing#inventory"/></div>
 <div className="gw-between"><Button onClick={()=>open('How counts work',<><Details record={q.summary}/><Lines rows={q.coverage.limits}/></>)}>How counts work</Button>
 <Button kind="selected" href="?view=Testing#readiness">Feature readiness</Button></div></Panel></>
}
function Shot({src}){
 return safeMedia(src)?<img alt="" className="gw-photo" src={src}/>:<Empty>Image unavailable</Empty>
}
export function Visual(){
 const {q,data,open,item,p,go}=useQuality()
 const screens=data.design.screens.filter(s=>s.id&&!s.ambiguous)
 const screen=item?screens.find(s=>s.id===item):screens[0]
 if(!screen)return <Empty>{data.design.hasUI===false?'Visual comparison does not apply to this project.':'Screen unavailable'}</Empty>
 const variants=q.visual.filter(v=>v.screenId===screen.id)
 const requested=p.get('variant')
 const index=requested?variants.findIndex(v=>v.viewId===requested):Number(p.get('index')||0)
 const v=variants[index]
 const compare={device:v?.device,state:v?.state,variant:v?.viewId}
 const details=link('Design','Preview',screen.id,compare)
 const image=(title,src)=><button onClick={()=>open(title,<Shot src={src}/>)}><h3>{title}</h3><Shot src={src}/></button>
 const report=v?.comparison
 return <><div className="gq-controls">
 {screens.length>7?<Select label="Screen" options={screens.map(s=>[s.id,label(s)])} value={screen.id} onChange={id=>go(qlink('Visual',id))}/>:screens.map(s=><Button key={s.id} href={qlink('Visual',s.id)} aria-current={s.id===screen.id?'page':undefined}>{label(s)}</Button>)}</div>
 <Panel title={'Visual evidence　/　'+label(screen)} action={variants.length>1&&<Select label="Variant" value={String(index)} options={variants.map((t,i)=>[String(i),labels([t.device,t.state,t.orientation,t.theme,t.viewId])||String(i+1)])} onChange={index=>go(qlink('Visual',screen.id,{index}))}/>}>
 <p>{labels([v?.device,v?.state,v?.design&&!v?.actual?'Reference only':v?.actual&&!v?.design?'Capture only':null,report?.verified?'Verified difference report':report?.reason||'No verified difference report'])}</p>
 <div className="gq-pair">{image('Design reference',v?.design)}{image('Implementation capture',v?.actual)}</div></Panel>
 <div className="gq-controls">
 <Row title="Difference area" detail={report?.verified&&report.percent!=null?report.percent+'%':'Inspect originals'} onClick={()=>open('Difference area',<><Shot src={v?.diff}/><Details record={report}/></>)}/>
 <Row title="Screen tests" detail="Check evidence and linked test cases" onClick={()=>open('Screen tests',<Lines rows={q.cases.filter(c=>c.targetId===screen.id||c.relatedIds.includes(screen.id))} select={c=>open(label(c),<CaseDetail id={c.id}/>)}/>)}/>
 <Row title="Screen details" detail="View device, state and design reference" href={details}/></div>
 <div className="gw-between"><Button onClick={()=>open('Wide preview',<><Shot src={v?.design}/><Shot src={v?.actual}/></>)}>Wide preview</Button><Button kind="selected" href={link('Design','Compare',screen.id,compare)}>Open Compare　↗</Button></div></>
}
