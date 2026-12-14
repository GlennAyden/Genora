import {records} from './product-data.mjs'

export const recordHref=id=>'?view=Operations&op_record='+encodeURIComponent(id)
export const groups=[
 ['monitors','Monitors',false,()=>true],
 ['issues','Degraded or down',false,x=>x.priority===1],
 ['open','Open incidents',true,x=>x.priority===0],
 ['pending','Recovery unverified',true,x=>x.status==='Recovered'&&!x.verified]
]
export function operationsModel(m){
 const technical=new Map((m.content?.technical||[]).map(g=>[g.point,g.items||[]]))
 const checks=records(technical.get(35))
 const monitors=records(m.monitors)
 function entry(item,incident){
  const status=item.health||item.state||'Unknown'
  const check=checks.get(item.id)
  const verified=check?.level==='verified'
  const monitor=monitors.get(item.monitorId)
  const inherited=!item.runbook&&monitor?.runbook&&['serviceId','environmentId'].every(k=>item[k]===monitor[k])
  const runbook=item.runbook||(inherited?monitor.runbook:null)
  const active=incident&&['Open','Investigating'].includes(status)
  const impaired=!incident&&['Down','Degraded'].includes(status)
  const priority=active?0:impaired?1:verified?4:status==='Recovered'?2:3
  const action=active?(!item.owner?'Assign an incident owner':status==='Open'?'Investigate the incident':'Record the recovery steps'):
   impaired?(runbook?'Follow the recovery guide':'Identify a recovery procedure'):
   verified?'':status==='Unknown'?'Confirm the current status':
   status==='Recovered'&&!item.recovery?'Document the recovery':
   !item.at?'Record the observation time':!check?'Review the monitoring check':'Verify the supporting evidence'
  return {...item,incident,status,priority,action,check,verified,runbook,inherited}
 }
 const rows=[...(m.monitors||[]).map(x=>entry(x,false)),...(m.incidents||[]).map(x=>entry(x,true))]
 const attention=rows.filter(x=>x.action).sort((a,b)=>a.priority-b.priority||Number(!!a.owner)-Number(!!b.owner)||Number(b.status==='Open')-Number(a.status==='Open')||a.id.localeCompare(b.id))
 const metrics=groups.map(([id,label,incident,match])=>{
  const inventory=rows.filter(x=>x.incident===incident)
  return {id,label,count:inventory.length?inventory.filter(match).length:null}
 })
 return {rows,attention,metrics,technical}
}
export function matches(x,{service,env,status,group}){
 const filter=groups.find(([id])=>id===group)
 return (!service||service===x.serviceId)&&(!env||env===x.environmentId)&&(!status||status===x.status)&&(!filter||filter[2]===x.incident&&filter[3](x))
}
export function instructions(prompt,rows,current,scope){
 const action=current?current.action||'Review the recorded result':null
 const ids=current?[current.id,current.serviceId,current.environmentId]:scope
 return [prompt,ids.some(Boolean)?'Scope · '+ids.filter(Boolean).join(' / ')+'.':'',
  action?action+'.':!rows.length&&!scope.some(Boolean)?'Map services, environments, owners, alerts and runbooks in the Operations source.':'',
  'Check the recorded status against dated evidence for the same environment. Keep secrets out of project records.'].filter(Boolean).join(' ')
}
