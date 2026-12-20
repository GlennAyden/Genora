import {requirementLink} from './workspace-design-model.mjs'
import {designFromWorkspace} from './development-route.mjs'
import React from 'react'
import {useWorkspace,Button,Panel,Row,Records} from './workspace-ui.jsx'
import {link,label,labels} from './workspace-route.mjs'
import {selectable,scope,designLink} from './workspace-design-model.mjs'
import {ScreenThumbnail} from './workspace-design-thumbnail.jsx'
import {useDesignPanels} from './workspace-design-panels.jsx'

export function Specification({s,v,path,missing}){
 const {data,open}=useWorkspace(),panels=useDesignPanels()
 const destination=designFromWorkspace(s,v,missing)
 const screens=data.design.screens.filter(selectable)
 const incoming=screens.filter(t=>t.actions.some(a=>a.to===s.id))
 const outgoing=s.actions.map(a=>({a,target:screens.find(t=>t.id===a.to)}))
 const meta=s.featureIds.map(id=>data.features.items.find(f=>selectable(f)&&f.id===id))
 const navigation=[...incoming.map(t=>({title:'Incoming　·　'+label(t),target:t,detail:'Open source specification'})),
  ...outgoing.map(({a,target})=>({title:labels([a.label,label(target)||a.to]),target,detail:a.result||a.kind||'Open destination'}))]
 const canvas=designLink('Canvas',s.id)
 return <div className="gd-spec">
 <Panel title="Screen specification" action={<a href={path('Preview',s.id,scope(v))}>Open preview　→</a>}>
 <div className="gd-spec-shot"><ScreenThumbnail screen={s}/><div>
 <small>ROUTE</small>{s.route||'—'}<small>ACCESS</small>{labels(s.roles)||'Unspecified'}
 <small>FEATURE</small>{meta.map((f,i)=>f?<a key={i} href={link('Features','Passport',f.id)}>{label(f)}　↗</a>:<span key={i}>{s.featureIds[i]}</span>)}</div></div>
 <p>{s.goal}</p></Panel>
 <Panel title="Layers & states">
 <Row title="Screen layers" detail={labels(s.layers)} onClick={()=>open('Screen layers',<Records rows={s.layers}/>)}/>
 <Row title="States & devices" detail={s.states.length+' states　·　'+labels(s.devices)} onClick={()=>panels.variants(s)}/>
 <Row title="Component usage" detail={labels(s.components)} href={designLink('Library')}/>
 <a href={designLink('Library',null,{section:'Assets'})}>Reference files　↗</a></Panel>
 <Panel title="Navigation" action={<a href={canvas}>Canvas　↗</a>}>
 {navigation.slice(0,2).map(({title,detail,target},i)=><Row key={i} title={title} detail={detail} href={target?path('Specification',target.id):null}/>)}
 <div className="gw-bar"><Button kind="primary" href={designLink('Prototype',s.id,scope(v))}>Run prototype　↗</Button>
 <Button onClick={()=>open('All connections',navigation.map(({title,detail,target},i)=><Row key={i} title={title} detail={detail} href={target?path('Specification',target.id):null}/>))}>All connections　↗</Button></div></Panel>
 <Panel title="Linked work">
 <Row title="Product requirements" detail="User goals, permissions and acceptance criteria" href={requirementLink(s,data.product)}/>
 <Row title="Implementation & tests" detail="Architecture, evidence and handoff" onClick={()=>panels.handoff(s)}/>
 <Row title="Development　/　Design" detail={destination==='?development=all-developments'?'Select a development to review its scope':'Review the scope of the active change'} href={destination}/></Panel>
 </div>
}
