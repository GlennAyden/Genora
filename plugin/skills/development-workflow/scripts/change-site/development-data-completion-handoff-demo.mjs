import {ref,intent,targetFor} from './development-data-context.mjs'
import {check} from './development-data-planning-checks.mjs'

// Illustration references stay inside the simulation. These are not published
// documents, deployment records or authorizations for an actual project.
export function examplePackage(){
 const included=['Proposal','Plan','Review'].map((title,i)=>({
  ...ref('document','0'+(i+1)+'-'+title.toLowerCase()),title,revision:null,destination:null,example:true}))
 const release=[{ref:ref('release','v2.3.0'),version:'v2.3.0',target:null,approval:null,
  readiness:'Inclusion unconfirmed',status:null,revision:null,destination:null,example:true,
  limitations:[check('inclusion','This example does not establish release inclusion or approval.')]}]
 return {documents:{included,unavailable:[],conflicts:[],omitted:0},release}
}

export function closureExample(ctx,register){
 const row=register.examples.find(r=>r.work.id==='DEMO-C01')
 if(!row)return null
 const target=targetFor(ctx.targets,'web')
 return {...row,work:{...row.work,targets:target?[target]:[],progress:{...row.work.progress,unknown:0,cancelled:0}}}
}

export function examplePage(base,sample,stage){
 const confirmed=stage==='confirmed'
 const work={...sample.work,status:confirmed?'Completed':'In review',bucket:confirmed?'completed':'active'}
 const result={work,goal:work.goal,outcome:confirmed?'Recorded in this simulation.':'Ready for closure review.',
  targets:work.targets,revision:base.revision,openCriteria:[],limits:[]}
 const closure={eligibility:'ready',recordedStatus:confirmed?'Completed':null,conflict:false,
  decision:null,source:null,blockers:[],remaining:[],deferred:[],completed:confirmed,archived:false,canConfirm:stage==='review'}
 const actions={...Object.fromEntries(Object.keys(base.actions).map(k=>[k,null])),
  completed:confirmed?intent('all-developments',{status:'completed'}):null}
 return {...base,work,title:work.title,stage,completedExample:{...sample,work},completedCount:confirmed?1:0,
  actions,closure,result,criteria:[],summary:{applicable:null,passed:null,total:null,open:0,openIds:[],excluded:0,unmapped:0,partial:false},
  documents:{included:[],unavailable:[],conflicts:[],omitted:0},release:[],followUp:null,
  handoff:{id:null,lastTask:null,attempt:null,purpose:'review',recipientKind:'self',sources:[],permissions:[],
   prohibited:[],next:null,proofs:[],decisions:[],open:[]},
  preview:{allowed:false,canCopy:false,simulateOnly:true,text:null,revision:base.revision,reason:'Closure simulation only.'}}
}
