// Adapted from Graphify 0.9.130 affected.py (_normalize_label, _bare_name,
// resolve_seed). Copyright 2026 Safi Shamsi and the Graphify contributors.
// Apache-2.0. See SCANNER-NOTICES.md. Genora never guesses the first match.
const fold=s=>String(s||'').normalize('NFC').toLowerCase().replace(/\(\)$/,'')
const pathOf=q=>q.replaceAll('\\','/').replace(/^(\.\/)+/,'').replace(/\/+$/,'')
export const codeLanguage=n=>n.language||(/\.[cm]?jsx?$/i.test(n.path)?'javascript':/\.[cm]?tsx?$/i.test(n.path)?'typescript':
 /\.sql$/i.test(n.path)?'sql':/\.prisma$/i.test(n.path)?'prisma':undefined)
export function searchCode(index,input,{limit=40,offset=0,edgeOffset=0,location,language,entity,'in-product':product}={}){
 const path=location&&pathOf(location)
 const filters=!!(path||language||entity||product)
 const query=String(input||'').trim()
 const {nodes,edges,revision,limits}=index
 const byId=new Map(nodes.map(n=>[n.id,n]))
 const term=fold(pathOf(query))
 const hits=[],matches=[]
 let rank=9
 for(const n of nodes){
  if(entity&&fold(n.kind)!==fold(entity)||language&&fold(codeLanguage(n))!==fold(language)||
    product&&n.product!==product&&!n.products?.includes(product)||
    path&&n.path!==path&&!n.path?.startsWith(path+'/'))continue
  const name=fold(n.label),file=fold(n.path),id=fold(n.id)
  let score=filters&&!term?4:n.id===query?0:term&&[id,name,file+'::'+name].includes(term)?1:
   term&&file===term&&n.kind==='module'?2:term&&file===term?3:
   term&&[id,name,file].some(s=>s.includes(term))?4:9
  if(score<9){
   if(score<rank){rank=score;hits.length=0}
   if(score===rank)hits.push(n)
   matches.push({score,n})
  }
 }
 matches.sort((a,b)=>a.score-b.score||(a.n.id<b.n.id?-1:1))
 const chosen=hits.length===1&&rank<4?hits[0]:undefined
 const result={revision,...index.analysis&&{analysis:index.analysis},scope:'Selected static evidence. Not a runtime trace.',limits,
  status:chosen?'resolved':hits.length?'select':'not found in scope',total:matches.length,offset,
  matches:matches.slice(offset,offset+limit).map(m=>m.n)}
 if(matches.length>offset+limit)result.next=offset+limit
 if(!chosen)return result
 result.selected=chosen
 const pending=(index.unresolved||[]).filter(row=>row.from===chosen.id)
 if(pending.length){
  result.unresolved=pending.slice(edgeOffset,edgeOffset+limit)
  result.unresolvedOmitted=Math.max(0,pending.length-edgeOffset-result.unresolved.length)
 }
 for(const [side,key] of [['incoming','to'],['outgoing','from']]){
  const rows=edges.filter(e=>e[key]===chosen.id&&e.directed!==false)
  result[side]=rows.slice(edgeOffset,edgeOffset+limit).map(e=>({...e,peer:byId.get(e[key==='from'?'to':'from'])}))
  if(rows.length>edgeOffset+limit)result[side+'Omitted']=rows.length-edgeOffset-limit
 }
 return result
}
