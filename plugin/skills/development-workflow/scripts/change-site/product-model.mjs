import {caption,featuresOf} from './product-data.mjs'
import {attention} from './overview-attention.mjs'

const text=value=>typeof value==='string'?value.trim():''
const values=list=>[...new Set(list.flatMap(x=>Array.isArray(x)?x:[x]).map(text).filter(Boolean))]
const display=x=>typeof x==='string'?x:caption(x)

export function definition(m){
 const features=featuresOf(m)
 const goals=(m.goals||[]).map(x=>({id:x.id,name:display(x),metric:text(x.metric),target:x.target,current:x.current}))
 const roles=values([...(m.roles||[]).map(display),...features.map(f=>f.users),...(m.screens||[]).flatMap(s=>s.roles||[]).map(display)])
 const fields=[
  ['Problem',values([m.problem,...features.map(f=>f.problem)])],
  ['Target users',roles],
  ['Expected outcomes',values([m.outcome,...features.map(f=>f.outcome)])],
  ['In scope',values([m.scope,m.inScope,...features.map(f=>f.scope)])],
  ['Out of scope',values([m.outOfScope,...features.map(f=>f.outOfScope)])]
 ]
 return {description:text(m.description),goals,fields,missing:fields.slice(0,4).filter(([,xs])=>!xs.length).map(([k])=>k)}
}

export function productAttention(m,checks){
 const conflicts=new Map((m.content?.memory?.conflicts||[]).map(x=>[x.from,x]))
 return attention(m,checks).filter(x=>x.domain==='Product').map(row=>{
  const conflict=conflicts.get(row.id)
  if(!conflict||row.action!=='Review conflict')return row
  return {...row,relatedId:conflict.to,title:[conflict.from,conflict.to,conflict.reason].join(' · ')}
 })
}

export function productAction(items,counts,legacy,manual){
 if(items.length)return {label:'Review '+items.length+(items.length===1?' item':' items'),href:'#pb-attention'}
 if(legacy)return {label:'Browse screens',href:'?view=ScreenMap'}
 if(counts.withoutCriteria)return {label:'Review missing criteria',href:'?view=Requirements&rq_gap=missing'}
 if(counts.unmapped)return {label:'Review unmapped items',href:'?view=Requirements&rq_gap=unmapped'}
 if(!counts.total)return {label:'Define requirements',href:'#pb-help'}
 if(counts.unverified)return {label:'Review unverified criteria',href:'?view=Requirements&rq_gap=unverified'}
 if(manual.total>manual.passed)return {label:'Review checklist',href:'#pb-review'}
 return {label:'Browse requirements',href:'?view=Requirements'}
}
export function reviewPrompt(selected,doc,requirements,seed){
 const context=selected?'Inspect Product item '+[selected.id,selected.relatedId].filter(Boolean).join(' and ')+' ('+selected.action+'). ':
  doc?'Read the Product source '+(doc.title||doc.url)+'. ':''
 if(!doc&&!selected&&!requirements.length)return seed
 const instruction=!selected&&!requirements.length?'Define user needs, scope and testable acceptance criteria from the available product goals.':
  selected?.action==='Review conflict'?'Compare the scope and rationale of both decisions. Preserve their history and flag decisions that need confirmation.':
  selected?.action==='Open source'?'Check the source and propose a concise narrative from recorded facts. Mark missing information.':
  'Identify user needs without acceptance criteria and propose testable improvements.'
 return context+instruction+' Keep the language of the source document.'
}
