import React from 'react'
import {milestoneURL,taskTrace} from './task-trace.mjs'
import './task-trace.css'

export function TaskLinks({m,task}){
 const links=taskTrace(m).byTask.get(task.id)
 if(!links?.length)return null
 return <div className="task-trace" data-task-trace={task.id}>
  {links.map(row=><a key={row.id} href={row.href}>{row.label} · {row.id}</a>)}
 </div>
}

export function TaskOrigins({m,id,exclude=[]}){
 const tasks=taskTrace(m).byRecord.get(id)
 if(!tasks)return null
 const visible=[...tasks].filter(t=>!exclude.includes(t.id))
 if(!visible.length)return null
 return <div className="task-trace" data-task-origin={id}>
  {visible.map(t=><a key={t.id} href={milestoneURL(t)} title={t.name}>Task · {t.id}{t.milestone?' · '+t.milestone:''}</a>)}
 </div>
}
