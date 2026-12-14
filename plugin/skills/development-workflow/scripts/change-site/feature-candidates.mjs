// Suggestions are projections only. They never enter the entity graph or coverage totals.
export function featureCandidates(m){
 const groups=new Map()
 const group=key=>{
  if(!groups.has(key))groups.set(key,{key,screens:[],requirements:new Set(),operations:new Set()})
  return groups.get(key)
 }
 const requirements=new Map((m.requirements||[]).map(r=>[r.id,r]))
 const endpoints=new Map((m.endpoints||[]).map(e=>[e.id,e]))
 for(const s of m.screens||[]){
  if(s.featureIds?.length)continue
  const route=String(s.route||'').split(/[?#]/)[0].split('/').filter(Boolean)
  const auth=/(^|\/)(sign-?in|login|auth)(\/|$)/i.test(route.join('/'))
  const segment=route.slice(0,route[0]==='admin'?2:1).join('/')
  const refs=[s.requirement,...(s.requirementIds||[])].filter(x=>typeof x==='string'&&x)
  if(!segment&&!refs.length&&!s.actions?.length)continue
  const key=auth?'Authentication':segment?'/'+segment:refs[0]||s.id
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
