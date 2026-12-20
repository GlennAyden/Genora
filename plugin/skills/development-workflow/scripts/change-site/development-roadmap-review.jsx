import React,{useLayoutEffect,useState,useRef} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'
import './development-roadmap-review.css'

function Choice({name,note,href,onClick}){
 const Tag=href?'a':'button'
 return <Tag className="gdr-choice" aria-label={name} href={href} onClick={onClick}>
  <span>{name}<small>{note}</small></span><span aria-hidden="true">›</span>
 </Tag>
}

export function RoadmapReview({road,work,update}){
 const {data,demo,close,open,url}=useDevelopment()
 const [review,setReview]=useState(false)
 const heading=useRef(null),body=useRef(null)
 const {planning}=data
 const example=demo&&planning.example
 const destination=intentURL(road.plan?.destination,demo)
 const implementation=intentURL(road.plan?.implementation,demo)
 const handoff=intentURL(planning.actions.handoff,demo)
 const groups=road.groups.filter(g=>g.changeIds.includes(work.id)||g.changeId===work.id)
 const labels=example?{M01:['Requirements','Return and access rules'],M02:['Implementation','Storage, sync and recovery'],M03:['Validation','Verify playback on Mobile']}:null
 function filter(milestone){
  update({query:'',status:'all',ungrouped:false,milestone})
  close()
 }
 useLayoutEffect(()=>{heading.current.focus({preventScroll:true});body.current.scrollTop=0},[review])
 return <div className="gdr-origin">
 <div className="gdr-origin-top"><strong>Roadmap  /  {demo?'Simulation':'Read only'}</strong>
 <Button aria-label="Close plan" onClick={close}>×</Button></div>
 <h2 ref={heading} tabIndex={-1}>{review?'Review this plan':'Request to roadmap'}</h2>
 <p>{review?'Review, revise or stop work in your chosen AI tool. Studio only shows the '+(demo?'simulated':'recorded')+' result.':
 example?'“Saya ingin melanjutkan pelajaran di HP dari detik terakhir di laptop.”':planning.summary||road.plan?.reason||work.title}</p>
 <div ref={body} className="gdr-choices">
 {review?<>{destination&&<Choice name="Review implementation plan" note={work.id+'  ·  Planning'} href={destination}/>}
 {implementation&&<Choice name="Review the active step" note={work.id+'  ·  Implementation'} href={implementation}/>}
 {example&&<Choice name="Example cancellation" note="X01 stays in the archive" href={url('task-detail',{task:'X01'})}/>}
 <Choice name="Return without changes" note="No instruction is sent" onClick={close}/>
 {handoff&&<Choice name="Keep the same change ID" note="Handoff preview for the AI tool" href={handoff}/>}</>:
 <><Choice name={work.title+'  ·  '+work.id} note="Existing work  /  No duplicate draft" onClick={()=>filter(null)}/>
 {groups.map(g=>{
  const caption=labels?.[g.id]
  if(g.kind==='ungrouped'||g.id==='UNG')return g.taskIds.map(id=>{
   const task=road.tasks.find(t=>t.id===id)
   return task&&<Choice key={id} name={id+'  /  No milestone'} note={task.title} href={intentURL(task.destination,demo)}/>
  })
  return <Choice key={g.id} name={caption?g.id+'  /  '+caption[0]:g.name||g.id} note={caption?.[1]||g.stage||g.id} onClick={()=>filter(g.id)}/>
 })}
 <Choice name="Review plan" note={planning.plan?.revision||road.plan?.reason} onClick={()=>setReview(true)}/></>}
 </div>
 <small>{!review&&'Scroll for more ↓'}</small>
 <Button kind="primary" onClick={close}>{review?'Close':'Back'}</Button></div>
}
