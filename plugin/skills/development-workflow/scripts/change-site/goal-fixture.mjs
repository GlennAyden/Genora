import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fence} from './project.mjs'

export function planFixture(t,options={}){
 const root=mkdtempSync(join(tmpdir(),'goal-planning-')),room=join(root,'.room'),id='CHG-001-plan'
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const dir=join(room,'changes',id);mkdirSync(dir,{recursive:true})
 const put=(file,model)=>writeFileSync(join(room,file+'.md'),fence('data',model))
 put('INDEX',{schemaVersion:1,id:'PRJ-001',capabilities:['web']})
 put('product',{features:[{id:'FEAT-001',name:'Search'}],requirements:[{id:'REQ-001',text:'Find a record',featureId:'FEAT-001'}],
  criteria:[{id:'AC-001',text:'Returns matching records',requirementId:'REQ-001'}]})
 writeFileSync(join(room,'experience.md'),fence('canvas',[{id:'SCR-001',name:'Find',featureIds:['FEAT-001']}]))
 const tasks=[1,2].map(n=>({id:'TASK-00'+n,name:'Work '+n,status:'Planned',milestone:'Phase '+n,
  featureIds:['FEAT-001'],criterionIds:['AC-001'],relatedIds:['SCR-001'],steps:[{id:'STEP-'+n,name:'Implement',status:'Planned'}]}))
 tasks[options.reverse?0:1].depends=[tasks[options.reverse?1:0].id]
 if(options.missing)delete tasks[1][options.missing]
 if(options.replacement)tasks[0].replacements=[{from:'old.ts',to:'new.ts',disposition:'remove',caseIds:['CASE-404']}]
 put('delivery',{tasks:options.small?[]:tasks})
 if(!options.small){
  writeFileSync(join(dir,'01-proposal.md'),'# Change\n\nStatus: '+(options.stage||'Agreed')+'\n\nFEAT-001 satisfies REQ-001 on SCR-001.')
  if(!options.noPlan)writeFileSync(join(dir,'02-plan.md'),'# Plan\n\n~~~mermaid\nflowchart TD\n A[TASK-001] --> B[TASK-002]\n~~~\n\nTASK-001 implement search. TASK-002 review output.')
 }
 return {root,room,id,dir,put,tasks}
}

export function bytes(folder){
 const map=new Map()
 for(const row of readdirSync(folder,{recursive:true,withFileTypes:true}))
  if(row.isFile()){
   const path=join(row.parentPath,row.name)
   map.set(path,readFileSync(path))
  }
 return map
}
