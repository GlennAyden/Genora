import React,{useMemo,useState} from 'react'
import {prototypeMessage,views} from './canvas-model.mjs'
import {hasPrototypeFlow,prototypeLabel} from './prototype-panel.jsx'
import {Time} from './studio-time.jsx'
import {guidance,reviewFrames,sharedFrames,variantName,designTab} from './experience-preview.mjs'
import {screenLink} from './experience-model.mjs'
import {assetRows} from './experience-resources.mjs'
import {DesignLinks,Filmstrip} from './design-controls.jsx'
import {ImageViewer} from './design-viewer.jsx'
import {Compare,Switch} from './design-compare.jsx'
import './design-review.css'

const labels={missing:'Incomplete',stale:'Outdated',incompatible:'Incompatible',provisional:'Provisional',ready:'Comparable'}
const tabs=['Preview','Exploration','Compare']
function TabBar({active,choose}){
 return <div className="dr-tabs" role="tablist" aria-label="Design views" onKeyDown={e=>{
  const i=tabs.indexOf(active)
  const next={ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2}[e.key]
  if(next==null)return
  e.preventDefault()
  choose(tabs[next])
  e.currentTarget.children[next].focus()
 }}>
  {tabs.map((name,i)=><button role="tab" key={name} id={'dr-'+name} aria-controls={'panel-'+name}
   aria-selected={active===name} tabIndex={active===name?0:-1} onClick={()=>choose(name)}>
   <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d={['M2 3h16v14H2z M2 14l5-5 4 4 3-3 4 4 M14 6v2','M2 2h6v6H2z M12 2h6v6h-6z M2 12h6v6H2z M15 11v8 M11 15h8','M2 4h5v12H2z M13 4h5v12h-5z M10 1v18'][i]}/>
   </svg>{name}
  </button>)}
 </div>
}

function Progress({stages,phase}){
 const step=stages.indexOf(phase)
 if(step<0)return null
 return <details className="dr-progress">
  <summary aria-current="step"><span>Stage {step+1}/{stages.length}</span> {phase}</summary>
  <ol aria-label="Design and implementation stages">
   {stages.map((name,i)=><li key={name} data-active={i===step}>{name}</li>)}
  </ol>
 </details>
}

function Prompt({a,v,message}){
 const [result,update]=useState('')
 const text=[a.name,a.id,a.route,a.platformId,v.id,variantName(v)].filter(Boolean).join(' · ')+'. '+message
 return <div className="dr-prompt">
  <button onClick={async()=>{
   try{await navigator.clipboard.writeText(text);update('Copied')}catch{update('manual')}
  }}>Copy instructions</button>
  {result==='manual'?<textarea aria-label="Instructions" readOnly value={text} onFocus={e=>e.target.select()}/>:<small role="status">{result}</small>}
 </div>
}

function Guidance({a,v,hybrid,tab,choose,onVariant,frames}){
 const other=!frames.length&&views(a).find(t=>reviewFrames(t).frames.length)
 const hasOptions=!!a.options?.length
 const needDesign=!v.design
 const missing=!frames.length||tab==='Compare'&&frames.length<2
 const action=guidance(a,v,hybrid)
 const notes=[...new Set([action,hybrid&&prototypeMessage(a.prototypeReason),v.prototypeComparison?.reason,
  (tab==='Compare'||v.warning&&v.comparison?.state!=='missing')&&v.comparison?.reason].filter(x=>x&&!(x===v.comparison?.reason&&v.comparison?.state==='missing')))]
 return <div className={'dr-result'+(missing?' dr-empty':'')} role="status">
  {missing&&<b>{!frames.length?'No preview for this variant':'Another image is needed for comparison'}</b>}
  {notes.map(text=><p key={text}>{text}</p>)}
  {needDesign&&hasOptions&&<button onClick={()=>choose('Exploration')}>Review options →</button>}
  {other&&<button onClick={()=>onVariant(other)}>Show {variantName(other)||other.id} →</button>}
  {missing&&!(needDesign&&hasOptions)&&<Prompt {...{a,v,message:action}}/>}
 </div>
}

function Assets({assets,a,v,info,onVariant}){
 const shared=sharedFrames(a,v,assets)
 const related=assets.filter(t=>v.id&&t.contexts?.some(x=>x.screenId===a.id&&x.viewId===v.id))
 const missing=related.filter(x=>x.missing)
 const link=(q,status)=>screenLink('Assets','',{as_screen:a.id,as_group:'content',as_q:q,as_status:status})
 return <>
  {!!shared.length&&<div className="dr-shared">
   <strong>Shared image across variants</strong>
   {shared.map(({field,others})=>{
    const source=related.find(x=>x.preview===v[field])
    return <div key={field}>{info[field].title} also used for {others.map(t=>
     <button key={t.id} onClick={()=>onVariant(t)}>{variantName(t)||t.id}</button>)} · <a href={link(source?.id)}>Review asset usage →</a></div>
   })}
  </div>}
  {!!missing.length&&<div className="dr-shared">Missing files · {missing.map(x=><a key={x.id} href={link(x.id,'missing')}>{x.id} →</a>)}</div>}
 </>
}

function Preview({frames,info}){
 const [i,select]=useState(0)
 const current=info[frames[i]||frames[0]]
 const names=frames.map(f=>info[f].title)
 return <>
  {frames.length>1&&<Switch items={names} value={current.title} choose={x=>select(names.indexOf(x))} label="Preview source"/>}
  <ImageViewer key={current.field} items={[current]}/>
 </>
}

export function DesignReview({m,a,v,d,s,onVariant,children}){
 const [requested,setTab]=useState(()=>new URLSearchParams(location.search).get('xp_design'))
 const tab=designTab(requested,a,v)
 const assets=useMemo(()=>assetRows(m),[m])
 const {frames}=reviewFrames(v)
 const target=m.targets?.find(x=>x.id===a.platformId)
 const hybrid=hasPrototypeFlow(a),report=v.comparison
 const label=report?.verified?'Verified':labels[report?.state]||'Incomplete'
 const approved=a.designStatus==='Approved'
 const item=(field,title,detail)=>({field,title,detail,src:v[field]})
 const info={
  design:item('design',approved?'Approved design':'Reference design',
   [a.approval?.optionId&&'Option '+a.approval.optionId,v.designRevision?.slice(0,12)].filter(Boolean).join(' · ')),
  prototypeImage:item('prototypeImage','Code prototype',[prototypeLabel(a),a.codePrototype?.revision].filter(Boolean).join(' · ')),
  actual:item('actual','Implementation capture',typeof v.captureMeta?.revision==='string'?v.captureMeta.revision:null),
  diff:item('diff','Design vs. implementation',v.diff&&v.prototypeComparison&&report?.state!=='provisional'?'Comparable':labels[report?.state]),
  prototypeDiff:item('prototypeDiff','Prototype vs. implementation',labels[v.prototypeComparison?.state])
 }
 function choose(value){
  const url=new URL(location.href)
  url.searchParams.set('xp_design',value)
  history.replaceState({...history.state,xpSpot:null},'',url)
  setTab(value)
 }
 const context=[target?.name||a.platformId,variantName({...v,device:v.device||d,state:v.state||s}),v.width&&v.height&&v.width+' × '+v.height].filter(Boolean).join(' · ')
 const key=[a.id,d,s,v.id].join('/')
 const panel=name=>({role:'tabpanel',id:'panel-'+name,'aria-labelledby':'dr-'+name,hidden:tab!==name})
 return <div className="design-review" data-portrait={tab==='Preview'&&!!frames.length&&(v.orientation==='portrait'||v.height>v.width)}>
  <div className="dr-top">
   <div><h2>{a.name||a.id}</h2><small>{context}</small></div>
   <Progress key={a.id} stages={m.content?.designStages||[]} phase={a.designPhase}/>
  </div>
  <TabBar active={tab} choose={choose}/>
  <div className="dr-status">
   <span>Design <b>{v.design?(approved?'Approved':'Reference'):a.options?.length?'Options available':'No reference'}</b></span>
   {hybrid&&<span>Prototype <b>{prototypeLabel(a)}</b></span>}
   <span>Evidence <b data-pass={!!report?.verified}>{label}</b></span>
   {v.captured&&<span>Captured <span><Time at={v.captured}/></span></span>}
  </div>
  <div {...panel('Exploration')}>
   {a.options?.length?children:tab==='Exploration'&&<div className="dr-result dr-empty">
    <b>{approved?'Design already selected':'No design options for this screen'}</b>
    {approved?<button onClick={()=>choose('Preview')}>Review selection →</button>:
     <><p>For a new direction, map the screen states and prepare three visual alternatives. Existing references can be revised directly.</p>
     <Prompt {...{a,v}} message="Map the screen and states, then prepare three visual alternatives A/B/C for review. Keep the existing design until selection."/></>}
   </div>}
  </div>
  {tab!=='Exploration'&&<>
   <Guidance key={key} {...{a,v,tab,choose,onVariant,hybrid,frames}}/>
   <Assets {...{assets,a,v,info,onVariant}}/>
  </>}
  <div {...panel('Preview')}>
   {tab==='Preview'&&frames.length>0&&<Preview key={key} {...{frames,info}}/>}
  </div>
  <div {...panel('Compare')}>
   {tab==='Compare'&&frames.length>1&&<Compare key={key} {...{v,frames,info}}/>}
  </div>
  <Filmstrip {...{a,v,onVariant}}/>
  <div className="dr-foot">
   <details className="dr-info"><summary>Design details</summary>
    <p>{[a.id,a.route,v.id,v.note].filter(Boolean).join(' · ')}</p>
    {frames.map(k=><div key={k}>{info[k].title} · <a href={v[k]} target="_blank" rel="noreferrer">Open original ↗</a> {info[k].detail}</div>)}
   </details>
   <DesignLinks {...{a,v,d,s}}/>
  </div>
 </div>
}

