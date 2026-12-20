import {queryAction} from './data-actions.mjs'

// The graph is a set of alternatives, not a timeline. On a terminal outcome
// attach only earlier local calls whose guards are covered by that outcome.
// A write site and a transaction request never establish persistence.
export function attachEffects(paths,{queries,transactions,branches,identity,limits,nodes}){
 const prior=(a,b)=>a.line<b.line||a.line===b.line&&a.column<b.column
 const same=(a,b)=>a.line===b.line&&a.column===b.column&&a.arm===b.arm
 const outcomes=new Map()
 for(const [id,items] of branches)for(const b of items){
  if(b.outcome==='condition')continue
  outcomes.set(identity('result',id,b.line,b.column,b.outcome),b)
 }
 let budget=100000
 for(const p of paths){
  const b=outcomes.get(p.to)
  if(!b)continue
  const effects=[]
  const sites=[...queries.get(b.from)||[],...transactions.get(b.from)||[]].sort((a,b)=>a.line-b.line||a.column-b.column)
  for(const site of sites){
   if(--budget<0){limits.add('Local effect comparison budget reached.');return}
   if(!prior(site,b)||site.conditions?.some(arm=>!b.conditions?.some(a=>same(a,arm))))continue
   const action=site.transaction||queryAction(site.operation)||'unknown'
   const node=identity(site.transaction?'transaction':'query',site.from,site.line,site.column)
   if(effects.length>=64){limits.add('Only the first 64 possible effects per outcome are shown.');break}
   if(nodes.has(node))effects.push({node,action,line:site.line,column:site.column,confidence:'candidate'})
  }
  if(effects.length)p.effects=effects
 }
}
