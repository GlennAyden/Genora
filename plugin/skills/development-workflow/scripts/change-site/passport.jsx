import {integrationLink} from './engineering-route.mjs'
import {CodeLink} from './code-link.jsx'
import {RouteNotice} from './studio-ui.jsx'
import {Checklist} from './feature-readiness.jsx'
import {readinessLabel} from './feature-action.mjs'
import {assetURL,recordURL,relationship,scopedLink} from './record-links.mjs'
import {prototypeMessage} from './canvas-model.mjs'
import {routeName,viewLabel,statusLabel} from './ui-labels.mjs'
import React,{useLayoutEffect,useState} from 'react'
import {Time} from './studio-time.jsx'
import {featureAnchor,featureRows,readFilters,featureURL} from './feature-model.mjs'
import {Attention,Comparison} from './feature-results.jsx'
import {records,recentEvents} from './product-data.mjs'
import {kindName} from './testing.jsx'
import './passport.css'


const format=(...values)=>values.filter(v=>typeof v==='string'&&v.trim()).join(' · ')
function Block({name,title,children}){
 return <article id={name==='dependencies'?name:undefined} data-passport-section={name} data-focus={{dependencies:'08',lifecycle:'09',requirements:'07'}[name]}><h2>{title}</h2>{children}</article>
}

export function Passport({m}){
 const params=new URLSearchParams(location.search)
 const id=params.get('feature'),f=featureRows(m,id)[0]
 const point=params.get('point')
 const featureLink=key=>featureURL(readFilters(params),key,point,params.get('ft_focus'),params.get('ft_y'))
 const back=featureLink(null)
 const [active,highlight]=useState('overview')
 useLayoutEffect(()=>{
  function indicate(group){
   if(!group)return
   highlight(group.id)
   const nav=document.querySelector('.pa-jump')
   const item=nav?.querySelector('a[href="#'+group.id+'"]')
   if(!item||nav.scrollWidth<=nav.clientWidth)return
   const range=nav.getBoundingClientRect(),r=item.getBoundingClientRect()
   if(r.left<range.left||r.right>range.right)nav.scrollLeft+=(r.left+r.right-range.left-range.right)/2
  }
  function locate(){
   const anchor=document.getElementById(location.hash.slice(1))
   const section=anchor?.closest('.pa-group')
   indicate(section)
   if(!section)return
   anchor.tabIndex=-1
   anchor.focus({preventScroll:true})
   anchor.scrollIntoView({block:'start'})
  }
  locate()
  window.addEventListener('hashchange',locate)
  const groups=[...document.querySelectorAll('.pa-group')]
  let pending
  function track(){
   if(pending)return
   pending=requestAnimationFrame(()=>{
    pending=null
    const edge=document.querySelector('.pa-jump')?.getBoundingClientRect().bottom||0
    if(edge>innerHeight/2)return
    const atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-2
    indicate(atEnd?groups.at(-1):groups.filter(n=>n.getBoundingClientRect().top<=edge+28).at(-1)||groups[0])
   })
  }
  window.addEventListener('scroll',track,{passive:true})
  return ()=>{window.removeEventListener('hashchange',locate);window.removeEventListener('scroll',track);cancelAnimationFrame(pending)}
 },[id])
 const data=f&&m.content?.passports?.[id]
 if(!data)return <section className="home passport"><h1>Feature Passport</h1><RouteNotice href={back} action="← All features">No passport available for {id}.</RouteNotice></section>
 const {scope={},events=[],assetIds=[],decisions=[],constraints=[],lessons=[]}=data
 const index=records(m.content.registry?.entries)
 const assets=records(m.content.assets)
 const pick=type=>(m[type]||[]).filter(x=>scope[type]?.includes(x.id))
 const ref=key=><a key={key} href={recordURL(index.get(key)?.type,key,m)}>{format(key,index.get(key)?.name===key?'':index.get(key)?.name)}</a>
 const refs=(label,ids)=>!!ids?.length&&<div className="pa-refs"><b>{label}</b>{ids.map(ref)}</div>
 const related=items=>items?.length?items.map(({id:k,name,available})=>
  available?<a key={k} href={featureLink(k)+featureAnchor(point)} data-passport-link={k}>{format(k,name)}</a>:
   <span key={k}>{format(k,name)} · No passport</span>):<span>{items?'None linked':'Not recorded'}</span>
 const {rows,findings}=f
 const experience=scope.screens?.length||scope.flows?.length||scope.components?.length||assetIds.length
 const groups=[['overview','Overview'],...(experience?[['experience','Experience']]:[]),['engineering','Engineering'],['validation','Validation'],['history','History & releases']]
 const log=recentEvents(m).filter(e=>events.includes(e.id))
 const changes=f.changes
 const verified=new Set(m.content.verifiedCriteria)
 const history=f.stageHistory
 return <section className="home passport" data-passport={id}>
  <div className="pa-nav"><a href={back}>← All features</a><a href={relationship(id)}>View relationships →</a><a href={'?view=Simulation&id='+encodeURIComponent(id)}>Simulate impact →</a></div>
  <small>{format(id,f.reviewStatus)}</small>
  <h1>{f.name}</h1>
  <CodeLink m={m} area="Passport" feature={id}/>
  {f.problem&&<p>{f.problem}</p>}
  {f.outcome&&<p>{f.outcome}</p>}
  <div className="pa-facts">
   <span>Lifecycle · <b>{f.stage}</b></span>
   <span>Criteria · <b>{f.requirement}</b></span>
   {f.readiness&&<a href="#lifecycle">Readiness · {readinessLabel(f.readiness)}</a>}
  </div>
  <Attention f={f}/>
  <div role="navigation" aria-label="Feature sections" className="pa-jump">{groups.map(([key,title])=>
   <a key={key} aria-current={key===active?'location':undefined} href={'#'+key}>{title}</a>)}</div>
  <div className="pa-group" id="overview"><h2>Overview</h2><div className="pa-grid">
   <Block name="requirements" title="Requirements and rules">
    {f.scope&&<p>{f.scope}</p>}
    {refs('Goals',f.goalIds)}
    {refs('Users',f.roleIds)}
    {f.users&&<p>{f.users}</p>}
    {f.rules&&<p><b>Business rules</b> · {f.rules}</p>}
    {f.requirements.map(x=><div key={x.id} className="pa-row">
     {ref(x.id)}
     {x.text!==index.get(x.id)?.name&&<p>{x.text}</p>}
     {f.criteria.filter(key=>m.criteria?.some(c=>c.id===key&&c.requirementId===x.id)).map(key=><p key={key}>{ref(key)} · {verified.has(key)?'Verified':'Unverified'}</p>)}
    </div>)}
    {!f.requirements.length&&<p>No requirements mapped.</p>}
   </Block>
   <Block name="lifecycle" title="Feature lifecycle">
    <div id="lifecycle" className="pa-stage">{f.stage}</div>
    {[...history].reverse().map(x=><p key={x.id}><Time at={x.at}/><br/>{[x.fromStage,x.toStage].filter(Boolean).join(' → ')} · {ref(x.id)}</p>)}
    {!history.length&&<p>No stage changes recorded.</p>}
    {f.readiness&&<details><summary>Readiness · {readinessLabel(f.readiness)}</summary>
     <Checklist f={f}/>
    </details>}
    {!!scope.tasks?.length&&<b>Tasks</b>}
    {pick('tasks').map(x=><p key={x.id}>{ref(x.id)} · {statusLabel(x.status)}</p>)}
   </Block>
   <Block name="dependencies" title="Feature dependencies">
    <div className="pa-refs"><b>Depends on</b>{related(f.needs)}</div>
    <div className="pa-refs"><b>Used by</b>{related(f.consumers)}</div>
    {f.dependencies&&<p>{f.dependencies}</p>}
   </Block>
  </div></div>
  {!!experience&&<div className="pa-group" id="experience"><h2>Experience</h2><div className="pa-grid">
   <Block name="screens" title="Flows, designs, and prototypes">
    {refs('Flows',scope.flows)}
    {!!scope.screens?.length&&<a href="?view=ScreenMap">All screens →</a>}
    {pick('screens').map(x=><div key={x.id} className="pa-row">
     {ref(x.id)}
     {x.decision&&<p>Decision · {x.decision}</p>}
     <p>{format(x.route,x.designPhase,x.codePrototype?.revision,x.prototypeReason&&prototypeMessage(x.prototypeReason))}</p>
     <div className="pa-nav">{['Wireflow','Desain','Prototipe'].map(view=><a key={view} href={'?view='+routeName(view)+'&screen='+encodeURIComponent(x.id)}>{viewLabel(view)} →</a>)}</div>
    </div>)}
    {!scope.screens?.length&&<p>No linked screens.</p>}
   </Block>
   <Block name="assets" title="Components and assets">
    {refs('Components',scope.components)}
    {!!assetIds.length&&<div className="pa-refs"><b>Linked assets · {assetIds.length}</b>
     {assetIds.map(key=><a key={key} data-passport-asset={key} href={assets.has(key)?assetURL(key,assets.get(key).featureIds?.includes(id)?id:undefined):relationship(key)}>
      {format(index.get(key)?.name,key!==index.get(key)?.name&&key)}
     </a>)}
    </div>}
    {!assetIds.length&&<p>No assets mapped.</p>}
    <div className="pa-nav">
     {!!assetIds.length&&<a href={assetURL(null,id)}>Feature assets · {assetIds.length} →</a>}
     <a href={assetURL()}>All assets →</a>
    </div>
   </Block>
  </div></div>}
  <div className="pa-group" id="engineering"><h2>Engineering</h2><div className="pa-grid">
   <Block name="platform" title="Platforms and permissions">
    {pick('targets').map(t=><p key={t.id}>{ref(t.id)} · {format(t.platform,t.technology)}</p>)}
    {pick('implementations').map(x=><div key={x.id} className="pa-row">
     {ref(x.id)}
     {x.permissions?.map((p,i)=><p key={i}>{format(p.name,p.purpose,p.denied&&'If denied, '+p.denied)}</p>)}
     {x.nativeApis?.length>0&&<p>{x.nativeApis.join(' · ')}</p>}
    </div>)}
    {!scope.targets?.length&&!scope.implementations?.length&&<p>No targets mapped.</p>}
   </Block>
   <Block name="code" title="Code and data">
     {scope.code?.map(path=>{
      const module=data.modules?.find(row=>row.path===path)
      if(!module)return <code key={path}>{path}</code>
      const source=q=>integrationLink({tab:'flow',q})
      return <details key={path} data-code-group={module.group}>
       <summary>{path} · {module.group}{module.bridge?' · Bridge':''}</summary>
       <p>Suggested group · {module.targets.join(', ')||'Target not recorded'}</p>
       <a href={source(module.id)}>Open declaration · {module.id}</a>
       {module.refs.map((r,i)=><p key={i}><a href={source(r.peer)}>{r.side} · {r.kind} · {r.peer}</a> {r.confidence}{r.line?' · Site line '+r.line:''}</p>)}
       {module.more&&<small>More links available in Code relationships.</small>}
      </details>
     })}
    {refs('Services',scope.services)}
    {refs('Database entities',scope.entities)}
    {refs('Bindings',scope.bindings)}
    {!scope.code?.length&&<p>No source files mapped.</p>}
   </Block>
   <Block name="contracts" title="APIs and access">
    {f.contract&&<p>{f.contract}</p>}
    {pick('endpoints').map(x=><div key={x.id} className="pa-row">{ref(x.id)}
     <code>{format(x.method,x.path,x.handler)}</code>
     <p>{format(x.contract,x.access,x.authentication)}</p>
    </div>)}
    {!scope.endpoints?.length&&<p>No linked operations.</p>}
   </Block>
  </div></div>
  <div className="pa-group" id="validation"><h2>Validation</h2><div className="pa-grid">
   <Block name="testing" title="Tests and regressions">
    {!rows.length&&<p>No test types mapped.</p>}
    {rows.map(row=><p key={row.kind}>{kindName(row.kind)} · {statusLabel(row.status)} · {row.caseIds.length} {row.caseIds.length===1?'case':'cases'}</p>)}
    {findings.filter(x=>!f.platforms.some(p=>p.id===x.platformId)).map(x=><p key={x.id}>{ref(x.id)} · {format(x.state,x.regressionCaseId)}</p>)}
    <a href={scopedLink("Testing",id)}>Testing and coverage →</a>
   </Block>
   <Block name="comparison" title="Latest results by target">
    <Comparison f={f} implementations={pick('implementations')} refLink={ref}/>
    {!f.runs.length&&<p>No results recorded.</p>}
   </Block>
  </div></div>
  <div className="pa-group" id="history"><h2>History &amp; releases</h2><div className="pa-grid">
   <Block name="decisions" title="Decisions and documents">
    <a href="?view=Memory">Explore project memory →</a>
    {f.decision&&<p>{f.decision}</p>}
    {refs('Decisions',decisions)}
    {refs('Constraints',constraints)}
    {refs('Lessons',lessons)}
    {!decisions.length&&!f.decision&&<p>No decisions recorded.</p>}
    {refs('Related documents',scope.documents)}
    {f.documentation&&<p>{f.documentation}</p>}
    {f.risks&&<p>{f.risks}</p>}
   </Block>
   <Block name="changes" title="Change history">
    {changes.map(g=><p key={g.id}><a href={recordURL('changes',g.id)}>{format(g.id,g.title)}</a></p>)}
    {log.map(x=><p key={x.id}>Event · {ref(x.id)}<br/><small><Time at={x.at}/> {x.version}</small></p>)}
    {!changes.length&&!log.length&&<p>No changes recorded.</p>}
   </Block>
   <Block name="releases" title="Releases and evidence">
    {pick('releases').map(x=><p key={x.id}>{ref(x.id)} · {format(x.platformId,x.environment,x.status,x.artifact)}</p>)}
    {!scope.releases.length&&<p>No linked releases.</p>}
    {pick('evidence').map(x=><p key={x.id}>{ref(x.id)} · {format(x.environment,m.content.evidenceState?.[x.id])}</p>)}
    {!scope.evidence.length&&<p>No evidence mapped.</p>}
   </Block>
  </div></div>
 </section>
}
