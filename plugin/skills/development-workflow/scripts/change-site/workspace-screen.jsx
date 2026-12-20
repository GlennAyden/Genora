import React,{useState} from 'react'
import {useWorkspace,Button,Panel,Row,Details,Empty,Select,Records} from './workspace-ui.jsx'
import {link,label,labels,safeMedia} from './workspace-route.mjs'
import {useDesignPanels} from './workspace-design-panels.jsx'
import {Specification} from './workspace-design-specification.jsx'
import {selection,scope,variantName,designLink,phase,optionImage,selectable} from './workspace-design-model.mjs'
import {Picture} from './workspace-design-thumbnail.jsx'

function Compare({view:v,s,path}){
 const {open}=useWorkspace(),panels=useDesignPanels()
 const modes=['Side by side','Overlay','Slider','Stack','Pixel diff']
 const [mode,set]=useState(modes[0]),[amount,adjust]=useState(50),[before,choose]=useState('design')
 const overlap=['Overlay','Slider'].includes(mode)
 const names={design:'Design reference',before:'Before',prototypeImage:'Prototype'}
 const report=before==='design'?v?.comparison:before==='prototypeImage'?v?.prototypeComparison:null
 const diff=before==='design'?v?.diff:before==='prototypeImage'?v?.prototypeDiff:null
 const valid=!!(v?.actual&&v?.[before]&&!v.mismatch&&(!report||report.comparable))
 const status=v?.mismatch?'Needs review':report?.verified?'Verified':report?.state||'Not assessed'
 return <><div className="gw-bar gd-compare-modes">{modes.map(k=><Button key={k} kind={k===mode?'selected':''} onClick={()=>set(k)}>{k}</Button>)}
 <Select label="Sources" options={Object.entries(names)} value={before} onChange={choose}/><Button onClick={()=>panels.variants(s,'Compare',path)}>Variants　⌄</Button></div>
 <div className="gw-panel gd-compare">
 {mode==='Pixel diff'?valid&&diff?<Picture src={diff}/>:<Empty>No difference report for this pair</Empty>:<>
 <div className="gw-between"><a href={safeMedia(v?.[before])||undefined}>{names[before]}　↗</a><a href={safeMedia(v?.actual)||undefined}>Implementation capture　↗</a></div>
 <div className={'gw-compare '+(overlap&&valid?'overlap':mode==='Stack'?'stack':'')}>
 <div><Picture src={v?.[before]}/></div><div style={valid?(mode==='Slider'?{clipPath:'inset(0 0 0 '+amount+'%)'}:mode==='Overlay'?{opacity:amount/100}:null):null}><Picture src={v?.actual}/></div></div></>}
 {overlap&&valid&&<input type="range" aria-label="Comparison amount" value={amount} onChange={e=>adjust(e.target.value)}/>}</div>
 <Panel title="Visual evidence" css="gd-evidence" action={<><span className="gw-chip">{status}</span><button onClick={()=>panels.coverage(true)}>Validation ↗</button></>}>
 <p>{labels([v?.device,v?.state,report?.reason||(!valid?'No comparable pair':Number.isFinite(report?.percent)?report.percent+'% differ':'No verified difference report')])}</p>
 <div className="gw-between"><button onClick={()=>panels.record(s)}>Design details</button><button onClick={()=>open('Evidence & revisions',<><Details record={report}/><Details record={v?.captureMeta}/><Row title="Visual checks" href={link('Quality','Visual',s.id,scope(v))}/></>)}>Evidence & revisions</button>
 <button onClick={()=>set('Pixel diff')}>Inspect changed area</button><button onClick={()=>open('Zoom & fit',<><Picture src={v?.[before]}/><Picture src={v?.actual}/></>)}>Zoom & fit</button>
 <button onClick={()=>panels.handoff(s)}>Handoff</button></div></Panel></>
}
function Exploration({s,v,device,path,index,pick}){
 const {open,close,data}=useWorkspace()
 const [trial,tryOption]=useState(false),[note,edit]=useState('')
 const panels=useDesignPanels()
 const option=s.options[index]
 if(!option)return <Empty>No alternatives recorded</Empty>
 const src=o=>optionImage(o,v)
 const change=i=>{tryOption(false);edit('');pick((i+s.options.length)%s.options.length)}
 const title=o=>o.label||label(o)
 const selected=src(option)
 return <div className="gd-explore gd-selection"><div className="gw-stack">
 <div className="gw-panel gw-stage"><Picture src={selected}/></div>
 <div className="gd-options">{s.options.map((o,i)=><button className="gw-panel" aria-pressed={i===index} key={i} onClick={()=>change(i)}><Picture src={src(o)}/>Option {title(o)}</button>)}</div>
 <div className="gw-between"><button disabled={s.options.length<2} onClick={()=>change(index-1)}>‹　Previous</button><button onClick={()=>open('All design options',<Records rows={s.options} select={o=>{change(s.options.indexOf(o));close()}}/>)}>All design options</button><button disabled={s.options.length<2} onClick={()=>change(index+1)}>Next　›</button></div></div>
 <Panel title="Selection" action={<span className="gw-chip">{trial?'Draft':'Not saved'}</span>}>
 <div className="gw-stack"><small>VIEWING OPTION</small><div className="gw-between"><h2>Option {title(option)}</h2>{safeMedia(selected)&&<a href={selected}>Original ↗</a>}</div>
 <small>SCOPE</small><button onClick={()=>panels.variants(s,'Exploration',path)}>{label(s)}　·　{device||'This screen'}　⌄</button>
 {trial?<><label>Reason for selection<textarea value={note} onChange={e=>edit(e.target.value)} placeholder={option.note||'Add a note'}/></label>
 <Button kind="primary" onClick={()=>open('Preview changes',<><Picture src={selected}/><p>{note}</p><small>Preview only · No decision saved</small><Button onClick={close}>Back to draft</Button></>)}>Preview changes　↗</Button>
 <button onClick={()=>{tryOption(false);edit('')}}>Cancel selection</button></>:<>
 <p>Viewing an option keeps the current decision unchanged. Try the selection flow with a draft note.</p>
 <Button kind="primary" disabled={!selected} onClick={()=>tryOption(true)}>Try option {title(option)}　↗</Button>
 <button onClick={()=>panels.variants(s,'Exploration',path)}>More previews　↗</button></>}
 <Row title="Decision history" detail={s.decision||'No saved selection'} onClick={()=>open('Decision history',<Records rows={data.design.decisions.filter(r=>r.affectedIds.includes(s.id))}/>)}/>
 <Row title="Run prototype" detail="Try the screen in context" href={designLink('Prototype',s.id,scope(v))}/></div></Panel></div>
}
export function ScreenView({s,tab,path}){
 const {data,params,go,open}=useWorkspace(),[zoom,scale]=useState(false),panels=useDesignPanels()
 const [manual,selectOption]=useState(null),[source,setSource]=useState(''),[states,toggle]=useState(true)
 const requested=tab==='Exploration'?params.getAll('option'):[]
 const options=requested.length===1?s.options.filter(o=>o.id===requested[0]):[]
 const identity=JSON.stringify([s.id,tab,params.get('variant'),requested])
 const index=manual?.identity===identity?manual.index:requested.length?options.length===1?s.options.indexOf(options[0]):-1:0
 const pick=next=>selectOption({identity,index:next})
 const option=s.options[index]
 const {device,choices,current:v,missing}=selection(s,params)
 const detail=['Specification','Preview','Exploration','Compare'].includes(tab)?tab:'Preview'
 const src=source?v?.[source]:v?.design||v?.actual||v?.prototypeImage
 const stage=data.design.stages.indexOf(s.designPhase)
 const select=view=>go(path(detail,s.id,scope(view)))
 const deviceChange=k=>{
  const find=s.views.find(x=>x.device===k&&x.state===v?.state)||s.views.find(x=>x.device===k)
  go(path(detail,s.id,{device:k,...scope(find)}))
 }
 return <div className="gw-stack gd-detail"><div className="gw-bar gd-detail-tabs">
 <Select label="Screen" value={s.id} options={data.design.screens.filter(selectable).map(t=>[t.id,label(t)])} onChange={id=>go(path(detail,id,{device:null}))}/>
 {['Specification','Preview','Exploration','Compare'].map(k=><Button key={k} kind={detail===k?'selected':''} href={path(k,s.id,scope(v))}>{k}</Button>)}
 {detail==='Exploration'&&option&&<Button onClick={()=>open('Review '+label(option),<><Picture src={optionImage(option,v)}/><Details record={option}/></>)}>Review {label(option)}</Button>}
 <a href={path('Screens',null,{device:params.get('sourceDevice')})}>All screens ↗</a></div>
 {detail==='Specification'?<Specification {...{s,v,path,missing}}/>:<>
 {(detail==='Preview'||missing)&&<div className="gw-bar gd-preview-modes">{s.devices.length>0&&<Select label="Device" value={device} options={s.devices} onChange={deviceChange}/>}
 <Button aria-pressed={states} onClick={()=>toggle(!states)}>States　{states?'‹':'›'}</Button>
 {choices.length>0&&<Select label="States" options={choices.map((t,i)=>[String(i),variantName(t)])} value={String(choices.indexOf(v))} onChange={i=>select(choices[Number(i)])}/>}
 <Select label="Source" value={source} options={[[ '',v?.design?'Reference':'Preview'],['design','Design'],['actual','Capture'],['prototypeImage','Prototype'],['before','Before']]} onChange={setSource}/>
 <Button onClick={()=>panels.variants(s,detail,path)}>{s.views.length} variants</Button>
 <Button onClick={()=>panels.variants(s,detail,path)}>Archive</Button>
 <Button onClick={()=>scale(!zoom)}>{zoom?'Fit':'Zoom　+'}</Button>{safeMedia(src)&&<Button href={src}>Full view ↗</Button>}</div>}
 {missing?<Empty>Variant unavailable　<a href={designLink(detail,s.id)}>Reset</a></Empty>:detail==='Compare'?<Compare view={v} s={s} path={path}/>:detail==='Exploration'&&index<0?<Empty>Option unavailable　<a href={path('Exploration',s.id,scope(v))}>Review options</a></Empty>:detail==='Exploration'?<Exploration {...{s,v,device,path,index,pick}} key={v?.id||device}/>:
 <div className="gw-preview">{states&&<div className="gw-stack">{choices.map((t,i)=><button className="gw-panel" aria-pressed={t===v} key={i} onClick={()=>select(t)}><Picture src={source?t[source]:t.design||t.actual||t.prototypeImage}/>{variantName(t)}</button>)}</div>}
 <div className={'gw-panel gw-stage'+(zoom?' zoom':'')}><Picture src={src}/></div></div>}</>}
 {detail==='Preview'&&<Panel css="gd-preview-footer">
 <div className="gw-between"><div><small>{stage>=0?'STAGE '+(stage+1)+' / '+data.design.stages.length:'DESIGN'}</small><h2>{phase(s)}</h2></div>
 <button onClick={()=>panels.record(s)}>Design details</button><a href={path('Compare',s.id,scope(v))}>Visual evidence</a><button onClick={()=>panels.handoff(s)}>Handoff</button>
 <Button kind="primary" href={path('Exploration',s.id,scope(v))}>Review options ↗</Button></div>
 <div className="gw-between"><button onClick={panels.progress}>View progress　↗</button><small>{labels([device,v?.state,!src?'Preview unavailable':src===v?.actual&&src?'Implementation capture':src===v?.prototypeImage&&src?'Prototype':'Reference only'])}</small>
 {safeMedia(src)&&<a href={src}>Open original　↗</a>}</div>
 </Panel>}</div>
}
