// Coverage and readiness always use the same feature slice. Never split a
// feature's test types across pages, or treat page counts as project totals.
export function coveragePage(features,rows,selected='',requested='',size=10){
 const subset=selected?features.filter(f=>f.id===selected):features
 const pages=Math.max(1,Math.ceil(subset.length/size))
 const page=Math.max(1,Math.min(pages,Math.trunc(Number(requested))||1))
 const visible=subset.slice((page-1)*size,page*size)
 const ids=new Set(visible.map(f=>f.id))
 return {page,pages,features:visible,rows:rows.filter(row=>ids.has(row.featureId))}
}

export const runtimeLabel=run=>run.runtime==='contract'?'Contract only':run.runtime||'Runtime not recorded'

// Build an index from the same values the reader sees. Avoid matching JSON
// field names, unrelated metadata or arbitrary implementation details.
export function matchesCase(c,query,{target,features,kind,status}){
 const needle=query.trim().toLowerCase()
 if(!needle)return true
 const context=[...c.latest,...c.runs].flatMap(r=>[
  target(r),r.platformId,r.id,r.revision,r.result,r.at,r.runtimeName,runtimeLabel(r),...(r.evidenceIds||[])
 ])
 return [c.id,c.name,c.target,c.targetId,c.expected,c.reproduction,c.testReason,c.testFile,
  c.testCommand,kind,status,c.info?.regression&&'Regression',features,...c.criterionIds||[],
  ...c.info?.relatedIds||[],...c.info?.featureIds||[],...c.info?.sources||[],...context]
  .filter(Boolean).join(' ').toLowerCase().includes(needle)
}

// Keep the current view, project/change scope, and filters when linking to evidence.
export function caseURL(href,ids,label){
 const url=new URL(href)
 for(const key of ['tc_query','tc_pick','tc_group'])url.searchParams.delete(key)
 const unique=[...new Set(ids)]
 if(unique.length>1&&label)url.searchParams.set('tc_group',label)
 if(unique.length===1)url.hash='case-'+encodeURIComponent(unique[0])
 else{
  url.hash='evidence'
  for(const id of unique)url.searchParams.append('tc_pick',id)
 }
 return url
}
export function pickedCases(url){
 if(url.hash.startsWith('#case-')){
  try{return [decodeURIComponent(url.hash.slice(6))]}catch{return []}
 }
 return url.hash==='#evidence'?[...new Set(url.searchParams.getAll('tc_pick'))]:[]
}

export function matrixPage(features,rows,feature,status,page){
 const selected=feature?features.filter(f=>f.id===feature):features
 const matches=rows.filter(row=>(!feature||feature===row.featureId)&&(!status||(status==='gaps'?isCoverageGap(row):status===row.status)))
 const ids=new Set(matches.map(row=>row.featureId))
 const list=status?selected.filter(f=>ids.has(f.id)):selected
 const slice=coveragePage(list,matches,'',page)
 return {...slice,total:list.length,groups:slice.features.map(f=>({feature:f,items:slice.rows.filter(row=>row.featureId===f.id)}))}
}

export function coverageGapURL(search){
 const p=new URLSearchParams(search)
 for(const key of ['tc_feature','tc_kind','tc_page','tc_query','tc_pick','tc_group'])p.delete(key)
 p.set('tc_status','gaps')
 return '?'+p+'#matrix'
}
export const isCoverageGap=row=>row.required&&['Belum dibuat','Pemetaan belum lengkap','Periksa kebijakan'].includes(row.status)

export function readSelection(url){
 const ids=pickedCases(url)
 return ids.length?{ids:new Set(ids),label:url.searchParams.get('tc_group')||ids.join(' · ')}:null
}
export function searchURL(href,value){
 const url=new URL(href)
 if(/^#(case|run|finding|proof)-/.test(url.hash)){
  const ids=pickedCases(url)
  url.hash='evidence'
  url.searchParams.delete('tc_pick')
  for(const id of ids)url.searchParams.append('tc_pick',id)
 }
 if(value)url.searchParams.set('tc_query',value)
 else url.searchParams.delete('tc_query')
 return url
}
export const runGroup=r=>JSON.stringify([r.platformId,r.device,r.environment])

