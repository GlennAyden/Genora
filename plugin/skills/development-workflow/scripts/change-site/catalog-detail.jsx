import React,{useMemo,useState} from 'react'
import {named,views} from './canvas-model.mjs'
import {screenLink} from './experience-model.mjs'
import {assetRows,related} from './experience-resources.mjs'
import {InspectImage} from './design-viewer.jsx'
import {ResourceInspector} from './resource-filters.jsx'
import {catalogVariants,tokenSample} from './catalog-model.mjs'

export function TokenSample({token}){
 const style=tokenSample(token)
 return <span className="ec-sample" data-type={token.group} aria-hidden="true">
  {style?<span style={style}>{style.fontSize||style.fontFamily?'Aa':null}</span>:<b>{token.group==='Typography'?'Aa':'—'}</b>}
 </span>
}

export function Copy({label,text}){
 const [message,set]=useState('')
 async function copy(){
  try{await navigator.clipboard.writeText(text);set('Copied')}
  catch{set('Select the text above to copy manually.')}
 }
 return <div className="ec-copy"><button onClick={copy}>Copy {label}</button><small role="status">{message}</small></div>
}

function ScreenUse({m,s,method,variantsByScreen,chooseVariant}){
 const list=views(s)
 const choice=variantsByScreen.get(s.id)||''
 const options=catalogVariants(list)
 const selected=choice&&options.find(x=>x.value===choice)
 const v=list.length===1?list[0]:selected?.view
 const selectable=options.some(x=>x.value)
 const params=v?{variant:v.id,state:v.state,device:v.device}:{}
 const target=s.platformId&&named(m.targets,s.platformId)
 return <div className="ec-destination">
  <a href={screenLink('ScreenMap',s.id,params)}>{s.name||s.id} →</a>
  <small>{[s.id,target,method==='ID'?'Matched by ID':method].filter(Boolean).join(' · ')}</small>
  {list.length>1&&<select aria-label={'Variant for '+s.name} value={selected?.value||''} disabled={!selectable} onChange={e=>chooseVariant(s.id,e.target.value)}>
   <option value="">Screen default</option>
   {options.map(({view:item,value},i)=><option key={value||i} value={value} disabled={!value}>
    {[item.device,item.state,item.theme,item.orientation,item.id].filter(Boolean).join(' · ')}
   </option>)}
  </select>}
  {list.length>1&&!selectable&&<small>Only the screen default is available. These views have no unique ID or device and state pair.</small>}
  <div className="ec-links">
   <a href={screenLink('Design',s.id,params)}>Design →</a>
   <a href={screenLink('Prototype',s.id,params)}>Prototype →</a>
   <a href={screenLink('Assets','',{as_screen:s.id})}>Screen assets →</a>
  </div>
 </div>
}

function ComponentDetails({m,row,index,openToken,variantsByScreen,chooseVariant}){
 const {c,code,tokenDetails,states,variants,mapped,screens,uncertain,preview,mapping}=row
 const assets=useMemo(()=>preview?assetRows(m).filter(a=>a.preview===preview):[],[m,preview])
 return <>
  <small>{[c.id,row.category].filter(Boolean).join(' · ')}</small>
  <h2>{c.name}</h2>
  {c.note&&<p>{c.note}</p>}
  {preview&&<><InspectImage className="ec-preview" src={preview} title={c.name}/>
   <div className="ec-links">
    <a href={preview} target="_blank" rel="noreferrer">Original image ↗</a>
    {assets.length>0&&<a href={screenLink('Assets','',{as_q:assets[0].hash})}>Matching assets →</a>}
   </div></>}
  {mapped&&row.stable&&<div className="ec-links"><a href={related(c.id)}>View relationships →</a></div>}
  {[[states,'States'],[variants,'Variants']].map(([items,title])=>items.length>0&&<div key={title}>
   <h3>{title}</h3><div className="ec-tags">{items.map((value,i)=><span key={i}>{value}</span>)}</div>
  </div>)}
  {!!tokenDetails.length&&<><h3>Design tokens</h3>{tokenDetails.map((t,i)=>index.byToken.has(t.name)?
   <button key={i} className="ec-ref" onClick={()=>openToken(t)}><TokenSample token={t}/><span>{t.name}<code>{t.value}{t.unit}</code></span></button>:
   <p key={i}>{t.name} · Token not found</p>)}</>}
  {!!code.length&&<><h3>Source</h3>{code.map(path=><code key={path}>{path}</code>)}</>}
  <h3>Screen usage · {screens.length}</h3>
  {!screens.length&&!uncertain.length&&<p>No screen mapping recorded.</p>}
  {screens.map((s,i)=><ScreenUse key={s.id||i} {...{m,s,variantsByScreen,chooseVariant}} method={mapping.get(s)}/>)}
  {!!uncertain.length&&<><h3>Needs review</h3><p>Several components share this name. These screens are excluded from usage counts.</p>
   {uncertain.map(s=><p key={s.id}><a href={screenLink('ScreenMap',s.id)}>{s.name} · {s.id} →</a></p>)}</>}
 </>
}

function TokenDetails({m,token,linked,linkedScreens,openComponent,variantsByScreen,chooseVariant}){
 const value=token.value+(token.unit||'')
 return <>
  <small>{[...new Set([token.group,token.type,token.theme].filter(Boolean))].join(' · ')}</small>
  <h2>{token.name}</h2><Copy label="name" text={token.name}/>
  <div className="ec-value"><TokenSample token={token}/><code>{value}</code></div>
  <Copy label="value" text={value}/>
  <h3>Components · {linked.length}</h3>
  {linked.length?linked.map(row=><button key={row.key} className="ec-ref" onClick={()=>openComponent(row)}>
   {row.c.name}{row.c.id?' · '+row.c.id:''} →
  </button>):<p>No component references recorded.</p>}
  {!!linkedScreens.length&&<><h3>Linked screens · {linkedScreens.length}</h3>
   {linkedScreens.map(s=><ScreenUse key={s.id} {...{m,s,variantsByScreen,chooseVariant}}/>)}</>}
 </>
}

export function CatalogDetail({close,selected,tokenMode,...rest}){
 return <ResourceInspector title={tokenMode?'Token details':'Component details'} close={close}>
  {tokenMode?<TokenDetails token={selected} {...rest}/>:<ComponentDetails row={selected} {...rest}/>}
 </ResourceInspector>
}
