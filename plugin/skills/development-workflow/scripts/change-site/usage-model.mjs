// No browser dependencies. The importer and both Studio views use these rules.
export function weeklyQuota(rows,from,to){
 if(!rows.length)return undefined
 const first=rows[0],last=rows.at(-1)
 if(rows.some(x=>x.reset!==first.reset))return {status:'reset'}
 if(!Number.isFinite(first.reset)||first.reset<=0||first.ordinal!==from||last.ordinal!==to||rows.length<2||
    rows.some((x,i)=>!Number.isFinite(x.value)||x.value<0||i&&x.value<rows[i-1].value))return {status:'incomplete'}
 return {status:'comparable',start:first.value,end:last.value,reset:first.reset}
}
const valid=n=>Number.isSafeInteger(n)&&n>=0
export const fmt=n=>valid(n)?n.toLocaleString('en-US'):'—'
export const domainLabel=d=>d==='Lainnya'?'Other':d==='Referensi'?'References':d||'Unassigned'
export const totalOf=(list,k='tokens')=>list.length&&list.every(x=>valid(x[k]))?list.reduce((sum,x)=>sum+x[k],0):null
export function measurement(t){
 const a=t?.actual,files=t?.files||[]
 const prepared=valid(t?.total)&&valid(t?.selected)
 const numbers=a&&[a.input,a.cached,a.output].every(valid)&&a.input>=a.cached?
  {'New input':a.input-a.cached,'Cached input':a.cached,Output:a.output,Total:a.input+a.output}:null
 const status=!a?'missing':!numbers?'invalid':!prepared&&!t.measurements?.length?'standalone':
  !a.contextId||!t.contextId?'unlinked':a.contextId===t.contextId?'linked':'previous'
 const stale=files.filter(f=>f.stale)
 const rank=f=>f.stale?0:f.used&&f.changed?1:f.used?2:f.reused?3:4
 const ordered=[...files].sort((a,b)=>rank(a)-rank(b)||(b.selected||0)-(a.selected||0))
 const next=stale[0]||ordered.find(f=>f.used&&f.selected>0)
 const reduction=prepared&&t.total>0?100*(1-t.selected/t.total):null
 return {prepared,status,numbers,stale,ordered,next,reduction,fileTokens:totalOf(files,'selected')}
}

export const defaults={tab:'sources',filter:'',q:'',sort:'largest',page:1,task:''}
export function readUsage(p,legacy={},tasks=[]){
 const old=legacy.name&&tasks.find(t=>t.task===legacy.name)
 return {
  tab:p.get('tu_tab')==='tasks'?'tasks':'sources',
  filter:p.get('tu_domain')||legacy.filter||'',
  q:p.get('tu_q')||'',
  sort:['smallest','name','domain'].includes(p.get('tu_sort'))?p.get('tu_sort'):'largest',
  page:Math.max(1,Math.trunc(Number(p.get('tu_page')))||1),
  task:p.get('tu_task')||old?.key||''
 }
}
export function usageURL(p,state){
 const next=new URLSearchParams({view:'TokenUsage'})
 for(const key of ['explore_from','explore_group','explore_q'])if(p.get(key))next.set(key,p.get(key))
 for(const [key,value] of Object.entries(defaults)){
  const v=state[key]
  if(!v||v===value||key==='task'&&!/^[a-f0-9]{24}$/.test(v))continue
  next.set('tu_'+(key==='filter'?'domain':key),v)
 }
 return '?'+next
}
export function sourceIndex(m){
 const docs=m.docs||[],byID=new Map(docs.map(x=>[x.id,x])),byPath=new Map()
 for(const d of docs)if(d.path)byPath.set(d.path,byPath.has(d.path)?null:d)
 const sources=(m.usage?.sources||[]).map(x=>({...x,doc:x.docId?byID.get(x.docId):byPath.get(x.name)}))
 const domains=[...new Set(sources.map(x=>x.domain).filter(Boolean))].sort((a,b)=>domainLabel(a).localeCompare(domainLabel(b)))
 return {sources,domains,total:totalOf(sources),byPath}
}
export function sourcePage(index,state,size=10){
 const words=state.q.trim().toLowerCase().split(/\s+/)
 const matches=index.sources.filter(x=>{
  if(state.filter&&state.filter!==x.domain)return false
  const s=[x.name,domainLabel(x.domain),x.doc?.id,x.doc?.title].join(' ').toLowerCase()
  return words.every(w=>s.includes(w))
 })
 const name=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})
 matches.sort((a,b)=>{
  if(state.sort==='name')return name(a,b)
  if(state.sort==='domain')return domainLabel(a.domain).localeCompare(domainLabel(b.domain))||name(a,b)
  if(valid(a.tokens)!==valid(b.tokens))return valid(a.tokens)?-1:1
  return (state.sort==='smallest'?1:-1)*(a.tokens-b.tokens)||name(a,b)
 })
 const pages=Math.max(1,Math.ceil(matches.length/size))
 const page=Math.min(state.page,pages)
 return {rows:matches.slice((page-1)*size,page*size),count:matches.length,total:totalOf(matches),page,pages}
}
