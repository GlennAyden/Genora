// Suggestions are projections only. They never enter the entity graph or coverage totals.
export function routeGroup(path){
 const route=String(path||'').split(/[?#]/)[0].split('/').filter(Boolean)
 if(/(^|\/)(sign-?in|login|auth)(\/|$)/i.test(route.join('/')))return /^admin$/i.test(route[0])?'/admin/auth':'Authentication'
 const segment=route.slice(0,route[0]==='admin'?2:1).join('/')
 return segment?'/'+segment:''
}
export function featureCandidates(m,{includeRoot=false}={}){
 const groups=new Map()
 const group=key=>{
  if(!groups.has(key))groups.set(key,{key,screens:[],requirements:new Set(),operations:new Set()})
  return groups.get(key)
 }
 const requirements=new Map((m.requirements||[]).map(r=>[r.id,r]))
 const endpoints=new Map((m.endpoints||[]).map(e=>[e.id,e]))
 for(const s of m.screens||[]){
  if(s.featureIds?.length)continue
  const segment=routeGroup(s.route)||(includeRoot&&s.route==='/'?'/':'')
  const refs=[s.requirement,...(s.requirementIds||[])].filter(x=>typeof x==='string'&&x)
  if(!segment&&!refs.length&&!s.actions?.length)continue
  const key=segment||refs[0]||s.id
  const item=group(key)
  item.screens.push(s.id)
  for(const id of refs)item.requirements.add(id)
  for(const a of s.actions||[]){
   if(typeof a.api==='string'&&a.api)item.operations.add(a.api)
   if(a.endpointId&&endpoints.has(a.endpointId))item.operations.add(a.endpointId)
  }
 }
 const seen=new Set([...groups.values()].flatMap(g=>[...g.requirements]))
 for(const r of requirements.values())if(!r.featureId&&!seen.has(r.id))group(r.id).requirements.add(r.id)
 return [...groups.values()].map(x=>({...x,requirements:[...x.requirements],operations:[...x.operations]}))
}

// Project complete event -> request witnesses onto existing endpoint proposals.
// Community membership gives context only. It can never establish ownership.
export function suggestJourneys(scan,graph,owner,fingerprint){
 const {nodes,edges,paths=[]}=scan.flow
 const byId=new Map(nodes.map(n=>[n.id,n]))
 const incoming=new Map(),source=new Map(),endpoints=new Map(),groups=new Map()
 for(const g of graph.summary.groups)for(const id of g.members)groups.set(graph.nodes.get(id).path,g.id)
 for(const row of scan.relationships){
  if(row.kind==='screen')source.set(row.id,row.featureIds)
  if(row.kind==='endpoint')endpoints.set(row.id,row)
 }
 const requests=new Set()
 for(const e of edges){
  if(e.kind==='request')requests.add(e.from+'\0'+e.to)
  if(!['render','event','branch','call','callback'].includes(e.kind)||e.confidence==='unmapped')continue
  if(!incoming.has(e.to))incoming.set(e.to,[])
  incoming.get(e.to).push(e.from)
 }
 const files=new Map(nodes.map(n=>[n.id,(n.source||'').split('#')[0].replace(/:\d+(?::\d+)?$/,'')]))
 const sharedCallers=new Set((scan.callGraph?.entries||[]).filter(e=>e.callers?.some(c=>c.shared)).map(e=>e.id))
 const assigned=new Set((scan.features||[]).filter(f=>f.signal==='recorded'||f.screenIds?.length).map(f=>f.id))
 const reach=new Map(),candidates=new Map()
 let budget=40000
 for(const path of paths){
  const ids=path.nodes,first=byId.get(ids[0])
  if(!['event','screen','component'].includes(first?.kind)||first.detail?.startsWith('Scheduled'))continue
  const pos=ids.findIndex((id,i)=>i>0&&endpoints.has(id)&&requests.has(ids[i-1]+'\0'+id))
  if(pos<1)continue
  const api=ids[pos],row=endpoints.get(api)
  if(['unconfirmed method','ambiguous action'].includes(row.basis))continue
  if(!reach.has(first.id)){
   const seen=new Set([first.id]),screens=[],forward=new Map()
   for(const id of seen){
    if(--budget<0)break
    if(source.has(id)){
     const chain=[]
     for(let cursor=id;cursor;cursor=forward.get(cursor))chain.push(cursor)
     screens.push({screen:id,chain})
    }else for(const previous of incoming.get(id)||[])if(!seen.has(previous)){
     seen.add(previous)
     forward.set(previous,id)
    }
   }
   if(budget<0){scan.limits.push('Feature journey scope truncated. Review remaining events.');break}
   reach.set(first.id,screens)
  }
  for(const {screen,chain} of reach.get(first.id)){
   if(!files.get(screen)||!files.get(api)||owner(files.get(screen))!==owner(files.get(api)))continue
   if(!candidates.has(row))candidates.set(row,new Map())
   const hints=candidates.get(row)
   for(const id of source.get(screen)){
    if(!hints.has(id))hints.set(id,{featureId:id,journeys:[],modules:new Set(),data:new Set(),witnesses:new Set()})
    const hint=hints.get(id)
    const steps=ids.slice(0,pos+1)
    if(!hint.journeys.some(x=>x.screen===screen&&x.steps.join()===steps.join())){
     if(hint.journeys.length<8)hint.journeys.push({screen,steps})
     else hint.truncated=true
    }
    for(const step of [...chain,...ids]){
     hint.witnesses.add(step)
     const group=groups.get(files.get(step))
     if(group)hint.modules.add(group)
     if(byId.get(step)?.kind==='table')hint.data.add(step)
    }
   }
  }
 }
 for(const [row,hints] of candidates){
  for(const h of hints.values()){
   if(row.featureIds.includes(h.featureId))continue
   const prior=row.proposals?.find(p=>p.featureId===h.featureId)
   const shared=sharedCallers.has(row.id)||hints.size>1||row.basis==='recorded'||row.classification==='shared'||
    row.featureIds.some(id=>row.basis!=='standalone'||assigned.has(id))
   const suggestion={shared,revision:fingerprint?.([...h.witnesses].sort(),byId),...h.truncated?{truncated:true}:{},
    reason:shared?'Consumers share a service. Retain separate feature identities.':'The screen reaches this operation. Consider one capability.',
    alternative:'Keep the API independently owned and link the consumer.',
    journeys:h.journeys,groups:[...h.modules].sort(),data:[...h.data].sort()}
   row.proposals??=[]
   if(prior)prior.journey=suggestion
   else row.proposals.push({featureId:h.featureId,classification:shared?'shared':'conditional',journey:suggestion})
   row.candidateIds=[...new Set([...(row.candidateIds||[]),h.featureId])]
  }
 }
}
