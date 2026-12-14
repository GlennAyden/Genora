import {useResultWindow,windowGroups} from './result-window.jsx'
import {FilterReset,SearchField,EmptyState} from './studio-ui.jsx'
import {matchReason} from './feature-index.mjs'
import {inScope} from './feature-action.mjs'
import React,{useMemo,useState,useLayoutEffect} from 'react'
import {FeatureContext} from './feature-context.jsx'
import {featureDefaults,hasFeatureFilters,featureAnchor,featureRows,metrics,readFilters,featureURL,distinct,selectFeatures} from './feature-model.mjs'
import {TestSummary} from './feature-results.jsx'
import {Details} from './feature-details.jsx'
import './feature-list.css'

function Controls({items,state,update,point}){
 const options=fn=>distinct(items.flatMap(fn)).sort()
 const targets=new Map(items.flatMap(f=>f.platforms.map(t=>[t.id,t.name])))
 const filters=[
  ['platform','Platform',[...targets.keys()],targets],
  ['role','Role',options(f=>f.roles)],
  ['stage','Lifecycle',items.some(f=>f.lifecycle)?options(f=>f.stage):[]],
  ['verification','Verification',options(f=>f.verification)],
  ['issues','Issues',options(f=>f.issues)],
  ['dependency','Dependencies',options(f=>f.dependencies)]
 ].filter(([key,,values])=>values.length||state[key])
 const control=([key,label,values,labels],empty=label)=> <select key={key} aria-label={label} value={state[key]} onChange={e=>update({[key]:e.target.value})}>
  <option value="">{empty}</option>
  {distinct([...values,state[key]]).map(v=><option value={v} key={v}>{labels?.get(v)||v}</option>)}
 </select>
 const [show,toggle]=useState(()=>filters.slice(1).some(([k])=>state[k])||!!state.group&&state.group!==featureDefaults(point).group)
 const q='Search features, linked IDs or criteria'
 const known=items.filter(f=>f.lifecycle).length
 const anyFilter=hasFeatureFilters(state,point)
 return <>
  <div className="ft-kpis ui-metrics" role="group" aria-label="Filter by feature status">
   {Object.entries(metrics).map(([key,label])=><button key={key} data-metric={key} disabled={key==='progress'&&!known&&state.metric!==key} aria-pressed={(state.metric||'all')===key}
    onClick={()=>update({metric:key==='all'||key===state.metric?'':key})}>
    <strong>{key==='progress'&&!known?'—':items.filter(f=>f.flags[key]).length}</strong><span>{key==='progress'?'Lifecycle · '+label:label}</span>
    {key==='progress'&&known<items.length&&<small>{known?items.length-known+' not recorded':'Not recorded'}</small>}
   </button>)}
  </div>
  <div className="ps-actions">
   <SearchField label={q} placeholder={q+'…'} value={state.q} onChange={e=>update({q:e.target.value})}/>
   {filters.length>0&&control(filters[0])}
   {(filters.length>1||items.length>1)&&<button aria-expanded={show} aria-controls="ft-more" onClick={()=>toggle(!show)}>Filters {filters.slice(1).filter(([k])=>state[k]).length||''} {show?'−':'+'}</button>}
   {items.length>1&&control(['sort','Sort',['attention','name','id'],new Map([['attention','Needs attention first'],['name','Name'],['id','ID']])],'Project order')}
   {anyFilter&&<FilterReset className="ps-clear" onClick={()=>update(featureDefaults(point))}>Reset</FilterReset>}
  </div>
  <div id="ft-more" hidden={!show}>{show&&<div className="ps-actions">
   {filters.slice(1).map(f=>control(f))}
   {items.length>1&&control(['group','Group by',['stage','verification'],new Map([['stage','By lifecycle'],['verification','By verification']])],'No grouping')}
  </div>}</div>
 </>
}

function FeatureTable({rows,shownRows,label,model,open,state,update,point}){
 const lifecycle=rows.some(x=>x.lifecycle)||point==='09'
 const platforms=rows.some(x=>x.platforms.length)
 const anchor=featureAnchor(point)
 const headings=anchor?['Feature',...(point==='08'?['Depends on','Used by']:['Activity','Review & readiness']),'Validation','Preview']:
  ['Feature',platforms&&'Platforms',lifecycle&&'Lifecycle','Criteria','Latest tests','Preview'].filter(Boolean)
 return <table role="table" className="ft-table" data-topic={point} aria-label={label||'Features'}>
  {label&&<caption>{label} · {rows.length}</caption>}
  {point==='09'&&<colgroup>{headings.map(h=><col key={h}/>)}</colgroup>}
  <thead role="rowgroup"><tr role="row">{headings.map(h=><th role="columnheader" scope="col" key={h}>{h}</th>)}</tr></thead>
  <tbody role="rowgroup">{shownRows.map(f=>{
   const shown=state.preview===f.id
   const href=featureURL(state,f.id,point,f.id)
   function remember(event){
    const control=event.target.closest('a,button')
    if(!control||control.hasAttribute('data-detail')||control.getAttribute('aria-expanded')!==null)return
    const origin=control.closest('.ft-preview')?
     control.dataset.passportLink?'passport':control.classList.contains('ft-next')?'action':
     'item-'+[...event.currentTarget.querySelectorAll('a,button')].indexOf(control):
     control.classList.contains('ft-results')?'validation':control.dataset.passportLink?'name':
     'row-'+[...event.currentTarget.querySelectorAll('a,button')].indexOf(control)
    const saved={...state,origin}
    history.replaceState(history.state,'',featureURL(saved,null,point,f.id,scrollY))
    if(control.tagName==='A'&&control.href.includes('view=FeaturePassport'))
     control.href=featureURL(saved,control.dataset.destination||f.id,point,f.id,scrollY)+control.hash
   }
   const match=matchReason(f,state.q)
   const issues=f.open.filter(x=>inScope(x,state.platform))
   const targets=f.platforms.filter(t=>!state.platform||t.id===state.platform)
   return <React.Fragment key={f.id}>
    <tr role="row" className="ft-entry" onClickCapture={remember} data-open={shown}>
     <th role="rowheader" scope="row"><a href={href+anchor} data-passport-link={f.id}>{f.name}</a>
      <small>{[f.id,...f.roles].join(' · ')}</small>
      {match&&<small className="ft-match">{match}</small>}
      {anchor&&lifecycle&&state.group!=='stage'&&<small className="ft-stage">{f.stage}</small>}
      {anchor&&platforms&&<small>{targets.map(t=>t.name).join(' · ')||'Platform not recorded'}</small>}
      {!shown&&issues.length>0&&<small className="ft-risk">{issues.length} open {issues.length===1?'finding':'findings'}</small>}
      {!shown&&f.work.some(t=>t.status==='Blocked'&&inScope(t,state.platform))&&<small className="ft-risk">Blocked tasks</small>}
     </th>
     {anchor?<FeatureContext feature={f} {...{state,href,point}}/>:<>
     {platforms&&<td role="cell" data-label="Platforms">{targets.map(t=>t.name).join(' · ')||'Not recorded'}</td>}
     {lifecycle&&<td role="cell" data-label="Lifecycle">{f.stage}</td>}
     <td role="cell" data-label="Criteria">{f.requirement}</td>
     </>}
     <td role="cell" data-label={anchor?'Validation':'Latest tests'}>
      {anchor&&<small className="ft-criteria">Criteria · {f.requirement}</small>}
      <TestSummary platform={state.platform} feature={f} href={href+'#validation'}/></td>
     <td role="cell"><button aria-expanded={shown} aria-label={'Quick view · '+f.name} aria-controls={shown?'feature-'+f.id:undefined} title={'Feature details · '+f.name}
      onClick={()=>update({preview:shown?'':f.id})}>Quick view {shown?'−':'+'}</button>
      {point==='08'&&<a className="ft-simulate" aria-label={'Simulate impact · '+f.name} href={'?view=Simulation&id='+encodeURIComponent(f.id)}>Simulate impact →</a>}
     </td>
    </tr>
    {shown&&<tr role="row"><td role="cell" colSpan={headings.length} className="ft-preview" onClickCapture={remember}>
     <Details feature={f} {...{model,open,href,state,update}}/>
    </td></tr>}
   </React.Fragment>
  })}</tbody>
 </table>
}

export function FeatureList({model,open}){
 const params=new URLSearchParams(location.search),point=params.get('point')
 const items=useMemo(()=>featureRows(model),[model])
 const [state,set]=useState(()=>readFilters(params))
 const groups=useMemo(()=>selectFeatures(items,state),[items,state])
 const ids=[...groups.values()].flatMap(rows=>rows.map(f=>f.id))
 const unavailable=state.preview&&!ids.includes(state.preview)
 const count=ids.length
 const page=useResultWindow('features',ids,[params.get('ft_focus'),state.preview],'.ft-entry [data-passport-link]')
 useLayoutEffect(()=>{
  const id=params.get('ft_focus')
  if(!id&&state.preview){
   document.getElementById('feature-'+state.preview)?.scrollIntoView({block:'nearest'})
  }
  if(id){
   const link=[...document.querySelectorAll('.ft-entry [data-passport-link]')].find(a=>a.dataset.passportLink===id)
   const row=link?.closest('.ft-entry')
   const preview=row?.dataset.open==='true'?row.nextElementSibling:null
   const source=state.origin
   const control=source==='passport'?preview?.querySelector('[data-passport-link]'):
    source==='action'?preview?.querySelector('.ft-next'):
    source==='validation'?row?.querySelector('.ft-results'):
    source.startsWith('row-')?row?.querySelectorAll('a,button')[Number(source.slice(4))]:
    source.startsWith('item-')?preview?.querySelectorAll('a,button')[Number(source.slice(5))]:null
   const target=control||link
   target?.focus({preventScroll:true})
   if(target&&params.has('ft_y'))window.scrollTo(0,Number(params.get('ft_y'))||0)
   else target?.scrollIntoView({block:'nearest'})
  }
 },[])
 function update(patch){
  const next={...state,origin:'',...patch}
  if('preview' in patch)next.detail=''
  if(next.preview&&!('detail' in patch)){
   const selected=items.find(f=>f.id===next.preview)
   if(!selected||![...selectFeatures([selected],next).values()].some(rows=>rows.length)){
    next.preview=''
    next.detail=''
   }
  }
  history.replaceState(history.state,'',featureURL(next,null,point))
  set(next)
 }
 return <div className="ft-content">
  <Controls {...{items,state,update,point}}/>
  <p className="ft-count" role="status">{count} of {items.length} {items.length===1?'feature':'features'}</p>
  {(unavailable||(!state.preview&&state.detail))&&<p className="ps-empty" role="status">
   {unavailable?'Quick view unavailable in these results · '+state.preview:'Select a feature to view this detail.'} <button onClick={()=>update({preview:''})}>Dismiss</button>
  </p>}
  <div ref={page.ref} className="ps-list ft-list" data-focus="07 08 09">
   {count?windowGroups(groups,page.limit,group=>group[1]).map(([[label,rows],shownRows])=><FeatureTable key={label} shownRows={shownRows} {...{label,rows,model,open,state,update,point}}/>):
    <EmptyState className="ps-empty" title="No matching features." onReset={()=>update(featureDefaults(point))}>Try another name, ID or criterion.</EmptyState>}
   {page.more}
  </div>
 </div>
}
