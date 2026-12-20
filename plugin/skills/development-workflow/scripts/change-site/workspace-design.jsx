import React,{useMemo,useState} from 'react'
import {useWorkspace,PageHead,Button,Panel,Row,Records,Meter,Empty,Select,Pager} from './workspace-ui.jsx'
import {link,label,labels} from './workspace-route.mjs'
import {ScreenView} from './workspace-screen.jsx'
import {ScreenThumbnail} from './workspace-design-thumbnail.jsx'
import {useDesignPanels} from './workspace-design-panels.jsx'
import {designLink,inventory,phase,isPending,metrics,selectable,assetsFirst} from './workspace-design-model.mjs'
import {useDesignTools} from './workspace-design-actions.jsx'
import {Canvas,Library,Prototype,ScreenPicker} from './workspace-design-tools.jsx'
const tabs=['Gallery','Screens','Canvas','Prototype','Library']
const toolsTabs=['Canvas','Library','Prototype']
const subtitle={Gallery:'Visual overview',Screens:'Screen inventory',Canvas:'Navigation and journeys',Prototype:'Interactive simulation',Library:'Design library'}

function Progress({rows,d}){
 const panels=useDesignPanels()
 const pending=rows.filter(isPending),count=pending.length
 const mobile=rows.find(s=>s.views.some(v=>v.device==='Mobile'&&!v.comparison?.verified))
 const verified=rows.filter(metrics[3][1]).length
 const progress=panels.progress
 const first=pending[0]
 return <><div className="gw-coverage">{metrics.map(([title,test,yes,no])=>{
 const hits=rows.filter(test)
 const action=title==='Reference designs'?()=>panels.targets(rows):title==='Captures'?()=>panels.coverage(false,rows):null
 const Tag=action?'button':'a'
 return <Tag key={title} className="gw-panel" onClick={action} href={action?undefined:designLink(title==='Live prototypes'?'Prototype':'Screens',null,title==='Live prototypes'?{}:{filter:title})}>
 {title}<div className="gw-between"><strong>{hits.length} / {rows.length}</strong><small className={hits.length?'gd-ok':'gd-gap'}>{!rows.length?'—':hits.length?yes:no}</small></div><Meter percent={rows.length?100*hits.length/rows.length:0}/></Tag>
 })}</div><div className="gd-panels">
 <Panel title="Pending decisions" action={<button onClick={progress}>All {rows.length} →</button>}>
 {first&&<Row title={'Choose a '+label(first).toLowerCase()+' design'} detail={first.options.length?'Exploration　·　'+first.options.length+' options':phase(first)} href={designLink(first.options.length?'Exploration':'Preview',first.id)}/>}
 {mobile&&mobile.views.some(v=>v.device==='Mobile'&&!v.comparison?.verified)&&<Row title="Review mobile layout" detail={'Design issue　·　'+label(mobile)} onClick={()=>panels.mobile(mobile)}/>}
 {verified<rows.length&&<Row title="Check visual evidence" detail={verified?'Design issue　·　'+(rows.length-verified)+' unverified screens':'Design issue　·　No verified screens'} onClick={()=>panels.coverage(true,rows)}/>}
 {!count&&verified===rows.length&&<Empty/>}</Panel>
 <Panel title="Design activity" action={<button onClick={panels.changes}>Recent changes →</button>}>
 <Row title="Design progress" detail={count+' screens awaiting selection'} onClick={progress}/>
 <Row title="User journeys" detail={d.flows.length?d.flows.length+' flows on Canvas':'View connected screens on Canvas'} onClick={panels.journeys}/>
 <Row title="Review Experience" detail="Design documents and review findings" href={link('Quality','Review',null,{domain:'Experience'})}/></Panel></div></>
}

function Inventory({d,view,gallery,change,path,search}){
 const {params,open,go}=useWorkspace(),panels=useDesignPanels()
 const filters=()=>open('Filter screens',<>{[...metrics.map(([k])=>k),'Pending decisions','Unverified'].map(k=><Row key={k} title={k} onClick={()=>change({filter:k})}/>)}<Button onClick={()=>change({q:'',filter:'',device:'',group:'',sort:''})}>Reset</Button></>)
 const {rows,q,groupOf,feature,device}=view
 const list=!gallery&&params.get('layout')==='list'
 const size=gallery?3:24
 const start=gallery?0:Math.max(0,Math.min(Math.floor((rows.length-1)/size)*size,parseInt(params.get('offset'),10)||0))
 return <div className="gd-inventory">
 {!gallery&&<div className="gw-bar gd-filters">
 <input type="search" aria-label="Find a screen" placeholder="Find a screen or route" value={q} onChange={e=>search(e.target.value)}/>
 <Button onClick={filters}>Filters</Button>
 <Select label="Sort" options={[[ '', 'Project order'],['name','Name']]} value={params.get('sort')||''} onChange={sort=>change({sort})}/>
 <Button onClick={()=>panels.coverage(false,rows)}>Coverage　↗</Button>
 <Button kind={!list?'selected':''} onClick={()=>change({layout:null})}>Grid</Button><Button kind={list?'selected':''} onClick={()=>change({layout:'list'})}>List</Button></div>}
 <div className="gw-between"><h2>{gallery?'Screen gallery':'Screens　·　'+rows.length+' of '+d.screens.length}</h2>
 {gallery?<a href={path('Screens')}>View all {rows.length} screens　→</a>:<button onClick={()=>change({group:'Stage'})}>Group by stage　↗</button>}</div>
 {!rows.length&&<Empty state={d.availability.screens}>{d.hasUI===false?'This project has no user interface.':d.screens.length?<Button href={designLink(gallery?null:'Screens')}>No matching screens · Reset</Button>:null}</Empty>}
 <div className={list?'gd-list':'gw-cards'}>{rows.slice(start,start+size).map((s,i)=>{
  const href=path('Preview',s.id,{device,sourceDevice:device,from:gallery?'gallery':'screens'})
  const subtitle=labels(gallery?[feature(s),s.route]:[s.route,feature(s)])||s.id
  if(!selectable(s))return <div className="gw-panel" key={'unknown-'+i}>{label(s)}<Empty>Ambiguous screen</Empty></div>
  return <React.Fragment key={s.id||i}>{view.group&&(!i||groupOf(s)!==groupOf(rows[start+i-1]))&&<h3 className="gd-group">{groupOf(s)||'Ungrouped'}</h3>}
  {list?<Row title={label(s)} detail={subtitle} href={href} note={phase(s)}/>:
  <a className="gw-panel gw-card" href={href}><ScreenThumbnail screen={s}/><div className="gw-between"><h3>{label(s)}</h3><span>{phase(s)}</span></div>
  <div className="gw-between"><small>{subtitle}</small><small>{s.devices.length} {s.devices.length===1?'device':'devices'}</small></div></a>}</React.Fragment>
 })}
 {!gallery&&rows.length>0&&<Panel css="gd-screen-info" title="Screen details">
 <Row title="Specifications" detail="Routes, roles and components" onClick={()=>panels.choose('Specifications',s=>go(path('Specification',s.id,{from:'screens'})),rows)}/>
 <Row title="Screen coverage" detail="Check capture and verification gaps" onClick={()=>panels.coverage(false,rows)}/>
 <Row title="Related work" detail="Features, tests and development" onClick={()=>panels.choose('Related work',panels.record,rows)}/></Panel>}</div>
 {!gallery&&<Pager start={start} set={offset=>change({offset})} size={size} total={rows.length}/>}
 {gallery&&rows.length>0&&<Progress d={d} rows={rows}/>}</div>
}

export default function Design(){
 const {data,tab,item,open,params,go}=useWorkspace(),d=data.design
 const features=useMemo(()=>new Map(data.features.items.filter(selectable).map(f=>[f.id,f])),[data])
 const [query,setQuery]=useState(null)
 const q=query?.params===params?query.value:params.get('q')||''
 const view=useMemo(()=>inventory(d.screens,new URLSearchParams({...Object.fromEntries(params),q}),features),[d,params,q,features])
 const panels=useDesignPanels()
 const actionsForTools=useDesignTools()
 const selected=d.screens.find(s=>s.id===item&&selectable(s))
 const active=tabs.includes(tab)?tab:item?'Screens':assetsFirst(data)?'Library':'Gallery'
 const prototype=active==='Prototype',gallery=active==='Gallery',toolsPage=toolsTabs.includes(active)
 const current=selected||(!item&&prototype?d.screens.find(selectable):null)
 const detail=!!current&&!toolsPage
 const {devices,device,group,filter}=view
 function path(next,id,patch={}){
  const carry=Object.fromEntries(['q','filter','group','sort','offset','layout','device','from'].map(k=>[k,params.get(k)]))
  return designLink(next,id,{...carry,sourceDevice:params.get('sourceDevice'),q,...patch})
 }
 const change=patch=>go(path(gallery?null:'Screens',null,{offset:null,...patch}))
 const picker=mode=>open('Choose screen',<ScreenPicker mode={mode}/>)
 const map=()=>open('Design map',tabs.map(k=><Row key={k} title={k} href={designLink(k)}/>))
 const actions=<>{detail?<Button href={path(params.get('from')==='gallery'?null:'Screens',null,{device:params.get('sourceDevice')||null})}>‹　Back</Button>:prototype?<Button onClick={()=>picker('Prototype')}>Choose screen</Button>:!toolsPage&&<>
 {gallery&&<Button onClick={panels.map}>Interaction map</Button>}
 <Button onClick={()=>panels.targets()}>Targets</Button><Button onClick={panels.dashboard}>Review</Button>
 <Button onClick={panels.devices}>Devices</Button></>}
 <Button href={link('Architecture')}>Project map　↗</Button><Button onClick={map}>Design map　↗</Button></>
 const tools=detail?<><Button onClick={()=>panels.record(current)}>Record</Button>
 <Button onClick={()=>panels.variants(current,tab,path)}>Variants</Button>
 <Button onClick={()=>panels.handoff(current)}>Handoff</Button></>:toolsPage?
 <>{active==='Library'?<><Button onClick={actionsForTools.groups}>Group files</Button><Button onClick={actionsForTools.usage}>Usage map</Button><Button onClick={actionsForTools.integrity}>Integrity</Button></>:
 prototype?<><Button onClick={()=>actionsForTools.scenarios(current)}>Run a journey</Button><Button onClick={()=>actionsForTools.scenarios(current,true)}>Exceptions</Button><Button onClick={()=>open('Build states',<><Row title="Live prototypes" onClick={panels.dashboard}/><Row title="Captures" onClick={()=>panels.coverage(true)}/><Row title="Runtimes" href={link('Quality','Runtimes')}/></>)}>Build states</Button></>:
 <><Button onClick={()=>picker('Canvas')}>Focus</Button><Button onClick={()=>actionsForTools.zoom(selected||d.screens.find(selectable))}>Zoom & pan</Button><Button onClick={()=>actionsForTools.connections(selected)}>Legend</Button></>}</>:
 <><Select label="Devices" value={device} options={[[ '', 'All '+d.screens.length+' screens'],...devices]} onChange={device=>change({device})}/>
 <Select label="Group by" value={group} options={['','Stage','Roles','Feature'].map(s=>[s,s||'Group by'])} onChange={group=>change({group})}/>
 <Select label="More filters" value={filter} options={[[ '', 'More filters'],...metrics.map(x=>x[0]),'Pending decisions','Unverified']} onChange={filter=>change({filter})}/></>
 const missing=item&&!selected&&active!=='Library'
 return <><PageHead {...{tabs,active,actions,tools}} detail={detail?labels(['Screens',current.name,tab]):subtitle[active]}/>
 {missing?<Empty>Screen unavailable　<a href={designLink('Screens')}>All screens</a></Empty>:active==='Library'?<Library key={params.get('section')||'library'}/>:active==='Canvas'?<Canvas selected={selected}/>:prototype?<Prototype screen={current}/>:current?<ScreenView s={current} tab={tab||'Preview'} path={path}/>:<Inventory d={d} {...{view,gallery,change,path}} search={value=>setQuery({params,value})}/>}</>
}
