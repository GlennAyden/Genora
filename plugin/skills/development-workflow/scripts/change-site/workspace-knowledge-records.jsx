import React,{useMemo,useState} from 'react'
import {Button,Panel,Details,Row,Records,Select,Empty} from './workspace-ui.jsx'
import {label,labels,link,matches,unique} from './workspace-route.mjs'
import {recordLink} from './workspace-knowledge-model.mjs'

export function Subnav({items,active,href,actions={}}){
 return <div className="wk-scroll wk-sub" role="navigation" aria-label="Knowledge tools">{items.map(t=><Button key={t} aria-current={t===active?'page':undefined} href={actions[t]?null:href(t)} onClick={actions[t]}>{t}</Button>)}</div>
}
function Choose({rows,select,title}){
 const [q,set]=useState('')
 return <><input type="search" aria-label={title} placeholder={title} value={q} onChange={e=>set(e.target.value)}/><Records rows={rows.filter(r=>matches(q,r,r.id,r.reason,r.rationale))} select={select}/></>
}
export function Memory({ctx}){
 const {k,params,item,path,go,open}=ctx,m=k.memory
 const tabs=['Decisions','Rationale','Alternatives','Constraints','Lessons','Conflicts','Timeline']
 const section=tabs.includes(params.get('section'))?params.get('section'):'Decisions'
 const rows=section==='Conflicts'?m.conflicts.map(x=>({...x,id:x.from,name:labels([x.from,x.to])})):m[section.toLowerCase()]||m.decisions
 const selected=item?rows.find(r=>r.id===item||r.decisionId===item):rows[0]
 const select=r=>go(path('Project Memory',r.id||r.decisionId,{section}))
 const choose=()=>open('Switch record',<Choose rows={rows} select={select} title="Find decisions"/>)
 const inspect=()=>open('Status & history',<><Details record={selected}/><Records rows={selected?.history}/></>)
 const related=unique([...(selected?.affectedIds||[]),selected?.docId,selected?.from,selected?.to,selected?.supersedes,selected?.replacedBy])
 return <div className="wk-stack"><Subnav items={tabs} active={section} href={s=>path('Project Memory',['Decisions','Rationale','Alternatives'].includes(s)&&m.decisions.includes(selected)?selected?.id:null,{section:s})}/>
 <div className="gw-bar"><Button kind="selected" onClick={choose}>{label(selected)||'Choose record'}　↓</Button>
 <Button onClick={choose}>Find decisions</Button><Button onClick={inspect}>Status & history</Button>
 <Button href={path('Project Memory',null,{section:'Timeline'})}>All events</Button></div>
 <div className="wk-cols wk-tall"><Panel title={labels([section,selected])}>
 {selected?<><b className="gw-note">{selected.replacedBy?'Superseded':selected.status||selected.at||'Status not recorded'}</b>
 <h3 className="wk-lead">{section==='Rationale'?selected.rationale||'Rationale unavailable':selected.text||selected.name||selected.id}</h3>
 <p>{selected.context||selected.reason||selected.rationale||selected.lesson||selected.impact}</p>
 <Panel title="Applies to" css="wk-inset">{labels(related)||'No scope recorded'}</Panel>
 <div className="wk-scroll wk-footer"><Button onClick={()=>open('Related evidence',<Details record={selected}/>)}>Related evidence</Button><Button href={link('Releases','Versions',null,{section:'History'})}>Change history</Button><Button onClick={inspect}>Decision status</Button></div></>:<Empty state={k.availability.memory}>{item?'Record unavailable':null}</Empty>}</Panel>
 <Panel title="Linked records">{related.map(id=><Row key={id} title={label(ctx.entities.get(id))||id} detail={id} href={recordLink(ctx,id)}/>)}
 <Row title="Other approaches" detail="Review the available alternatives." href={path('Project Memory',null,{section:'Alternatives'})}/><Row title="Scope and reason" detail="Inspect supporting sources." onClick={inspect}/>
 <Row title="Review handoff" detail="Keep the record in scope." href={link('Knowledge','Handoff',selected?.id)}/><Button onClick={choose}>Switch record</Button></Panel></div></div>
}

function Side({items,select,side}){
 return <div className="wk-edges">{items.map(r=><button key={r.id} onClick={()=>select(r)}><small>{side}</small><strong>{label(r)}</strong><small>{r.id}</small></button>)}</div>
}
export function Registry({ctx}){
 const {k,params,item,path,go,open,entities}=ctx,r=k.registry
 const tabs=['Directory','Graph','Sources','Integrity','Revisions','Compatibility','Find object']
 const section=tabs.includes(params.get('section'))?params.get('section'):'Graph'
 const focus=item?entities.get(item):r.entries.find(e=>e.type==='screens')||r.entries[0]
 const dir=params.get('direction')||'Both',hops=params.get('hops')==='2',type=params.get('kind')
 const target=(patch,id=focus?.id)=>path('Registry',id,patch)
 const select=n=>go(target({section:'Graph',prev:focus?.id},n.id))
 const nodes=useMemo(()=>{
  function neighbors(incoming){
   const seen=new Set([focus?.id]),result=[]
   let scan=seen
   for(let i=0;i<(hops?2:1);i++){
    const next=new Set()
    for(const row of r.links){
     const src=incoming?row.to:row.from,dst=incoming?row.from:row.to
     if(!scan.has(src)||seen.has(dst)||!entities.has(dst))continue
     next.add(dst)
    }
    for(const id of next){
     const entry=entities.get(id)
     if(!type||entry.type===type)result.push({...entry,description:(incoming?'Incoming':'Outgoing')+' · '+entry.type+' · '+(i+1)+' hop'})
     seen.add(id)
    }
    scan=next
   }
   return result
  }
  return {left:dir==='Outgoing'?[]:neighbors(true),right:dir==='Incoming'?[]:neighbors(false)}
 },[focus,r,entities,hops,dir,type])
 const rows=[...nodes.left,...nodes.right]
 const typeFilter=()=>open('Relationship filters',<Select label="Object type" value={type||''} options={[[ '', 'All types'],...unique(r.entries.map(e=>e.type))]} onChange={kind=>go(target({kind}))}/>)
 const graph=section==='Graph',list=params.has('list'),wide=params.has('expand')
 const browse=()=>open('Relationships',<Choose title="Find object" rows={rows} select={select}/>)
 const href=focus&&recordLink(ctx,focus.id)
 return <div className="wk-stack">
 <Subnav items={tabs} active={section} href={s=>target({section:s})} actions={{'Find object':()=>open('Find object',<Choose rows={r.entries} title="Find object" select={select}/>)}}/>
 {graph&&<div className="wk-scroll wk-sub">{['Both','Incoming','Outgoing'].map(direction=><Button key={direction} aria-pressed={direction===dir} href={target({direction})}>{direction}</Button>)}
 <Button aria-pressed={hops} href={target({hops:hops?null:'2'})}>{hops?'1 hop':'2 hops'}</Button><Button onClick={typeFilter}>Filters</Button>
 <Button href={target({list:list?null:'1'})}>{list?'Graph':'List'}</Button><Button href={target({expand:wide?null:'1'})}>{wide?'Collapse':'Expand graph'}</Button></div>}
 <div className={wide?'wk-stack':'wk-cols wk-graph'}>
 <Panel title={graph?'Reference map　/　'+(label(focus)||'—'):section}>
 {section==='Integrity'?<Records rows={[...r.issues,...r.unresolved].map(x=>({...x,name:x.message||labels([x.from,x.to])}))}/>:
 ['Revisions','Compatibility'].includes(section)?<><Details record={{revision:r.revision,previous:r.previous,stale:r.stale}}/><Row title="Source checks" href={link('Quality','Health')}/></>:
 !graph?<Choose rows={section==='Sources'?r.entries.filter(e=>e.source).map(e=>({...e,description:e.source})):r.entries} title="Find object" select={select}/>:
 !focus?<Empty state={k.availability.registry}>{item?'Object unavailable':null}</Empty>:<>
 <small>Selected relationships　·　{hops?'Two hops':'One hop'}　·　Click a node to refocus.</small>
 {list?<Records rows={rows} select={select}/>:<div className="wk-network">
 <Side items={nodes.left.slice(0,2)} select={select} side="Incoming"/>
 <button className="wk-center" onClick={()=>open('Source & ID',<Details record={focus}/>)}><small>Focus</small><strong>{label(focus)}</strong><small>{focus.id}</small></button>
 <Side items={nodes.right.slice(0,2)} select={select} side="Outgoing"/></div>}
 <div className="gw-between"><small className="wk-edge-labels">Incoming {nodes.left.length}　<span>Outgoing {nodes.right.length}</span></small>
 {params.has('prev')&&<Button href={target({prev:null},params.get('prev'))}>‹　Previous focus</Button>}<Button onClick={browse}>Relationships</Button></div></>}
 </Panel>
 {!wide&&<Panel title={label(focus)||'Details'}><small>{labels([focus?.id,focus?.source])}</small>
 {href&&!href.includes('tab=Registry')&&<Row title={focus.type==='screens'?'Open screen':'Open record'} detail={focus.type==='screens'?'View the associated design.':'Inspect the linked record.'} href={href}/>}<Row title="Source & ID" detail="Inspect the archive record." onClick={()=>open('Source & ID',<Details record={focus}/>)}/>
 <Row title={rows.length+(hops?' references':' direct references')} detail="Browse representative links." onClick={browse}/><Row title="Assets" detail="Review design and device records." href={link('Design','Library',null,{section:'Assets'})}/>
 <Row title="Data integrity" detail="Verify the source index." href={target({section:'Integrity'})}/>
 {focus&&<Button kind="selected" href={link('Architecture','Impact',focus.id)}>Inspect impact</Button>}</Panel>}</div></div>
}
