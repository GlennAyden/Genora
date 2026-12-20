import React,{useEffect,useMemo,useState} from 'react'
import {useWorkspace,Button,Panel,Row,Records,Details,Empty} from './workspace-ui.jsx'
import {link} from './workspace-route.mjs'
import {workspaceData} from './workspace-data.mjs'
import {IndexNotice,useDocumentIndex} from './document-index.jsx'
import {Library,Reader,Find} from './workspace-knowledge-library.jsx'
import {Memory,Registry} from './workspace-knowledge-records.jsx'
import {ExportPlan,Handoff} from './workspace-knowledge-sharing.jsx'
import {context} from './workspace-knowledge-model.mjs'

const tabs=['Library','Project Memory','Registry']
const pages={Library,Reader,'Project Memory':Memory,Registry,Export:ExportPlan,Handoff}
const states=['Loading','Empty','Update failed','Read-only']
const recentBySnapshot=new WeakMap()
export default function Knowledge(){
 const w=useWorkspace(),{data,model,open,go,params,item,tab}=w
 const index=useDocumentIndex()
 const k=useMemo(()=>index.catalog?workspaceData(model,{documentIndex:index.catalog}).knowledge:data.knowledge,[index.catalog,model,data])
 const view=useMemo(()=>context(k,k.availability.index==='ready'?index.catalog:null),[k,index.catalog])
 const [preview,setPreview]=useState(''),[device,setDevice]=useState('')
 const page=Object.hasOwn(pages,tab)?tab:'Library',Page=pages[page]
 const active=page==='Reader'?'Library':page
 const path=(name,id,changes={})=>link('Knowledge',name==='Library'?null:name,id,{...Object.fromEntries([...params].filter(([key])=>['q','sort','collection','domain','offset','layout','hideNav','hideDetails','readerNav','readerInfo','readerFrom','anchor','focus','mode','section','prev','kind','list','direction','hops','expand'].includes(key))),...changes})
 useEffect(()=>{
  if(page==='Reader'&&view.docs.has(item)){
   const previous=recentBySnapshot.get(data)||[]
   recentBySnapshot.set(data,[item,...previous.filter(id=>id!==item)].slice(0,50))
  }
 },[page,item,view.docs,data])
 const ctx={...w,...view,page,path,index,readOnly:preview==='Read-only',historyIds:()=>recentBySnapshot.get(data)||[]}
 const diagram=page==='Reader'&&params.has('diagram')
 const mode=params.get('mode')==='Internal'?'Internal':'Public'
 const crumb=page==='Library'?params.get('domain')||params.get('collection')||'All documents':
 page==='Reader'?(diagram?view.docs.get(item)?.domain:view.docs.get(item)?.title):page==='Handoff'?'Context builder':
 page==='Export'?mode+'　/　'+(params.get('section')&&params.get('section')!==mode?params.get('section'):'Selection'):params.get('section')||view.entities.get(item)?.name
 function choose(name,options,apply){
  open(name,<>{options.map(x=><Row key={x} title={x} onClick={()=>{apply(x);w.close()}}/>)}</>)
 }
 return <div className="wk" data-device={device}>
 <div className="wk-head"><div><h1>Knowledge</h1><small>{data.project.title}　/　{diagram?'Diagram':page==='Export'?'Export plan':page==='Project Memory'?'Memory':page}{crumb&&'　/　'+crumb}</small></div>
 <div className="gw-bar"><Button href={link('Quality','Review')}>Review</Button>
 {['Handoff','Export'].map(t=><Button key={t} kind={page===t?'selected':''} href={link('Knowledge',t,t==='Handoff'&&view.docs.has(item)?item:null)}>{t}</Button>)}
 <Button onClick={()=>choose('Devices',['Desktop','Tablet','Phone'],setDevice)}>Devices</Button>
 <Button onClick={()=>open('Knowledge map',<>{Object.keys(pages).map(t=><Row key={t} title={t} href={link('Knowledge',t,t==='Reader'?view.documents[0]?.id:null)}/>)}</>)}>Map</Button></div></div>
 <div className="wk-nav"><div role="navigation" aria-label="Knowledge sections">{tabs.map(t=><Button key={t} aria-current={active===t?'page':undefined} href={link('Knowledge',t===tabs[0]?null:t)}>{t}</Button>)}</div>
 <div className="gw-bar"><Button onClick={()=>choose('Preview states',states,setPreview)}>States</Button>
 <Button kind="selected" onClick={()=>open('Find in Knowledge',<Find ctx={ctx}/>)}>Find in Knowledge　↗</Button></div></div>
 <IndexNotice state={index}/>
 {device&&device!=='Desktop'&&<div className="gw-between"><small>{device} preview</small><Button onClick={()=>setDevice('')}>Full workspace</Button></div>}
 {preview&&<div className="gw-between wk-status" role="status"><span>Preview　·　{preview}</span><Button onClick={()=>setPreview('')}>{preview==='Update failed'?'Retry':'Return'}</Button></div>}
 {preview&&preview!=='Read-only'?<Panel title={preview}><Empty>{preview==='Empty'?'No documents':preview==='Loading'?'Loading document index…':'The project snapshot is still available.'}</Empty></Panel>:<Page ctx={ctx} key={page}/>}
 </div>
}
