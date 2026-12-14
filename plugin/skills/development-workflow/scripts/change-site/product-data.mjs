export const knownTaskStatus=t=>['Done','Planned','To do','In progress','In Progress','Blocked','Cancelled'].includes(t.status)
export const records=(list=[])=>new Map(list.map(item=>[item.id,item]))
export const caption=item=>item?.name||item?.title||item?.text||item?.id
export const describe=(map,ids=[])=>ids.map(id=>caption(map.get(id))||id)
export const recentEvents=m=>[...(m.events||[])].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.id.localeCompare(b.id))
export const hasUI=m=>m.content?.hasUI!==false||m.screens.length>0
export const featuresOf=m=>m.content?.features||[]
export const coverage=m=>{
 const count=(m.criteria||[]).length
 const verified=m.content?.verifiedCriteria?.length??featuresOf(m).reduce((sum,f)=>sum+(f.verified||0),0)
 return count?verified+' / '+count:'—'
}
export const completedScreens=screens=>screens.filter(x=>x.status==='Done'&&String(x.evidence||'').trim()).length
export const profileLabels={
 web:'Web',mobile:'Mobile',api:'API',database:'Database',job:'Automation',cli:'CLI',
 library:'Library',data:'Data',docs:'Documentation',static:'Static site'
}
export function featureStatus(feature,tasks){
 if(feature.taskIds?.some(id=>tasks.get(id)?.status==='Blocked'))return 'Terhambat'
 return criterionStatus(feature)
}
export function criterionStatus(feature){
 const total=feature.criteria?.length,value=feature.verified||0
 return !total?'Perlu definisi':value===total?'Terverifikasi':value?'Sebagian':'Belum terverifikasi'
}
export function groupBy(list,key){
 const groups=new Map()
 for(const row of list||[]){
  const id=row[key]
  if(!id)continue
  if(!groups.has(id))groups.set(id,[])
  groups.get(id).push(row)
 }
 return groups
}
export const awaitingSelection=s=>s.designPhase==='Awaiting Selection'||(!s.designPhase&&!!s.options?.length)
export function featureItems(model,only){
 const roles=records(model.roles),criteria=records(model.criteria)
 const requirements=groupBy(model.requirements,"featureId"),tasks=records(model.tasks)
 return featuresOf(model).filter(f=>!only||only===f.id).map(item=>{
  const feature={criteria:[],taskIds:[],screens:[],endpointIds:[],...item}
  const relevant=requirements.get(feature.id)||[]
  const value=feature.verified||0,total=feature.criteria.length
  return {...feature,roles:describe(roles,feature.roleIds),requirements:relevant,
   requirement:total?value+' / '+total+' verified':'Not recorded',
   status:featureStatus(feature,tasks),
   search:[feature.outcome,...feature.screens,...feature.endpointIds,...feature.taskIds,...feature.criteria,
    ...describe(criteria,feature.criteria),...relevant.flatMap(x=>[x.id,x.text])].join(' ')}
 })
}

export const healthCounts=items=>{
 const counts={issue:0,review:0,unknown:0,verified:0}
 for(const row of items)if(Object.hasOwn(counts,row.level))counts[row.level]++
 return counts
}
