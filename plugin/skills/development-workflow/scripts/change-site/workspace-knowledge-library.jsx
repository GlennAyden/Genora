import React,{useState,useEffect} from 'react'
import {Button,Icon,Panel,Details,Row,Records,Pager,Empty,Select} from './workspace-ui.jsx'
import {link,label,labels,unique,matches} from './workspace-route.mjs'
import {filtered,sourceURL,recordLink} from './workspace-knowledge-model.mjs'
import {Diagram} from './workspace-knowledge-diagram.jsx'

export function Find({ctx}){
 const [q,set]=useState('')
 const docs=filtered(ctx,q).filter(d=>ctx.docs.has(d.id))
 const entries=ctx.k.registry.entries.filter(r=>matches(q,r,r.id))
 return <><input aria-label="Find in Knowledge" type="search" placeholder="Search title, ID or text" value={q} onChange={e=>set(e.target.value)}/>
 <h3>Documents</h3><Records rows={docs} select={d=>ctx.go(ctx.path('Reader',d.id,{q,anchor:d.anchor,offset:null}))}/>
 <h3>Registry</h3><Records rows={entries} select={r=>ctx.go(link('Knowledge','Registry',r.id))}/></>
}

function Choice({name,href,active,onClick,small}){
 const T=href?'a':'button'
 return <T href={href} onClick={onClick} aria-current={active?'true':undefined} className={small?'wk-related':'wk-choice'}>
 <span>{name}{small&&<small>{small}</small>}</span><Icon name="i" size={15}/></T>
}
const domains=['Product','Experience','Engineering','Delivery','Validation','Operations']
const collectionLabels={Project:'Project sources',Changes:'Development',Archive:'Archive'}
function Collections({ctx,path}){
 const {params,documents,open}=ctx
 const group=params.get('collection'),domain=params.get('domain')
 return <Panel title="Collections" css="wk-navlist">
 <div className="wk-group">
 <Choice name={'All documents　·　'+documents.length} active={!group&&!domain} href={path({collection:null,domain:null})}/>
 {unique([...Object.keys(collectionLabels).sort(),...documents.map(d=>d.collection)]).sort((a,b)=>a==='Archive'?1:b==='Archive'?-1:0).map(x=>
 <Choice key={x} name={Object.hasOwn(collectionLabels,x)?collectionLabels[x]:x} active={group===x} href={x==='Archive'?undefined:path({collection:x,domain:null})}
 onClick={x==='Archive'?()=>open('Archive',<Records rows={documents.filter(d=>d.archived||d.collection==='Archive')} select={r=>ctx.go(link('Knowledge','Reader',r.id))}/>):undefined}/>)}</div>
 <div className="wk-note">Project domains</div>
 <div className="wk-group">{unique([...domains,...documents.map(d=>d.domain)]).map(x=><Choice key={x} name={x} active={domain===x} href={path({domain:x,collection:null})}/>)}</div>
 <div className="wk-space"/><Button onClick={()=>open('Project files',<Records rows={documents.map(d=>({name:d.path||d.title,description:d.id}))} select={r=>ctx.go(link('Knowledge','Reader',r.description))}/>)}>Browse sources</Button>
 </Panel>
}

function Inspector({ctx,d,query}){
 const {k,entities,open,path}=ctx
 if(!d)return <Panel title="Document details"><Empty>{ctx.item?'This document is unavailable in the current scope.':'Select a document'}</Empty></Panel>
 const related=unique([...(d.featureIds||[]),...(d.referencedBy||[]),...k.registry.links.filter(e=>e.from===d.id||e.to===d.id).map(e=>e.from===d.id?e.to:e.from)])
 const records=related.map(id=>{
  const e=entities.get(id)
  return {name:label(e)||id,id,description:e?.type==='features'?'Feature Passport':e?.type==='endpoints'?'API reference':e?.type||'Related record'}
 }).sort((a,b)=>Number(b.description==='API reference')-Number(a.description==='API reference'))
 return <Panel title="Document details" css="wk-details">
 <div className="wk-identity"><b className="gw-note">{d.domain||d.type}</b><h3>{d.title}</h3><small>{d.path}</small><small>{d.id}</small></div>
 <div className="wk-links"><Choice name="Source record" small="ID, revision and full source" onClick={()=>open('Source record',<><Details record={d}/>{sourceURL(d)&&<Row title="Original source" href={sourceURL(d)}/>}</>)}/>
 {records.slice(0,2).map(r=><Choice key={r.id} name={r.name} small={r.description} href={recordLink(ctx,r.id)} onClick={()=>open('Reference',<Details record={r}/>)}/>)}
 {records.length>2&&<Button onClick={()=>open('Related records',<Records rows={records} select={r=>ctx.go(link('Knowledge','Registry',r.id))}/>)}>All references ({records.length})</Button>}</div>
 <div className="wk-bottom"><Button kind="selected" href={path('Reader',d.id,{q:query})}>Open document</Button>
 <Button href={link('Knowledge','Registry',d.id)}>View registry</Button></div></Panel>
}

export function Library({ctx}){
 const {params,item,documents,docs,open,path,k,go}=ctx
 const [query,set]=useState(params.get('q')||'')
 useEffect(()=>set(params.get('q')||''),[params])
 const group=params.get('collection'),domain=params.get('domain')
 const grid=params.get('layout')==='grid',explorer=!params.has('hideNav'),details=!params.has('hideDetails')
 const list=filtered(ctx,query)
 const searching=query!==(params.get('q')||'')
 const size=12,offset=Number(params.get('offset')),position=item&&!searching?list.findIndex(d=>d.id===item):-1
 const start=position>=0?Math.floor(position/size)*size:!searching&&Number.isSafeInteger(offset)&&offset>0&&offset<list.length?offset:0
 const subset=list.slice(start,start+size)
 const chosen=item&&!searching?subset.find(d=>d.id===item):subset.find(d=>d.domain==='Engineering')||subset[0]
 const selected=docs.get(chosen?.id)
 const target=(patch={},id=null)=>path('Library',id,{q:query,offset:null,...patch})
 const keep=patch=>target({offset:start||null,...patch},searching?null:item)
 const collections=()=>open('Collections',<Records rows={k.collections.map(c=>({...c,description:c.total+' documents'}))} select={r=>go(target({collection:r.name,domain:null}))}/>)
 const scope=()=>open('Source scope',<><Details record={{revision:ctx.data.project.revision,documents:documents.length,index:k.availability.index}}/><Row title="Project sources" href={target({collection:'Project',domain:null})}/><Row title="Source checks" href={link('Quality','Health')}/></>)
 const change=q=>{set(q);history.replaceState(history.state,'',target({q}))}
 function inspect(d){
  const reader=path('Reader',d.id,{q:query,offset:start||null,anchor:d.anchor})
  go(target({offset:start||null,hideDetails:null},d.id))
  open('Document details',<><h3>{d.title}</h3><Details record={{domain:d.domain,path:d.path,id:d.id,revision:d.revision,health:d.health}}/>
   <Row title="Open document" href={reader}/><Row title="View registry" href={link('Knowledge','Registry',d.id)}/></>)
 }
 return <><div className="wk-toolbar"><input type="search" aria-label="Search title, ID or text" placeholder="Search title, ID or text" value={query} onChange={e=>change(e.target.value)}/>
 <Select label="All domains" value={domain||''} onChange={v=>go(target({domain:v,collection:null}))} options={[[ '', 'All domains　↓'],...unique([...domains,...documents.map(d=>d.domain)])]}/>
 <Select label="Project order" value={params.get('sort')||''} onChange={sort=>go(target({sort}))} options={[[ '', 'Project order　↓'],['title','Title A–Z'],['updated','Latest first']]}/>
 <Button onClick={()=>open('Index status',<Details record={{revision:k.registry.revision,documents:documents.length,records:k.registry.entries.length,status:k.availability.index}}/>)}>Index</Button><Button onClick={scope}>Source scope</Button>
 <Button aria-pressed={!grid} href={keep({layout:null})}>List</Button><Button aria-pressed={grid} href={keep({layout:'grid'})}>Grid</Button></div>
 <div className={'wk-grid'+(!explorer?' wk-no-left':'')+(!details?' wk-no-right':'')}>
 {explorer&&<Collections ctx={ctx} path={target}/>}
 <Panel title="Project documents" action={<Button onClick={collections}>Collections</Button>} css="wk-listing">
 <p className="wk-hint">Select a title to read. Use Details to inspect a record.</p>
 <div className={'wk-docs'+(grid?' wk-tile':'')}>{subset.map((d,i)=>{
 const valid=docs.has(d.id)&&!d.ambiguous
 return <div className="wk-docrow" key={i}><a className="wk-doc" aria-current={selected?.id===d.id?'true':undefined} href={valid?path('Reader',d.id,{q:query,offset:start||null,anchor:d.anchor}):undefined}>
 <span className="wk-no">{String(start+i+1).padStart(2,'0')}</span><span>{d.title}<small>{[d.path,d.domain].filter(Boolean).join('　/　')}</small></span><Icon name="i" size={14}/></a>
 <Button disabled={!valid} onClick={()=>inspect(d)}>Details</Button></div>
 })}</div>
 {!list.length&&<><Empty state={k.availability.documents}>{documents.length?'No matching documents':null}</Empty>
 {(query||group||domain)&&<Button onClick={()=>{set('');go(link('Knowledge'))}}>Reset</Button>}</>}
 <Pager start={start} set={offset=>go(target({offset}))} total={list.length} size={size}/>
 <div className="gw-between wk-footer"><Button href={keep({hideNav:explorer?'1':null})}>{explorer?'Hide':'Show'} explorer</Button><Button href={keep({hideDetails:details?'1':null})}>{details?'Hide':'Show'} details</Button></div>
 </Panel>{details&&<Inspector ctx={ctx} d={selected} query={query}/>}</div></>
}

export function Reader({ctx}){
 const {item,path,params,open,docs,documents,sections}=ctx
 const d=docs.get(item),[q,set]=useState('')
 const from=params.get('readerFrom')
 const origin=docs.has(from)?from:item
 const back=path('Library',origin,{anchor:null,focus:null,readerNav:null,readerInfo:null,readerFrom:null})
 if(!d)return <Panel title="Document unavailable"><Row title="Library" href={path('Library')}/></Panel>
 const url=sourceURL(d),parts=sections.get(item)||d.sections||[],anchor=params.get('anchor')
 const focus=params.has('focus'),left=!params.has('readerNav'),right=!params.has('readerInfo')
 const found=parts.filter(s=>matches(q,s.heading,s.text))
 const selected=anchor&&!q?found.find(s=>s.anchor===anchor):found[0]
 const items=documents.filter(r=>docs.has(r.id)),index=items.indexOf(d)
 const href=(id,patch)=>path('Reader',id,{readerFrom:origin===id?null:origin,anchor:null,...patch})
 const hasDiagram=!!url&&d.diagramCount>0
 const view=display=>href(item,{diagram:1,display,anchor})
 if(params.has('diagram'))return <Diagram ctx={ctx} doc={d} reader={href(item,{anchor})}/>
 const showLink=()=>open('Section link',<input aria-label="Section link" readOnly value={new URL(link('Knowledge','Reader',item,{anchor:selected?.anchor}),location.href).href} onFocus={e=>e.currentTarget.select()}/>)
 const list=()=>open('All collections',<Records rows={items} select={r=>ctx.go(href(r.id))}/>)
 const original=()=>open('Original source',<><Details record={d}/>{url&&<Row title="Open source" href={sourceURL(d,selected?.anchor)}/>}</>)
 const historyList=()=>open('History',<Records rows={ctx.historyIds().map(id=>docs.get(id)).filter(Boolean)} select={r=>ctx.go(href(r.id))}/>)
 return <div className="wk-stack wk-read"><div className="wk-scroll"><Button href={back}>‹　Back</Button><Button href={link('Knowledge')}>Library</Button>
 <input type="search" aria-label="Find in document" placeholder="Find in document" value={q} onChange={e=>set(e.target.value)}/>
 <Button href={href(item,{focus:focus?null:'1',anchor})}>{focus?'Exit focus':'Focus mode'}</Button>
 <Button disabled={!url} onClick={original}>Original source</Button><Button onClick={()=>open('File ID',<Details record={d}/>)}>File ID</Button><Button onClick={showLink}>Section link</Button></div>
 <div className={'wk-grid wk-reader'+(focus||!left?' wk-no-left':'')+(focus||!right?' wk-no-right':'')}>
 {!focus&&left&&<Panel title="Explorer">{items.slice(Math.max(0,index-3),index+6).map(r=><Choice key={r.id} name={r.title} active={r===d} href={href(r.id)}/>)}
 <Choice name="Change files" href={link('Knowledge',null,null,{collection:'Changes'})}/><Choice name="All collections" onClick={list}/>
 <Button href={href(item,{readerNav:1,anchor})}>Hide explorer</Button></Panel>}
 <Panel css="wk-reading"><span className="wk-file">{d.domain}　/　{d.path}</span><h2>{d.title}</h2>
 {selected?<><span className="gw-note">Source　/　{selected.heading}</span><p className="wk-txt">{selected.text||'Read the original document to see this section.'}</p></>:<Empty>{q?'No matching sections':anchor?'Section unavailable':'No text indexed'}</Empty>}
 {hasDiagram&&<div className="wk-scroll wk-diagram-actions"><Button href={view('source')}>Read diagram source</Button><Button kind="selected" href={view(null)}>Open diagram</Button></div>}
 <div className="wk-scroll">{url&&<Button kind={hasDiagram?'':'selected'} href={sourceURL(d,selected?.anchor)}>{d.diagramCount>0?'Open source and diagrams ('+d.diagramCount+')':'Open source'}</Button>}
 {!focus&&!left&&<Button href={href(item,{readerNav:null,anchor})}>Show explorer</Button>}
 {!focus&&!right&&<Button href={href(item,{readerInfo:null,anchor})}>Show details</Button>}</div>
 <div className="gw-between wk-footer">{index>0&&<Button href={href(items[index-1].id)}>‹　Previous</Button>}<Button onClick={historyList}>History</Button>{index<items.length-1&&<Button href={href(items[index+1].id)}>Next　›</Button>}</div></Panel>
 {!focus&&right&&<Panel title="On this page"><Records rows={found.map(s=>({name:s.heading||'Introduction',anchor:s.anchor}))} select={r=>{set('');ctx.go(href(item,{anchor:r.anchor}))}}/>
 {hasDiagram&&<Choice name="Diagram" href={view(null)}/>}
 <Choice name="Copy section link" onClick={showLink}/><small>RELATED</small><Choice name="Source of truth" href={link('Knowledge','Registry',d.id,{section:'Sources'})}/>
 <Choice name="Project context" href={link('Knowledge','Registry',d.id)}/><Choice name="Health & review" href={link('Quality','Health')}/><Choice name="Open source" onClick={original}/>
 <Button href={href(item,{readerInfo:1,anchor})}>Hide details</Button></Panel>}</div></div>
}
