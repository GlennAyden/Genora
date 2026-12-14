// Loaded only by the library, reader and quick jump. No server-side search.
let cached,attempt=0
export function loadDocuments(retry=false){
 if(retry){cached=null;attempt++}
 const url=new URL('assets/documents.js',location.href)
 // A rejected module import stays cached by URL in the browser.
 if(attempt)url.searchParams.set('retry',String(attempt))
 return cached??=import(url.href).then(({default:data})=>prepare(data))
}
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim()
export const fields=['q','collection','domain','type','feature','health','updated','sort','group']
export const readState=params=>Object.fromEntries(fields.map(k=>[k,params.get('doc_'+k)||'']))
export function libraryURL(state,focus,y,origin){
 const p=new URLSearchParams({view:'Documents'})
 for(const k of fields)if(state[k])p.set('doc_'+k,state[k])
 if(focus)p.set('doc_focus',focus)
 if(origin)p.set('product_from',origin.query)
 if(focus&&y!=null&&Number.isFinite(+y))p.set('doc_y',String(+y))
 return '?'+p
}
export function documentHealthURL(d){
 return d.id&&d.reasons?.length&&d.hasHealthCheck!==false?'?view=Health&area=Documentation&q='+encodeURIComponent(d.id):null
}
// A reader opened from saved filters can have context without a focus ID.
export function libraryReturn(params,origin){
 const state=readState(params),focus=params.get('doc_focus')
 if(!focus&&!Object.values(state).some(Boolean))return origin
 return {href:'studio.html'+libraryURL(state,focus,params.get('doc_y'),origin),label:'← Back to results',
  title:state.q?'Return to results for “'+state.q+'”':'Return to your document list and filters'}
}
// Only relay whitelisted reader state to known documents in this export.
export function readerContext(current,items,origin){
 const base=new URL('.',current)
 const files=new Set(items.map(x=>base.href+x.url))
 function includes(href){
  if(!href||href.startsWith('#'))return false
  try{return files.has(new URL(href,current).href.split(/[?#]/)[0])}catch{return false}
 }
 const p=current.searchParams,focus=p.get('doc_focus')
 const extra=new URLSearchParams(libraryURL(readState(p),focus,p.get('doc_y')))
 extra.delete('view')
 if(origin)extra.set('product_from',origin.query)
 function link(href,q=p.get('reader_q')){
  if(!includes(href))return href
  const url=new URL(href,current)
  for(const [key,value] of extra)url.searchParams.set(key,value)
  if(q)url.searchParams.set('reader_q',q)
  else url.searchParams.delete('reader_q')
  return url.href
 }
 return {link,includes}
}
export function readerURL(row,state,y,origin){
 const p=new URLSearchParams(libraryURL(state,row.id,y,origin))
 p.delete('view')
 return row.url+'?'+p+(row.anchor?'#'+encodeURIComponent(row.anchor):'')
}
export function prepare({items,features={}}){
 return {features,items:items.map(d=>{
  const meta=[
   ['Title',d.title],['Title',d.label],['Document ID',d.id],
   ['Change',d.change?.id],['Change',d.change?.title],['File',d.path],['File',d.file],['Domain',d.domain],['Type',d.type],
   ...(d.features||[]).map(id=>['Feature',[id,features[id]].filter(Boolean).join(' · ')])
  ].filter(([,v])=>v).map(([k,v])=>[k,v,norm(v)])
  const sections=(d.sections||[]).map(s=>({...s,h:norm(s.heading),t:norm(s.text)}))
  return {...d,meta,sections}
 })}
}
const contains=(s,words)=>words.every(w=>s.includes(w))
function excerpt(text,key,words){
 const at=Math.max(0,key.indexOf(words.find(w=>key.includes(w))||'')-44)
 return (at?'…':'')+text.slice(at,at+146)+(text.length>at+146?'…':'')
}
function match(d,words){
 const exact=d.meta.find(([,v,k])=>contains(k,words))
 if(exact)return {reason:exact[0],snippet:exact[1]}
 const rest=words.filter(w=>!d.meta.some(([,v,k])=>k.includes(w)))
 if(!rest.length)return {reason:'Metadata',snippet:d.path}
 let best,score=0
 const found=new Set()
 for(const s of d.sections){
  const hits=rest.filter(w=>s.h.includes(w)||s.t.includes(w))
  for(const term of hits)found.add(term)
  if(hits.length>score){best=s;score=hits.length}
  if(score===rest.length)break
 }
 if(!best||found.size!==rest.length)return
 const heading=contains(best.h,rest)
 return {anchor:best.anchor,reason:heading?'Heading':score===rest.length?'Text':'Multiple sections',
  heading:best.heading,snippet:heading?'':excerpt(best.text,best.t,rest)}
}
export function searchDocuments(items,state={}){
 const words=norm(state.q).split(' ').filter(Boolean)
 const rows=[]
 for(const d of items){
  if(['collection','domain','type','health','updated'].some(k=>state[k]&&d[k]!==state[k]))continue
  if(state.feature&&!d.features?.includes(state.feature))continue
  if(!words.length){rows.push(d);continue}
  const result=match(d,words)
  if(result)rows.push({...d,...result})
 }
 if(state.sort==='updated')rows.sort((a,b)=>(b.updated||'').localeCompare(a.updated||''))
 if(state.sort==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}))
 return rows
}
export function groupDocuments(items,mode){
 const map=new Map()
 for(const d of items){
  const key=mode==='none'?'':mode==='type'?d.type:d.change?'change/'+d.change.id:mode==='domain'&&d.domain?d.domain:d.collection
  if(!map.has(key))map.set(key,[])
  map.get(key).push(d)
 }
 return [...map].map(([key,rows])=>({rows,change:key.startsWith('change/')?rows[0].change:null,label:key.startsWith('change/')?[rows[0].change.id,rows[0].change.title].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · '):key}))
}
export const entityLink=(view,key,id)=>'studio.html?view='+view+'&'+key+'='+encodeURIComponent(id)
export function relations(d,catalog){
 const items=[]
 if(d.change)items.push(['Change',d.change.id,entityLink('Changes','change',d.change.id)])
 if(d.domain)items.push(['Domain',d.domain,'studio.html?view='+encodeURIComponent(d.domain)])
 for(const id of d.features||[])items.push(['Feature',catalog.features[id]||id,entityLink('FeaturePassport','feature',id)])
 for(const id of d.referencedBy||[]){
  const ref=catalog.items.find(x=>x.id===id)
  if(ref)items.push(['Referenced by',ref.title,ref.url])
 }
 return items
}
