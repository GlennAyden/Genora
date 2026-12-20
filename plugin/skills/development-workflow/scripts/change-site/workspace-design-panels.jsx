import {requirementLink} from './workspace-design-model.mjs'
import React from 'react'
import {useWorkspace,Row,Button,Records,Details,Empty} from './workspace-ui.jsx'
import {link,label,labels,unique} from './workspace-route.mjs'
import {designLink,isPending,metrics,phase,scope,selectable} from './workspace-design-model.mjs'
import {Picture} from './workspace-design-thumbnail.jsx'

const destination=name=>[name,designLink(name)]
const destinations=['Gallery','Screens','Canvas'].map(destination)
const validation=link('Quality','Visual')
const assets=designLink('Library',null,{section:'Assets'})
const review=link('Quality','Review',null,{domain:'Experience'})
const menu=(summary,items,actions=destinations)=><div className="gd-overlay">
 <p>{summary}</p><div>{items.length?items.map(([title,note,action],i)=><Row key={i} title={title} detail={note} {...(typeof action==='function'?{onClick:action}:{href:action})}/>):<Empty/>}</div>
 <footer>{actions.map(([title,action],i)=><Button key={title} kind={i?'':'primary'} {...(typeof action==='function'?{onClick:action}:{href:action})}>{title}</Button>)}</footer></div>

// Panel actions always resolve against the current projection, including filtered inventories.
export function useDesignPanels(){
 const {data,open}=useWorkspace(),d=data.design
 const screens=d.screens.filter(selectable)
 const screen=id=>screens.find(s=>s.id===id)
 const feature=id=>data.features.items.find(f=>selectable(f)&&f.id===id)
 const features=s=>labels(s.featureIds.map(id=>feature(id)||id))
 const variants=(s,mode='Preview',path=designLink)=>open('Variants',menu(label(s)+'　/　'+s.views.length+' variants',
  s.views.map(v=>[labels([v.device,v.state,v.orientation,v.theme]),v.mismatch?'Needs review':v.actual?'Capture on file':v.design?'Reference':'Unavailable',path(mode,s.id,scope(v))]),
  [['Screen record',()=>record(s)],['Compare',path('Compare',s.id)],['Return to preview',path('Preview',s.id)]]))
 const targets=(rows=screens)=>open('Variants by screen',menu('Choose a screen, then select one of its available device and state pairs.',
  rows.filter(selectable).map(s=>[label(s),labels([s.route,features(s)]),()=>variants(s)]),[destination('Screens')]))
 const coverage=(visual=false,rows=screens)=>{
  const [ref,live,captures,verified]=metrics.map(([,test])=>rows.filter(test).length)
  open(visual?'Visual validation':'Screen coverage',menu(visual?verified+' verified screens. A capture alone does not constitute approval.':
   labels([ref+' reference sets',captures+' implementation captures',live+' live prototypes',verified+' verified screens']),
   rows.filter(selectable).map(s=>{
    const v=s.views.find(v=>v.actual)||s.views[0]
    return [label(s),labels([v?.device,v?.actual?'Capture on file':'No capture',phase(s)]),designLink('Compare',s.id,scope(v))]
   }),visual?[['Design review',review],['Test cases',link('Quality','Cases & evidence')],['Knowledge',link('Knowledge')]]:
   [['Unverified',designLink('Screens',null,{filter:'Unverified'})],['Live review',validation],['Screen progress',progress]]))
 }
 const progress=()=>open('Design progress',menu('Review decisions by screen.',screens.map(s=>[label(s),phase(s),designLink(s.options.length?'Exploration':'Preview',s.id)])))
 const changes=()=>open('Recent changes',<Records rows={d.events} select={e=>open(label(e),<Details record={e}/>)}/>)
 const journeys=()=>open('User journeys',menu('Choose a route to inspect its transitions or play it from the starting screen.',[
  ...d.flows.map(f=>[label(f),[f.startId,...f.steps.map(a=>a.to)].map(id=>label(screen(id))||'Unavailable').join(' → '),screen(f.startId)?designLink('Canvas',f.startId,{flow:f.id}):null]),
  ...(!d.flows.length?screens.filter(s=>s.actions.length).map(s=>[label(s),labels(s.actions.map(a=>a.label)),designLink('Canvas',s.id)]):[]),
  ['Start simulation','Follow a mapped journey',designLink('Prototype')],['Role rules',labels(unique(screens.flatMap(s=>s.roles))),link('Product','Users & Roles')],
  ['All connections','Review actions by screen',designLink('Canvas')]]))
 const dashboard=()=>open('Review dashboard',menu('Inspect action items by evidence type.',[
  ['Screen coverage',screens.filter(metrics[0][1]).length+' reference sets · '+screens.filter(metrics[3][1]).length+' verified',()=>coverage()],
  ['Decisions',screens.filter(isPending).length+' awaiting selection',progress],['Journeys',labels(unique(screens.flatMap(s=>s.roles))),journeys],
  ['Missing builds',screens.filter(s=>!metrics[1][1](s)).length+' without a prototype capture',link('Quality','Runtimes')],
  ['Assets','Reference and capture pairs',assets],['Changes','Review by screen',changes]]))
 const devices=()=>open('Device previews',menu('Select a screen target. Workspace simulation is available in Settings.',[
  ...unique(screens.flatMap(s=>s.devices)).map(device=>[device,'Screen targets',designLink('Screens',null,{device})]),
  ['Developer Tools','Preview a workspace size',link('Settings','Developer Tools')]]))
 const map=()=>open('Interaction map',menu('Design',[
  ...['Gallery','Screens','Canvas','Prototype','Library'].map(t=>[t,'',designLink(t)]),
  ['Preview','States and variants',()=>targets()],['Review','Screen coverage and journeys',dashboard],['Visual evidence','Validation',()=>coverage(true)],['Handoff','Choose a screen',()=>choose('Handoff',handoff)]]))
 const choose=(title,action=record,rows=screens)=>open(title,<Records rows={rows.filter(selectable)} select={action}/>)
 const record=s=>open(label(s)+' / Screen record',menu(labels([s.route,s.goal,phase(s)]),[
  ['Product & rules',features(s),requirementLink(s,data.product)],['Layers',labels(s.layers),designLink('Specification',s.id)],
  ['Navigation',labels(s.actions.map(a=>a.label)),designLink('Canvas',s.id)],['States',labels(s.states),()=>variants(s)],
  ['Components & tokens',labels(s.components),designLink('Library')],['Integration',s.route,link('Architecture','Full-stack',s.id)],
  ['Related work',features(s),s.featureIds.length===1&&feature(s.featureIds[0])?link('Features','Passport',s.featureIds[0]):link('Features')],
  ['Verification',phase(s),designLink('Compare',s.id)],['History',s.decision,()=>open('History',<Records rows={d.decisions.filter(x=>x.affectedIds.includes(s.id))}/>)],['Assets','Reference files',assets]],
  [['Specification',designLink('Specification',s.id)],['Compare',designLink('Compare',s.id)],['Handoff',()=>handoff(s)]]))
 const handoff=s=>open(label(s)+' / Implementation handoff',menu(isPending(s)?'Preview only　·　No signed-off reference. Resolve the pending selection before implementation.':phase(s),[
  ['Route',s.route,designLink('Specification',s.id)],['Feature',features(s),s.featureIds.length===1&&feature(s.featureIds[0])?link('Features','Passport',s.featureIds[0]):link('Features')],
  ['Variants',s.views.length+' variants',()=>variants(s)],['Next action',labels(s.actions.map(a=>a.label)),designLink('Canvas',s.id)],
  ['Verification',phase(s),designLink('Compare',s.id)],['Implementation','Review the technical context',link('Architecture','Full-stack',s.id)],
  ['Assets','Reference files',assets],['Decision',s.decision||'No decision recorded',designLink('Exploration',s.id)]],
  [['Review options',designLink('Exploration',s.id)],['Review tasks','?view=Tasks'],['Context Builder','?view=Integration&eng_tab=handoff&scope=screen&screen='+encodeURIComponent(s.id)],['Validation',validation]]))
 const mobile=s=>open('Mobile preview',<div className="gd-mobile-preview"><Picture src={s.views.find(v=>v.device==='Mobile')?.design}/>
 <div><Row title="Screen details" onClick={()=>record(s)}/><Row title="Compare" href={designLink('Compare',s.id,{device:'Mobile'})}/>
 <Row title="Handoff" onClick={()=>handoff(s)}/><Row title="Back to preview" href={designLink('Preview',s.id,{device:'Mobile'})}/></div></div>)
 return {targets,variants,coverage,journeys,progress,dashboard,devices,record,handoff,map,choose,changes,mobile}
}
