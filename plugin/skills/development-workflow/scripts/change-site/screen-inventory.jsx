import {integrationLink} from './engineering-route.mjs'
import {FilterReset} from './studio-ui.jsx'
import {FullScreen} from './full-screen.jsx'
import React,{useState,useLayoutEffect,useRef,useMemo} from 'react'
import {views,named,names,unique,specLink} from './canvas-model.mjs'
import {coverageChecks,coverageOptions,destination,screenCriteria,screenScope,screenLink} from './experience-model.mjs'
import {recordURL} from './record-links.mjs'
import {statusLabel} from './ui-labels.mjs'
import {requirementsURL} from './requirements-model.mjs'
import {sharedFrames,guidance} from './experience-preview.mjs'
import {assetRows} from './experience-resources.mjs'
import {hasPrototypeFlow} from './prototype-panel.jsx'
import {screenInventory,inventoryURL,inventorySelection,variantsByContext,previewOf,screenConnections} from './screen-list.mjs'
import {Preview,Results} from './screen-results.jsx'
import {ResourceLayout,ResourceSelect,useResourceFilters} from './resource-filters.jsx'

export function ScreenLinks({m,a,v={},device,state,mode,foldable=false}){
 const player=mode==='Prototipe'
 const scope=player?screenScope(m,a.id).scope:null
 const inlineReview=player&&!v.design&&!v.actual&&!v.prototypeImage
 const context={device:device||v.device,state:state||v.state,variant:v.id}
 const url=view=>screenLink(view,a.id,context)
 const doc=specLink(m.docs,a.docId||a.doc)
 const criteria=screenCriteria(m,a)
 const changes=m.content?.changePages?.items?.filter(x=>x.scope?.screens?.includes(a.id))||[]
 const arrow=foldable?<span aria-hidden="true">→</span>:' →'
 const hasLinks=a.featureIds?.length||criteria.length||a.requirement||a.componentIds?.length||a.components?.length||doc||a.evidence
 const links=<>
  {!!a.featureIds?.length&&<div className="xp-links">{a.featureIds.map(id=><a key={id} href={recordURL('features',id,m)}>Feature · {named(m.features,id)}{arrow}</a>)}</div>}
  {criteria.length?<div className="xp-links">{criteria.map(c=><a key={c.id} href={requirementsURL(c.requirementId?{id:c.requirementId}:{q:c.id})}>Requirements · {c.id}{arrow}</a>)}</div>:a.requirement&&<p>{a.requirement}</p>}
  {(a.componentIds?.length||a.components?.length)>0&&<a href={screenLink('Catalog','',{cat_screen:a.id})}>Components · {a.componentIds?.length?names(m.components,a.componentIds):a.components.join(' · ')}{arrow}</a>}
  {doc&&(foldable?<a href={doc}>Specification<span aria-hidden="true">↗</span></a>:<p><a href={doc}>Specification ↗</a></p>)}
  {!player&&a.evidence&&<p>{a.evidence}</p>}
 </>
 const viewsMenu=<div className="xp-actions">
   <a href={url('ScreenMap')}>Screens{arrow}</a>
   {mode!=='Desain'&&<a href={url('Design')}>Design{arrow}</a>}
   {mode!=='Prototipe'&&<a href={url('Prototype')}>Prototype{arrow}</a>}
  </div>
 return <div className="xp-cross">
  {player&&<>
   <h3>Prototype review</h3>
   <p>{a.approval?.at?'Design selected':'No design decision recorded'}{v.designRevision&&<> · <span title={String(v.designRevision)}>{String(v.designRevision).replace(/^([a-f0-9]{10})[a-f0-9]{30,}$/i,'$1…')}</span></>}</p>
   <p>{criteria.length||'No'} linked {criteria.length===1?'criterion':'criteria'} · {scope.cases.length||'No'} linked {scope.cases.length===1?'test':'tests'}</p>
   <small>{scope.evidence.length?scope.evidence.join(' · '):a.evidence?'Screen note available':'No linked evidence'}</small>
  </>}
  {mode!=='Peta layar'&&!inlineReview&&(foldable?
   <details open><summary>Open view</summary>{viewsMenu}</details>:<>{!player&&<h3>Open view</h3>}{viewsMenu}</>)}
  {player&&a.evidence&&<p>{a.evidence}</p>}
  {!player&&!foldable&&links}
  {foldable&&!!hasLinks&&<details open>
   <summary>Related links</summary>
   <div className="xp-references">{links}</div>
  </details>}
  <details className="xp-related">
   <summary>{player?'Testing & related work':'Related work'}</summary>
   {player&&links}
   <div className="xp-actions">
    {!!(m.content?.flow?.nodes?.length||m.studioDetails?.flow)&&<a href={integrationLink({tab:'flow',id:a.id})}>Full-stack canvas{arrow}</a>}
    {['Integration','Testing'].map(view=><a key={view} href={url(view)+'&scope=screen'}>{view}{arrow}</a>)}
    <a href={screenLink('Assets','',{as_screen:a.id})}>Assets{arrow}</a>
    {a.featureIds?.map(id=><a key={id} href={screenLink('Tasks','',{feature:id})}>Tasks · {named(m.features,id)}{arrow}</a>)}
    {changes.map(g=><a key={g.id} href={recordURL('changes',g.id,m)}>Change · {g.title||g.id}{arrow}</a>)}
   </div>
   {!player&&!a.evidence&&<p>No screen evidence note.</p>}
  </details>
 </div>
}

function Detail({m,a,current,assets,onClose}){
 const t=views(a).find(x=>current.viewId?x.id===current.viewId:x.device===current.device&&x.state===current.state)||views(a)[0]
 const {incoming,outgoing}=useMemo(()=>screenConnections(m,a),[m,a])
 const shared=t&&sharedFrames(a,t,assets).length>0
 const context=v=>({device:v.device,state:v.state,variant:v.id})
 const groups=variantsByContext(a)
 const review=t&&(!t.design||!t.actual||t.comparison?.reason)?guidance(a,t,hasPrototypeFlow(a)):''
 const title=t?.actual?'Review capture':!t?.design&&a.options?.length?'Review options':'Review design'
 const prototype=t?.design&&!t?.actual&&coverageChecks.prototype(a)
 const link=(other,action,forward)=>{
  if(!other)return <span>{action.to||'Destination not mapped'}</span>
  const next=destination(other,forward?action.targetDevice||action.device:action.device,forward?action.targetState:action.state,forward?action.targetViewId:null,t,a)
  return <a href={screenLink('ScreenMap',other.id,{device:next.device,state:next.state,variant:next.viewId})}>{other.name}</a>
 }
 return <aside id="xp-detail" aria-label="Screen details" tabIndex={-1}>
  <div className="xp-head"><small>{a.id}</small><button aria-label="Close screen details" onClick={onClose}>Close</button></div>
  <h2>{a.name}</h2>
  <p>{[a.platformId&&named(m.targets,a.platformId),a.roles?.join(' / '),a.route].filter(Boolean).join(' · ')}</p>
  {a.goal&&<p>{a.goal}</p>}
  {t&&previewOf(a,t)&&<Preview a={a} view={t} large/>}
  <dl className="si-facts">
   <dt>Design</dt><dd>{statusLabel(a.designStatus||a.designPhase||'—')}</dd>
   <dt>Implementation</dt><dd>{statusLabel(a.status||'Perlu definisi')}</dd>
   <dt>Visual review</dt><dd>{coverageChecks.verified(a)?'Verified':'Unverified'}</dd>
  </dl>
  {review&&<p className="si-note">{review}</p>}
  {shared&&<p className="si-note">Shared image across variants. <a href={screenLink('Assets','',{as_screen:a.id,as_group:'content'})}>Check usage →</a></p>}
  <div className="xp-actions si-primary">
   <a className={prototype?'':'si-next'} href={screenLink('Design',a.id,t?context(t):{})}>{title} →</a>
   <a className={prototype?'si-next':''} href={screenLink('Prototype',a.id,t?context(t):{})}>{prototype?'Review prototype':'Prototype'} →</a>
  </div>
  <h3>Variants · {views(a).length}</h3>
  {!!a.expectedStates?.length&&<p>Expected states · {a.expectedStates.join(', ')}</p>}
  {!groups.length&&<p>No states yet</p>}
  {groups.map(([name,items])=><div className="si-variants" key={name}>
   <strong>{name}</strong>
   {items.map((x,i)=><a key={x.id||i} aria-current={t===x?'true':undefined} href={screenLink('Design',a.id,context(x))}>
    <span>{x.theme||x.id||'Default'} · {[x.design&&'Design',x.actual&&'Capture',x.prototypeImage&&'Prototype'].filter(Boolean).join(' + ')||'No design yet'}</span><span>→</span>
   </a>)}
  </div>)}
  <h3>Connections</h3>
  {incoming.map(({other,action},i)=><p key={'in'+i}>From {link(other,action,false)} · {action.label||'Action'} {action.targetState}</p>)}
  {outgoing.map(({other,action},i)=><p key={'out'+i}>{[action.state,action.label].filter(Boolean).join(' · ')} → {link(other,action,true)} {action.targetState}</p>)}
  {!incoming.length&&!outgoing.length&&<p>No connections mapped.</p>}
  <p>Layers · {a.layers?.join(' → ')||'Not mapped'}</p>
  <ScreenLinks {...{m,a,v:t,mode:'Peta layar'}}/>
 </aside>
}
const defaults={q:'',role:'',status:'',target:'',feature:'',phase:'',gap:'',layout:'',group:'',sort:''}
export function Screens({m,current,pick}){
 const [state,set]=useResourceFilters('xp',defaults)
 const mobile=()=>matchMedia('(max-width:920px)').matches
 const [closed,close]=useState(()=>new URLSearchParams(location.search).get('xp_panel')==='closed'||mobile()&&!current.id)
 const [extras,show]=useState(false)
 const {entries,gaps,total}=useMemo(()=>screenInventory(m,state),[m,state])
 const selected=entries.find(x=>x.screen.id===current.id)?.screen||entries[0]?.screen
 const assets=useMemo(()=>assetRows(m),[m])
 const root=useRef(null)
 const chosen=inventorySelection(selected,current)
 function update(patch){
  set(patch)
  if(!('layout' in patch||'group' in patch||'sort' in patch))close(mobile())
 }
 useLayoutEffect(()=>{
  const url=inventoryURL(location.href,selected,current)
  if(closed&&selected)url.searchParams.set('xp_panel','closed')
  else url.searchParams.delete('xp_panel')
  if(url.href!==location.href)history.replaceState(history.state,'',url)
  if(selected&&current.id!==selected.id)pick(selected.id,chosen.state,chosen.device,chosen.viewId)
 },[state,selected,current,closed])
 function focusRow(){
  requestAnimationFrame(()=>root.current?.querySelector('.xp-select[aria-current=true]')?.focus())
 }
 function dismiss(){close(true);focusRow()}
 function select(a,paging=false){
  if(a.id!==current.id)pick(a.id)
  if(a.id===current.id&&!closed)document.getElementById('xp-detail')?.scrollTo(0,0)
  close(paging&&mobile())
  if(paging)focusRow()
  else requestAnimationFrame(()=>document.getElementById('xp-detail')?.focus())
 }
 const labels=xs=>xs.map(id=>[id,statusLabel(id)])
 const ids=(xs,list)=>xs.map(id=>[id,named(list,id)])
 const filters=useMemo(()=>[
  ['target','Platform','All platforms',ids(unique(m.screens.map(x=>x.platformId)),m.targets)],
  ['gap','Screen coverage','All coverage',[...coverageOptions,['unmapped','Outside defined flows']]],
  ['role','Role','All roles',unique(m.screens.flatMap(x=>x.roles||[])).map(x=>[x,x])],
  ['status','Status','All statuses',labels(unique(m.screens.map(x=>x.status||'Perlu definisi')))],
  ['feature','Feature','All features',ids(unique(m.screens.flatMap(x=>x.featureIds||[])),m.features)],
  ['phase','Design phase','All phases',labels(unique(m.screens.map(x=>x.designPhase)))]
 ],[m])
 const applied=filters.filter(([key])=>state[key])
 function removeFilter(key){
  update({[key]:''})
  requestAnimationFrame(()=>(root.current?.querySelector('.xp-applied button')||root.current?.querySelector('.xp-filter input'))?.focus({preventScroll:true}))
 }
 const variant=a=>a===selected?{device:chosen.device,state:chosen.state,variant:chosen.viewId}:{}
 const control=([key,label,empty,options])=>options.length>0&&<ResourceSelect key={key} {...{label,empty,options}} value={state[key]} change={value=>update({[key]:value})}/>
 const grid=state.layout==='grid'
 const evidence=m.content.screenEvidence
 return <section className="xp-inventory product-summary" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&!closed&&selected)dismiss()}}>
  <div className="xp-head">
   <h1>Screens</h1>
   <div className="xp-links"><a href={screenLink('Sitemap',selected?.id,selected?variant(selected):{})}>Open sitemap →</a>
    <FullScreen/>
   </div>
  </div>
  {evidence&&<details className="ps-note">
   <summary>Screen evidence · {evidence.sourceMapped!=null&&<>{evidence.sourceMapped} of {evidence.screens} mapped to source · </>}{evidence.code} mapped and marked Done · {evidence.visual} visually verified</summary>
   <p>{evidence.design} approved designs · {evidence.prototype} approved code prototypes · {evidence.implemented} with implementation evidence after approval · {evidence.runtime} with documented runtime passes</p>
   <p>{m.schemaVersion?'Source mapping requires valid source evidence for the screen.':'Legacy projects use recorded source references.'} A route alone cannot establish runtime behavior or visual parity. Counts cover all screens across filters.</p>
  </details>}
  <div className="si-gaps" role="group" aria-label="Coverage within current search and filters">
   {[{gap:'',label:'All screens',count:total},...gaps].map(({gap,label,count})=><button key={gap} aria-pressed={state.gap===gap} onClick={()=>update({gap:state.gap===gap?'':gap})}>{label} <b>{count}</b></button>)}
  </div>
  <div className="xp-filter" data-open={extras}>
   <input type="search" placeholder="Search screens or criteria…" aria-label="Search screens or criteria" value={state.q||''} onChange={e=>update({q:e.target.value})}/>
   {filters.slice(0,2).map(control)}
   <button aria-expanded={extras} onClick={()=>show(!extras)}>{extras?'Hide filters':'Filters'}{applied.length?' · '+applied.length:''}</button>
   {(state.q||applied.length>0)&&<FilterReset onClick={()=>update({...defaults,layout:state.layout,group:state.group,sort:state.sort})}>Reset</FilterReset>}
   <ResourceLayout label="Screen layout" grid={grid} change={layout=>update({layout})}/>
   {extras&&<div className="si-more">{filters.slice(2).map(control)}</div>}
  </div>
  {!!applied.length&&<div className="xp-applied" role="group" aria-label="Active filters">
   {applied.map(([key,label,,options])=>{
    const value=options.find(([id])=>id===state[key])?.[1]||state[key]
    return <button key={key} type="button" onClick={()=>removeFilter(key)} aria-label={'Remove '+label+' filter · '+value}>
     {label} · {value} <span aria-hidden="true">×</span>
    </button>
   })}
  </div>}
  <div className="si-order" data-open={extras}>
   <p role="status">{entries.length} of {m.screens.length} {m.screens.length===1?'screen':'screens'}</p>
   {control(['group','Group screens','No grouping',[['feature','By feature'],['target','By platform'],['role','By role']]])}
   {control(['sort','Sort screens','Project order',[['name','Name A–Z'],['id','Screen ID']]])}
  </div>
  {!selected?<p className="ps-empty">No matching screens. Try another search or reset the filters.</p>:
   <div className="xp-pair" data-open={!closed}>
    <Results {...{m,entries,selected,state,variant}} open={!closed} onSelect={select}/>
    {!closed&&<Detail key={selected.id} m={m} a={selected} current={chosen} assets={assets} onClose={dismiss}/>}
   </div>}
 </section>
}
