import React,{useState} from 'react'
import {link,label,labels} from './workspace-route.mjs'
import {useWorkspace,Panel,Button,Row,Empty,Records} from './workspace-ui.jsx'
import {initial,route} from './workspace-features-model.mjs'

const integrity=link('Quality','Import & integrity')
const modes={
 'Source evidence':'Confirm the owner and permissions before accepting the link.',
 Shortlisted:'The proposal is ready for a manual mapping review.',
 Rejected:'The route is set aside. No link is created.',
 Pending:'Restore this proposal to the queue for review.'
}
function uniqueRecord(source,id){
 const matches=source.filter(r=>r.id===id)
 return matches.length===1&&!matches[0].ambiguous?matches[0]:null
}
export function Suggestions({ctx}){
 const {data,open,close}=useWorkspace(),proposals=data.features.suggestions
 const [chosen,pick]=useState(0),[history,set]=useState([])
 const entry=proposals[chosen]
 const latest=history.filter(r=>r.index===chosen).at(-1)?.action||'Pending'
 if(!entry)return <Panel title="Mapping proposal"><Empty>No candidates</Empty>
 <Row title="All features" href={ctx.path()}/><Row title="Verify source records" href={integrity}/></Panel>
 const requirements=entry.requirements.map(id=>uniqueRecord(data.product.requirements,id))
 const owners=[...new Set(requirements.filter(r=>r?.linked).map(r=>r.featureId))]
 const target=owners.length===1?ctx.byId.get(owners[0]):null
 const ownerLink=target?ctx.path('Passport',target.id):ctx.path()
 const references=(title,ids,source,href)=>open(title,<div className="wf-picker">{ids.length?ids.map(id=>{
  const record=uniqueRecord(source,id)
  return <Row key={id} title={id} detail={record?record.text||label(record):'No unique record'} href={record?href(id):null}/>
 }):<Empty/>}<Button onClick={close}>Cancel</Button></div>)
 const routes=()=>references('Route and ownership',entry.screens,data.design.screens,id=>link('Design','Specification',id))
 const reqs=()=>references('Requirements',entry.requirements,data.product.requirements,id=>link('Product','Requirements',id))
 const ops=()=>references('Operations and data',entry.operations,data.architecture.nodes,id=>link('Architecture','Backend',id))
 const copy=()=>open('Copy proposal',<div className="wf-picker"><textarea rows={9} readOnly aria-label="Proposal text" onFocus={e=>e.target.select()} value={JSON.stringify({...entry,status:'Unconfirmed'},null,2)}/><Button onClick={close}>Cancel</Button></div>)
 const preview=(action='Source evidence')=>{
  const evidence=action==='Source evidence'
  function confirm(){set(rows=>[...rows,{index:chosen,action}]);close()}
  open(action,<div className="wf-candidate">
   <small className="wf-eyebrow">Suggested mappings　/　Preview</small>
   <p>{modes[action]}</p>
   {[['Route',entry.key,routes],['Candidate',target?labels([target.id,label(target)]):'No unique requirement owner',ownerLink],
    ['Access','Check authentication and ownership',link('Product','Users & Roles')],
    ['Related work',labels(entry.requirements)||'No linked requirements',reqs]].map(([title,detail,action])=>{
     const T=typeof action==='string'?'a':'button'
     return <T key={title} {...(T==='a'?{href:action}:{onClick:action})}><span>{title}</span>{detail}<span>›</span></T>
    })}
   <small>Preview only · confirmed feature records remain unchanged.</small>
   <b className="wf-eyebrow">Actions</b>
   <div className="wf-footer">{evidence?<><Button kind="primary" onClick={close}>Review proposal　↗</Button><Button href={integrity}>Import checks　↗</Button></>:
    <><Button kind="primary" onClick={confirm}>Confirm</Button><Button onClick={close}>Cancel</Button><Button onClick={()=>preview()}>View proposal　↗</Button></>}</div>
  </div>)
 }
 const noCandidates=()=>open('No candidates',<div className="wf-picker wf-wide wf-queue"><p>Example after the queue is cleared. Missing source links still need separate review.</p>
 <div className="wf-options"><Row title="Unmapped records" detail="Inspect unresolved source ownership." href={route({...initial,filter:'Unmapped code'})}/>
 <Row title="Check imports" detail="Review source records." href={integrity}/></div>
 <div className="wf-footer"><Button kind="selected" onClick={queue}>Mapping queue</Button><Button onClick={close}>View proposal</Button><Button href={integrity}>Missing records</Button></div></div>)
 const queue=()=>open('Suggested mappings',<div className="wf-picker wf-wide wf-queue">
 <p>{proposals.length} candidate {proposals.length===1?'route':'routes'}　·　Decisions affect this preview only.</p>
 <div className="wf-options"><Records rows={proposals.map((s,i)=>({name:(history.filter(r=>r.index===i).at(-1)?.action||'Pending')+'　/　'+s.key,index:i}))} select={r=>{pick(r.index);close()}}/>
 <Row title="Source evidence" detail="Route, account and ownership" onClick={()=>preview()}/>
 <Row title="Shortlisted" detail="Preview a candidate ready for review" onClick={()=>preview('Shortlisted')}/>
 <Row title="Rejected" detail="Preview a dismissed candidate" onClick={()=>preview('Rejected')}/>
 <Row title="Restored" detail="Preview a return to pending" onClick={()=>preview('Pending')}/>
 <Row title="No candidates" detail="Preview an empty queue" onClick={noCandidates}/></div>
 <div className="wf-footer"><Button kind="selected" onClick={close}>Review proposal</Button><Button href={integrity}>Import checks</Button><Button onClick={copy}>Copy proposal</Button></div></div>)
 return <div className="gw-stack wf-relations wf-review-map">
 <Panel title="Mapping proposal" action={<div className="gw-bar"><Button onClick={queue}>Mapping queue</Button><Button onClick={noCandidates}>No candidates</Button><span className="gw-chip" data-state={latest}>{latest}</span></div>}>
 <p>A matching route is a lead. Confirm ownership and access before accepting a link.</p>
 <div className="wf-edge"><button className="wf-node" onClick={()=>preview()}>{entry.key}<small>Candidate route · not confirmed</small></button><span>Suggested match</span>
 <a className="wf-node" href={ownerLink}>{target?label(target):'Feature list'}<small>{target?target.id+' · open Passport':'No unique requirement owner'}</small></a></div></Panel>
 <div className="wf-duo"><Panel title="Check the evidence">
 <Row title="Route and ownership" detail="Verify the screen and source path." onClick={()=>preview()}/>
 <Row title="Authentication" detail="Confirm who can access the feature." href={link('Product','Users & Roles')}/>
 <Row title="Requirements" detail={labels(entry.requirements)||'No declared requirements.'} onClick={reqs}/>
 <Row title="Operations and data" detail={labels(entry.operations)||'No declared operations.'} onClick={ops}/></Panel>
 <Panel title="Decision"><p>Preview a decision for this candidate. The source mapping stays unchanged.</p>
 <Row title="Shortlist" detail="Keep for a manual review." onClick={()=>preview('Shortlisted')}/><Row title="Reject" detail="Set aside this proposed link." onClick={()=>preview('Rejected')}/>
 <Row title="Decision history" detail="Review dismissed links or restore a proposal." onClick={()=>open('Decision history',<><Records rows={history.map(r=>({name:proposals[r.index].key,status:r.action}))}/>{latest!=='Pending'&&<Button onClick={()=>preview('Pending')}>Restore</Button>}<Button onClick={queue}>Mapping queue</Button></>)}/></Panel></div>
 <Panel title="Review outside Studio" action={<div className="gw-bar"><Button href={integrity}>Import checks　↗</Button>
 <Button kind="primary" onClick={copy}>Copy proposal　↗</Button></div>}>
 Open the proposal text to copy or inspect the source evidence in Quality.</Panel>
 </div>
}
