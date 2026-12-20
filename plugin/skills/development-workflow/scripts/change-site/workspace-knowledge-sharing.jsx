import React,{useState} from 'react'
import {Button,Panel,Row,Details,Records,Empty,Pager} from './workspace-ui.jsx'
import {label,labels,link,matches} from './workspace-route.mjs'
import {recordLink,eligible,estimateSources} from './workspace-knowledge-model.mjs'
import {Subnav} from './workspace-knowledge-records.jsx'

function Selection({rows,chosen,toggle,inspect,readOnly,documents}){
 const [q,set]=useState(''),[pos,jump]=useState(0),size=12
 const filtered=rows.filter(r=>matches(q,r,r.id,r.kind))
 const start=pos>=filtered.length?0:pos
 return <div className="wk-stack">
 {rows.length>size&&<input type="search" aria-label="Find sources" placeholder="Find sources" value={q} onChange={e=>{set(e.target.value);jump(0)}}/>}
 {filtered.slice(start,start+size).map((r,i)=>{
  const selected=chosen.has(r.id),blocked=!eligible(r),doc=!blocked&&documents?.get(r.id)
  return <div className="wk-pick" key={i}>
   <input type="checkbox" aria-label={'Include '+label(r)} disabled={blocked||readOnly} checked={selected&&!blocked} onChange={()=>toggle(r.id)}/>
   <Row title={label(r)||'Unavailable source'} detail={labels([doc?.path,doc?.domain])||r.kind} onClick={()=>inspect(r)}
    note={String(start+i+1).padStart(2,'0')}/>
   <button className="gw-chip" data-included={selected&&!blocked} onClick={()=>inspect(r)}>{blocked?'Restricted':selected?'Included':'Excluded'}</button>
  </div>
 })}
 {!filtered.length&&<Empty/>}<Pager start={start} set={jump} total={filtered.length} size={size}/></div>
}

function Preview({rows,mode}){
 const value=JSON.stringify({mode,references:rows.map(r=>({id:r.id,revision:r.hash||r.revision||null}))},null,2)
 const [status,note]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(value);note('Copied IDs and revisions')}
  catch{note('Select the text to copy the plan.')}
 }
 return <div className="wk-stack"><small>Preview only　·　Document contents are excluded.</small>
 <textarea className="wk-copy" readOnly value={value} aria-label="Plan preview" onFocus={e=>e.target.select()}/>
 <Button disabled={!rows.length} onClick={copy}>Copy plan</Button><small role="status">{status}</small></div>
}

export function ExportPlan({ctx}){
 const {k,params,path,open}=ctx,d=k.exportPlan
 const mode=params.get('mode')==='Internal'?'Internal':'Public'
 const tabs=['Internal','Public','Privacy review','Exclusions','Plan preview','Library']
 const requested=params.get('section')
 const section=tabs.slice(2,5).includes(requested)?requested:mode
 const href=s=>s==='Library'?link('Knowledge'):path('Export',null,{mode:s==='Public'||s==='Internal'?s:mode,section:s})
 const [choices,set]=useState({Public:[],Internal:[]})
 const chosen=new Set(choices[mode])
 const toggle=id=>set({...choices,[mode]:chosen.has(id)?choices[mode].filter(x=>x!==id):[...choices[mode],id]})
 const selected=d.documents.filter(r=>chosen.has(r.id)&&eligible(r))
 const findings=d.documents.flatMap(r=>r.issues.map(x=>({name:x.category||'Privacy check',description:labels([r.id,x.line]),status:x.blocking?'Blocked':'Review'})))
 const inspect=r=>open('Source permissions',<><Details record={r}/><Records rows={r.issues.map(i=>({name:i.category,status:i.blocking?'Blocked':'Review'}))}/>
 {eligible(r)&&ctx.docs.has(r.id)&&<Row title="Open document" href={link('Knowledge','Reader',r.id)}/>}</>)
 return <div className="wk-stack wk-sharing"><Subnav items={tabs} active={section} href={href}/>
 <div className="wk-cols wk-tall"><Panel title={section===mode?'Local documents':section} action={<small><b className="wk-count">{selected.length}</b>　of {d.documents.length} files</small>}>
 {section==='Plan preview'?<Preview rows={selected} mode={mode}/>:section==='Exclusions'?<Records rows={d.documents.filter(r=>!selected.includes(r))} select={inspect}/>:section==='Privacy review'?<Records rows={findings} state={k.availability.exportPlan}/>:<>
 <p>Select with the checkbox. Open a row to inspect its original source.</p>
 {d.documents.length?<Selection rows={d.documents} chosen={chosen} toggle={toggle} inspect={inspect} documents={ctx.docs} readOnly={ctx.readOnly}/>:<Empty state={k.availability.exportPlan}/>}</>}
 </Panel><Panel title={mode+' selection'} css="wk-guide">
 <small><b className="wk-count">0</b>　optional approvals　/　excluded by default</small>
 <Row title="External source" detail="Excluded" onClick={()=>open('External sources',<Records rows={d.documents.filter(r=>r.external)}/>)}/>
 <Row title="Sanitized PNG" detail="Excluded" onClick={()=>open('Image review',<Records rows={d.documents.flatMap(r=>r.assets)}/>)}/>
 <Row title="External link" detail="Excluded" onClick={()=>open('External links',<Records rows={d.documents.flatMap(r=>r.links)}/>)}/>
 <Row title="Privacy findings" detail="Inspect blockers and excluded items" href={href('Privacy review')}/>
 <Row title="Review sources" detail="File provenance and private material" onClick={()=>open('Review sources',<>
  <Records rows={d.documents.map(r=>({...r,status:!eligible(r)?'Restricted':chosen.has(r.id)?'Included':'Excluded'}))} select={inspect}/>
  <Row title="Privacy review" href={href('Privacy review')}/><Row title="Review exclusions" href={href('Exclusions')}/></>)}/>
 <Button kind="selected" href={href('Plan preview')}>Review plan</Button><Button href={href('Privacy review')}>Review privacy</Button>
 </Panel></div></div>
}

export function Handoff({ctx}){
 const {params,k,data,item,path,open,go}=ctx,d=k.handoff
 const tabs=['Scope','Sources','Conflicts','Preview','Summary']
 const excluded=new Set([...d.duplicateIds,...d.unavailableIds])
 const refs=d.references.filter(r=>eligible(r)&&!excluded.has(r.id))
 const available=new Set(refs.map(r=>r.id))
 const features=data.features.items.filter(f=>f.id&&!f.ambiguous&&available.has(f.id))
 const feature=item?features.find(f=>f.id===item):features[0]
 const section=tabs.includes(params.get('section'))?params.get('section'):'Scope'
 const href=s=>path('Handoff',item,{section:s})
 const [chosen,set]=useState(()=>new Set([item||feature?.id,...(feature?.documentIds||[])].filter(id=>available.has(id))))
 function toggle(id){const next=new Set(chosen);if(chosen.has(id))next.delete(id);else next.add(id);set(next)}
 const selected=refs.filter(r=>chosen.has(r.id))
 const estimate=estimateSources(selected,data.settings.usage)
 const change=()=>open('Change scope',<Records rows={features} select={f=>go(link('Knowledge','Handoff',f.id))}/>)
 const req=feature?.requirementIds?.find(id=>available.has(id))
 const screen=feature?.screenIds?.find(id=>available.has(id))
 const decision=feature?.decisionIds?.find(id=>available.has(id))
 const current=refs.find(r=>r.id===item)
 return <div className="wk-stack wk-sharing wk-handoff"><Subnav items={tabs} active={section} href={href}/>
 <div className="wk-cols wk-tall"><Panel title={section==='Scope'?'Feature scope':section}>
 {section==='Sources'?<Selection rows={refs} chosen={chosen} toggle={toggle} readOnly={ctx.readOnly} inspect={r=>open(label(r),<Details record={r}/>)}/>:
 section==='Conflicts'?<><Row title="Duplicate references" detail={String(d.duplicateIds.length)}/><Row title="Unavailable references" detail={String(d.unavailableIds.length)}/><Records rows={d.conflictIds.filter(id=>available.has(id))}/></>:
 section==='Preview'?<Preview rows={selected} mode="Handoff"/>:section==='Summary'?<Records rows={selected}/>:<>
 <h3 className="wk-lead">{label(feature)||label(current)||(item?'Source unavailable':'Project')}</h3><p>{item&&!current?'Choose an available reference.':feature?.outcome||data.project.description}</p>
 <div className="wk-scope-rows">
 {feature&&<Row title="Feature" detail="View feature passport" href={recordLink(ctx,feature.id)}/>}
 <Row title="Requirements" detail="Inspect the relevant acceptance criteria" href={link('Product','Requirements',req)}/>
 <Row title="Design" detail={screen?'View the related screen':'Explore available assets'} href={link('Design',screen?'Preview':'Library',screen,screen?{}:{section:'Assets'})}/>
 <Row title="Architecture" detail="Trace affected objects and contracts" href={link('Architecture',null,feature?.id)}/>
 <Row title="Project memory" detail="Read the decision in its own scope" href={link('Knowledge','Project Memory',decision)}/>
 <Row title="Quality" detail="Review cases and remaining evidence" href={link('Quality','Cases & evidence',null,{feature:feature?.id})}/></div></>}
 </Panel>
 <Panel title="Current handoff　/　Guide" css="wk-guide"><h3>{labels([feature?.name,feature?.id])||label(current)||'Project'}</h3>
 <small><b className="wk-estimate">{estimate??'—'}</b>　estimated document tokens</small>
 <p><b>{selected.length}</b>　references　·　Prompt and images excluded</p>
 <Row title="Change scope" detail="Choose a different feature." onClick={change}/><Row title="Open decisions" detail={d.conflictIds.length+' conflicts'} href={href('Conflicts')}/>
 <Row title="Text budget" detail="Inspect calculation and source estimates" href={link('Settings','Utilities')}/>
 <Button kind="selected" href={href('Sources')}>Review sources</Button>
 <div className="wk-scroll"><Button href={link('Settings','Utilities')}>Usage estimates</Button><Button href={link('Knowledge','Registry',null,{section:'Integrity'})}>Source checks</Button></div>
 </Panel></div></div>
}
