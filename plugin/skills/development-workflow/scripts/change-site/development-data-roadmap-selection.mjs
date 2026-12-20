const fold=value=>typeof value==='string'?value.normalize('NFKC').trim().toLowerCase():''
const compare=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare
const openCount=g=>g.progress.total-g.progress.done
function matches(t,{status,ungrouped,milestone},needle){
 if(ungrouped&&t.groupKind==='milestone'||milestone&&t.milestoneId!==milestone)return false
 if(needle&&![t.id,t.title,...t.searchTerms].some(v=>fold(v).includes(needle))&&
  !t.depends.some(id=>fold('After '+id)===needle))return false
 if(status==='all')return true
 if(status==='open')return !['Done','Cancelled'].includes(t.status)
 if(status==='reopened'||status==='ready')return fold(t.label)===status
 return fold(t.column??t.status)===status
}

// No projection or global progress is recomputed during search. Every delivery
// layout receives the same task IDs, including distinct no-milestone buckets.
export function selectRoadmap(data,options={}){
 const input={...data.selection,...options}
 const raw=fold(input.status)
 const selection={query:typeof input.query==='string'?input.query:'',status:raw||'all',
  milestone:typeof input.milestone==='string'&&input.milestone||null,ungrouped:input.ungrouped===true,
  sort:['order','name','most-open'].includes(input.sort)?input.sort:'order'}
 const needle=fold(selection.query)
 const found=data.tasks.filter(t=>matches(t,selection,needle))
 const byName=(a,b)=>compare(a.title,b.title)||compare(a.id,b.id)
 if(selection.sort==='name')found.sort(byName)
 const matchesByGroup=new Map()
 for(const t of found){
  if(!matchesByGroup.has(t.milestoneId))matchesByGroup.set(t.milestoneId,[])
  matchesByGroup.get(t.milestoneId).push(t.id)
 }
 const groups=data.groups.map(g=>({...g,visibleIds:matchesByGroup.get(g.id)||[]}))
 if(selection.sort==='most-open')groups.sort((a,b)=>openCount(b)-openCount(a)||compare(a.id,b.id))
 else if(selection.sort==='name')groups.sort((a,b)=>compare(a.name,b.name)||compare(a.id,b.id))
 else groups.sort((a,b)=>a.order-b.order)
 selection.visibleIds=selection.sort==='name'?found.map(t=>t.id):groups.flatMap(g=>g.visibleIds)
 const known=data.summary.recordCount!=null
 return {...data,groups,selection,summary:{...data.summary,matched:known?found.length:null},
  availability:{...data.availability,visible:data.availability.tasks==='ready'&&!found.length?'empty':data.availability.tasks}}
}
