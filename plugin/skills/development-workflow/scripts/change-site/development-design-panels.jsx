import React,{useMemo,useState} from 'react'
import {Button,Row,Empty} from './workspace-ui.jsx'
import {labels,safeMedia,matches} from './workspace-route.mjs'
import {useDevelopment} from './development-ui.jsx'
import {selectDesign} from './development-data.mjs'
import {designAsset} from './development-design-assets.mjs'

export const readable=text=>text&&text[0].toUpperCase()+text.slice(1)
export const ordinal=n=>String(n).padStart(2,'0')
export const pairName=(v,separator='  ·  ')=>[v.device||v.target?.name||v.platformId,v.state].filter(Boolean).join(separator)||v.viewId||'View'
export function selectionOf(page,v){
 return {screenId:v.screenId,viewId:v.viewId,key:v.key,excludeLibrary:page.selection.excludeLibrary,baseRevision:page.revision}
}
export function designImage(page,demo){
 const {variant,reference}=page.selection
 if(!variant||variant.ambiguous||!reference||reference.key!==variant.key)return null
 if(demo&&page.example&&reference.kind==='archive')return designAsset(variant.viewId)
 return safeMedia(reference.preview)
}

export function Picture({src,description,reason}){
 const [failed,setFailed]=useState(null)
 if(!src||src===failed)return <span role="status">{src?'Image failed to load.':reason||'No matching preview.'} Review source metadata.</span>
 return <img src={src} alt={description} onError={()=>setFailed(src)}/>
}

const dimensions=v=>v.width&&v.height?v.width+' × '+v.height:null
function details(v){
 return labels([v.target?.name||v.platformId,v.theme,v.orientation,dimensions(v),v.viewId])
}

export function Pairs({page,pick,query=''}){
 const names=new Map(page.screens.map(s=>[s.id,s.name]))
 const list=page.variants.map((v,index)=>({v,index,name:names.get(v.screenId)||v.screenId}))
 const visible=query?list.filter(({v,name})=>matches(query,name,v.screenId,pairName(v),details(v))):list
 if(!visible.length)return <Empty>{query?'No matching screens':'No recorded screen and state pairs'}</Empty>
 return <div className="gdd-pairs" role="group" aria-label="Screen and state pairs">
 {visible.map(({v,index,name})=>
 <button key={v.key} className="gdd-pair" data-pair={v.viewId} data-pair-number={index+1} data-screen={v.screenId}
  aria-current={page.selection.key===v.key?'true':undefined} onClick={()=>pick(v)} disabled={v.ambiguous}
  aria-keyshortcuts={index<9&&!query?String(index+1):undefined}>
 <span className="gdd-idx">{ordinal(index+1)}</span>
 <span>{pairName(v)}<small>{labels([name,page.example?null:details(v),v.ambiguous?'Ambiguous':v.missing?'Missing preview':null])}</small></span>
 <span className="gdd-marker" aria-hidden="true">{page.selection.key===v.key?'●':'›'}</span>
 </button>)}</div>
}

function Choose({page,change}){
 const {close}=useDevelopment()
 const [query,setQuery]=useState('')
 const present=new Set(page.variants.map(v=>v.screenId))
 return <>
 <input type="search" aria-label="Find a screen or state" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a screen or state"/>
 <Pairs page={page} query={query} pick={v=>{change(selectionOf(page,v));close()}}/>
 {page.screens.filter(s=>!present.has(s.id)&&matches(query,s.name,s.id)).map(s=>
 <Row key={s.id} title={s.name} detail={labels([s.scope,s.reason])} note="No views"/>)}
 {query&&<Button onClick={()=>setQuery('')}>Clear search</Button>}
 </>
}

function Identity({page}){
 const {screen:s,variant:v,reason}=page.selection
 if(!s||!v)return <Empty>{reason||page.reason||'Choose a screen to see its source.'}</Empty>
 return <div className="gdd-record">
 <h3>{labels([s.name,pairName(v,' ')])}</h3>
 <p>{labels([s.id,s.route||s.navigationKind,details(v)])}</p>
 <small>{labels([v.status||s.status,v.revision?'Design '+v.revision:null,page.revision?'Scope '+page.revision:null])}</small>
 {reason&&<p role="status">{reason}</p>}</div>
}

function Inventory({page}){
 const i=page.inspector
 if(!i)return null
 const names=page.selection.screen?.componentNames||[]
 return <>
 <div><h3>Layers</h3><p>{labels(i.layers)||labels(i.layerIds)||'No layers recorded.'}</p>
 {!!i.layers.length&&!!i.layerIds.length&&<small>{labels(i.layerIds)}</small>}</div>
 <div><h3>Components</h3>{i.components.map(c=><Row key={c.id} title={c.name||c.id} note={c.id}/>)}
 {!!names.length&&<p>{labels(names)}</p>}
 {!names.length&&!i.components.length&&<p>No components recorded.</p>}</div>
 <div><h3>Documented states</h3><p>{labels(i.states)||'Unknown'}</p>
 <small>With images · {labels(i.imagedStates)||'None recorded'}</small></div>
 {i.documents.map(r=><Row key={r.id} title={readable(r.kind)} note={r.id}/>)}
 </>
}

function References({page}){
 const {references}=page.selection
 return <>
 {references.map((r,i)=><div key={i} data-kind={r.kind} className="gdd-record">
 <strong>{labels([r.label,r.sourceId])}</strong>
 <p>{labels([readable(r.validity),r.approval?.id])}</p>
 {r.kind==='archive'&&<small>Archive only. This image does not establish approval or implementation.</small>}
 </div>)}
 {!references.length&&<p>No reference is available for this selection.</p>}
 {!references.some(r=>r.kind==='capture')&&<p>No implementation capture recorded for this pair.</p>}
 {page.inspector?.limitations.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 </>
}

function Source({page,kind,show}){
 const {demo,close}=useDevelopment()
 const {variant:v,reference:r}=page.selection
 const [example,setExample]=useState(null)
 if(example)return <>
 <h3>{example}</h3>
 <p>{example==='Missing reference'?'The image is missing for this pair. No other device or state can supply it.':
 'The source revision differs from this view. A new matching capture is needed before comparison.'}</p>
 <p>Simulation only. The archive and all other pairs are unchanged.</p>
 <Button onClick={close}>Restore</Button></>
 return <>
 {(kind==='preview'||kind==='source')&&v&&<Picture src={designImage(page,demo)} description={labels([r?.label,pairName(v)])}
  reason={page.selection.reason||'No matching preview is available.'}/>}
 {kind==='catalog'||kind==='layers'?<Inventory page={page}/>:<References page={page}/>}
 {kind==='sources'&&page.example&&v&&<div><h3>Simulate source states</h3>
 <div className="gw-bar">{['Missing reference','Version mismatch'].map(s=>
  <Button key={s} onClick={()=>setExample(s)}>{s}</Button>)}</div></div>}
 {kind!=='sources'&&<Button onClick={()=>show('sources')}>Source states</Button>}
 </>
}

function Adjust({page,options,change}){
 const {close}=useDevelopment()
 if(!page.canCorrect)return <Empty>Scope changes are unavailable. Return to the current view.</Empty>
 const excludeLibrary=!page.selection.excludeLibrary
 const next={...options,baseRevision:page.revision,excludeLibrary}
 const adjusted=selectDesign(page,next)
 const diff=adjusted.scopeChange||page.scopeChange
 const result=adjusted.counts
 return <>
 <p>This preview affects only the simulation. Archived files and project records stay unchanged.</p>
 <div className="gdd-record"><strong>{page.counts.screens} → {result.screens} screens</strong>
 <p>{page.counts.variants} → {result.variants} pairs</p>
 <p>{excludeLibrary?'Exclude':'Restore'} · {labels(diff?.removed)}</p>
 <small>Review again · {labels(diff?.revisit)}</small></div>
 {!adjusted.selection.variant&&<p>Choose another screen after adjusting this scope.</p>}
 <div className="gw-bar">
 <Button kind="primary" onClick={()=>{change(next);close()}}>{excludeLibrary?'Preview exclusion':'Restore library'}</Button>
 <Button onClick={close}>Cancel</Button></div>
 </>
}

function Guide({show,page,flow}){
 return <>
 {flow?<><h3>Screen → state → reference → decision</h3>
 <p>Start with the screens in scope. Review the matching source and evidence before opening a decision.</p>
 {page.screens.map(s=><Row key={s.id} title={s.name} note={s.scope} detail={labels([s.reason,...s.flows])}/>)}</>:
 <><p>Choose the product screen, device and state. Changing the size of Studio leaves the selected design intact.</p>
 <p>A preview is a reference. Only a recorded decision identifies an approved design.</p>
 <p>Use 1–9 for numbered pairs, S for the screen picker, D for a decision, G for this guide, L for theme and V for views. Escape closes a panel.</p></>}
 <div className="gw-bar">
 {!flow&&<Button onClick={()=>show('flow')}>Flow</Button>}
 <Button onClick={()=>show('choose')}>Choose screen</Button>
 <Button onClick={()=>show('sources')}>Source states</Button>
 <Button onClick={()=>show('links')}>Stage links</Button></div>
 </>
}

function Links({page}){
 const {openStageContext,openStageWorkspace,follow,demo}=useDevelopment()
 const {actions}=page
 return <>
 <Button onClick={openStageContext}>Stage context</Button>
 {actions.workspace&&<Button onClick={()=>openStageWorkspace(actions.workspace)}>{demo?'Workspace preview':'Open Workspace in a new tab ↗'}</Button>}
 {Object.entries({roadmap:'Roadmap',planning:'Planning',task:'Current task',history:'Change history',handoff:'Completion & handoff'})
  .map(([key,title])=>actions[key]&&<Button key={key} onClick={()=>follow(actions[key])}>{title}</Button>)}
 </>
}

function Notes({page,handoff,show}){
 const {follow}=useDevelopment()
 const {variant,screen}=page.selection
 return <>
 {page.summary&&<p>{page.summary}</p>}
 {screen?.reason&&<p>{screen.reason}</p>}
 {variant?.summary&&<p>{variant.summary}</p>}
 {page.issues.filter(i=>!i.key&&!i.refs?.length).map((i,k)=><p key={k}>{i.reason}</p>)}
 <References page={page}/>
 {handoff&&<p>This local review does not send notes, approve a design or change the project.</p>}
 <div className="gw-bar">
 <Button onClick={()=>show('sources')}>Source states</Button>
 {handoff&&page.actions.handoff&&<Button onClick={()=>follow(page.actions.handoff)}>Completion & handoff</Button>}
 </div></>
}

export function DesignPanel({kind,options,change}){
 const {pageData,open,close}=useDevelopment()
 const page=useMemo(()=>selectDesign(pageData,options),[pageData,options])
 function show(next){open(DesignPanel.titles[next],<DesignPanel key={next} kind={next} options={options} change={change}/>)}
 return <div className="gddesign-panel gw-stack" data-panel={kind} data-variant={page.selection.viewId}>
 {!['guide','flow','choose','api','links'].includes(kind)&&<Identity page={page}/>}
 {kind==='choose'&&<Choose page={page} change={change}/>}
 {kind==='adjust'&&<Adjust page={page} options={options} change={change}/>}
 {kind==='api'&&<><p>A change limited to an API may skip Design when no screen or interaction changes. Review the scope again if the contract affects a screen.</p>
 <p>Check request and response handling in Planning. The current design scope is unchanged.</p>
 <Button onClick={close}>Return</Button></>}
 {kind==='links'&&<Links page={page}/>}
 {['sources','source','preview','catalog','layers'].includes(kind)&&<Source page={page} kind={kind} show={show}/>}
 {['notes','handoff'].includes(kind)&&<Notes page={page} handoff={kind==='handoff'} show={show}/>}
 {['guide','flow'].includes(kind)&&<Guide page={page} flow={kind==='flow'} show={show}/>}
 </div>
}
DesignPanel.titles={choose:'Choose screen',source:'Source file',preview:'Preview',catalog:'Catalog',layers:'Layers & components',
 sources:'Source states',adjust:'Scope adjustment',guide:'Scope guide',flow:'Design flow',notes:'Note review',api:'API only',
 handoff:'Handoff',links:'Stage links'}
