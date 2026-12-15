import {assertionSignals,semanticTestLinks} from './scan-test-signals.mjs'

const terms=ids=>new Set(ids.flatMap(s=>String(s).replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().split(/\W+|_/))
 .filter(w=>w.length>3&&!/^(?:services?|routes?|app|user|name|create|update|delete|post|patch|data|body|code|status|error|value|type|items?|result|response|find|first|many|async|start|list|true|false|input|session|account|change|request|check|assert|admin|shared|default|date|json|params|next|context|promise|resolve|object|success|message|details|length|number|undefined|page|tests?|components?)$/.test(w)))
const matchesAny=(words,value)=>[...terms([value])].some(t=>words.has(t))

// Compare business identifiers only after establishing a real symbol call.
// Endpoint paths often belong to several features and cannot disambiguate one.
export function featureVocabulary(features){
 return new Map(features.map(f=>[f.id,terms([f.name,...(f.sources||[]).filter(p=>!/(?:^|\/)(?:api|routes?)\//.test(p))])]))
}

function collect(test,rows,limits){
 if(!test)return
 // Additional helper traces must not displace direct evidence from a full
 // file. Preserve source order and keep the original 96 slots available.
 let selected=rows
 if(rows.length>96){
  let direct=96,helpers=32+Math.max(0,96-rows.filter(r=>!r.helperLine).length)
  selected=rows.filter(r=>r.helperLine?--helpers>=0:--direct>=0)
 }
 if(selected.length)test.assertions=selected.map(({tokens,local,...detail})=>detail)
 if(rows.length>selected.length||limits.truncated)test.assertionsTruncated=true
}

// Static assertions can be useful even before the project has a feature map.
// Keep these observations separate from proposals and recorded ownership.
export function assertionLinks(path,body,imports,trace,owners,test,vocabulary,context={}){
 const best=new Map(),targets=new Map(),limits={}
 function target(source,symbol){
  const id=source+'#'+symbol
  if(!targets.has(id))targets.set(id,trace.assertionTarget(source,symbol))
  return targets.get(id)
 }
 const selectAction=(source,symbol,value)=>target(source,symbol)?.actions?.has(value)?value:undefined
 const rows=assertionSignals(path,body,{imports,selectAction:trace?.assertionTarget?selectAction:undefined,limits,context})
 collect(test,rows,limits)
 context.observe?.(path,rows,trace,imports)
 if(test&&context.renders)test.renders=context.renders
 if(test?.basis==='recorded')return []
 if(!trace?.assertionTarget)return semanticTestLinks(path,body,{imports,anchors:trace?.anchors||owners,assertions:rows})
 // A rendered component is evidence of UI exercise only. Never transfer
 // a DOM assertion to a service, a sibling screen, or an ambiguous owner.
 function render(a,asserted){
  const ids=trace.componentOwners?.get(a.source)
  if(ids?.size!==1)return
  const [featureId]=ids
  const rank=asserted?1:0
  if(best.get(featureId)?.rank>=rank)return
  best.set(featureId,{rank,value:{featureId,source:a.source,symbol:a.symbol,line:a.line,callLine:a.callLine,
   ...(asserted?{basis:a.basis,assertionLine:a.assertionLine,matcher:a.matcher,classification:'shared',relevance:'shared-regression'}:
    {basis:'rendered import',classification:'unconfirmed',relevance:'import-only'}),
   related:[],sourceHash:trace.hash?.(a.source)}})
 }
 for(const a of rows){
  if(a.basis==='asserted render'){render(a,true);continue}
  const hit=target(a.source,a.symbol)
  if(!hit)continue
  const ids=hit.actions?.get(a.action)||hit.ids
  if(hit.actions?.size>1&&!a.action)continue
  const code=a.codes.find(c=>hit.codes.has(c))
  const names=terms(hit.specific?hit.marker:[...hit.marker,...hit.fn.data.map(d=>d.entity)])
  const matches=v=>matchesAny(names,v)
  // A test that inspects the guarded relation itself is more specific
  // than a match on the name of a general setup or attribution helper.
  const relation=a.fields.find(name=>hit.fn.data.some(d=>d.nested&&d.entity===name))
  const field=relation||a.fields.find(matches)
  const input=a.inputs.find(matches)
  const direct=a.basis==='asserted call'
  const dimensionOnly=!code&&!a.action&&/^(?:window|month|year|period|range|dateRange|fromDate|toDate|startDate|endDate|timeZone)$/i.test(field||input)
  const shared=hit.shared||hit.indirect||hit.inferred||dimensionOnly
  const contractTerms=terms([a.source,a.symbol])
  const contract=a.fields.some(v=>matchesAny(contractTerms,v))||[401,403].includes(a.status)
  // A bare success status, unrelated code or generic assertion on a shared
  // entry point cannot establish a relationship with the feature's behavior.
  if(shared&&!a.action&&!code&&!field&&!input){
   if(hit.inferred){
    // A single const bound to a guarded data operation can be the actual
    // subject of a scalar comparison. Plain helpers do not qualify.
    const result=a.assertedResult&&hit.fn.rules?.length&&hit.fn.data.length
    if(ids.size>1||!direct&&!contract&&!result)continue
   }else if(hit.indirect){
    if(!direct||ids.size>1)continue
   }else if(!hit.explicit||!contract)continue
  }
  if(hit.indirect&&!hit.inferred&&hit.codes.size&&!code&&!field&&(!direct||ids.size>1))continue
  const rank=(a.action?64:0)+(code&&matches(code)?32:code?16:0)+(relation?12:field?8:0)+(input?4:0)+(direct?2:0)+(hit.indirect?0:1)
  // If a shared guard mentions multiple business identifiers, the owner
  // matching the full condition is more specific than a common entity alone.
  const condition=terms([code||'',field||''])
  const overlap=id=>[...condition].filter(w=>vocabulary?.get(id)?.has(w)).length
  const strongest=shared&&condition.size>1?Math.max(0,...[...ids].map(overlap)):0
  for(const featureId of ids){
   const prior=best.get(featureId)
   const evidence={source:a.source,symbol:a.symbol,line:a.line,callLine:a.callLine,assertionLine:a.assertionLine,
    ...(a.helperLine?{helperLine:a.helperLine}:{}),
    ...(a.action?{action:a.action}:{}),...(code?{code}:{}),...(field?{field}:{}),...(input?{input}:{}),
    ...(a.matcher?{matcher:a.matcher}:{}),...(a.status?{status:a.status}:{})}
   const domain=vocabulary?.get(featureId)
   const distinctive=strongest>0&&overlap(featureId)===strongest
   const service=hit.explicit&&hit.fn.path&&!owners.get(hit.fn.path)?.has(featureId)
   const relevant=a.action||!shared&&!service||code&&ids.size===1&&matches(code)||distinctive||
    (hit.inferred&&ids.size===1&&[a.symbol,...a.fields,...a.codes].some(v=>domain&&matchesAny(domain,v)))
   const relevance=relevant?'direct':'shared-regression'
   const score=rank+(relevant?128:0)
   if(prior&&prior.rank>=score){
    if(prior.rank===score&&prior.value.related.length<7)prior.value.related.push(evidence)
    continue
   }
   const classification=!relevant||hit.shared&&ids.size>1?'shared':direct?'direct':'indirect'
   best.set(featureId,{rank:score,value:{featureId,basis:a.basis,...evidence,classification,relevance,related:[],sourceHash:hit.hash}})
  }
 }
 if(context.repository)for(const row of context.renders||[])render(row,false)
 return [...best.values()].map(({value})=>{
  if(!value.related.length)delete value.related
  return value
 })
}
