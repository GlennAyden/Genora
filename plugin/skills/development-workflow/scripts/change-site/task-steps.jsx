import React from 'react'
import {taskSteps} from './delivery-model.mjs'
export function TaskSteps({task}){
 const steps=taskSteps(task)
 return steps.length?<ol>{steps.map(({name,status},i)=><li key={i}>{name||'Step not described'} {status}</li>)}</ol>:null
}