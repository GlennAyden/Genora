// Use Mermaid's parsed edges. Never infer navigation from the drawing positions.
const plain=value=>String(value??'').replace(/<br\s*\/?>/gi,' ').replace(/\s+/g,' ').trim()
export function flowText(db){
 const vertices=db.getVertices?.(),edges=db.getEdges?.()
 if(!(vertices instanceof Map)||!Array.isArray(edges))return []
 const names=new Map(),counts=new Map(),seen=new Set()
 for(const [id,node] of vertices){
  const label=plain(node.text)||id
  names.set(id,label)
  counts.set(label,(counts.get(label)||0)+1)
 }
 const name=id=>counts.get(names.get(id))>1?names.get(id)+' ('+id+')':names.get(id)||id
 const lines=[]
 for(const edge of edges){
  if(edge.stroke==='invisible')continue
  const a=name(edge.start),b=name(edge.end),label=plain(edge.text)
  const relation=edge.type==='double_arrow_point'?'links both ways with':edge.type==='arrow_point'?'leads to':'connects with'
  lines.push({a,relation,b,label})
  seen.add(edge.start);seen.add(edge.end)
 }
 for(const id of names.keys())if(!seen.has(id))lines.push({a:name(id)})
 return lines
}

// Repeated diagrams on this page share only the parsed relationships, never SVG IDs.
const descriptions=new Map()
async function relationships(mermaid,source){
 if(descriptions.has(source))return descriptions.get(source)
 const {db}=await mermaid.mermaidAPI.getDiagramFromText(source)
 const rows=flowText(db)
 if(descriptions.size>=12)descriptions.delete(descriptions.keys().next().value)
 if(source.length<65536)descriptions.set(source,rows)
 return rows
}
export async function addDiagramText(mermaid,figure,svg,source,kind){
 const lang=figure.closest('[lang]')?.lang
 const detail=document.createElement('details'),title=document.createElement('summary')
 detail.className='diagram-text'
 detail.lang='en'
 detail.append(title)
 const text=(parent,tag,value,language)=>{
  const el=document.createElement(tag)
  if(language)el.lang=language
  el.textContent=value
  parent.append(el)
  return el
 }
 const authored=svg.querySelector(':scope > title')?.textContent
 const description=svg.querySelector(':scope > desc')?.textContent
 const label=authored||figure.getAttribute('aria-label')
 figure.setAttribute('aria-label',label)
 svg.setAttribute('role','img')
 svg.setAttribute('aria-label',label)
 if(description)text(detail,'p',description,lang)
 let rows=[]
 if(/^flowchart|^graph/.test(kind)){
  try{
   rows=await relationships(mermaid,source)
  }catch{/* Preserve the source if the installed parser cannot expose this graph. */}
 }
 if(rows.length){
  const list=text(detail,'ol','')
  for(const {a,relation,b,label} of rows){
   const li=text(list,'li','')
   text(li,'span',a,lang)
   if(relation){
    li.append(' '+relation+' ')
    text(li,'span',b,lang)
    if(label){li.append(' · ');text(li,'span',label,lang)}
   }
  }
 }else{
  const pre=text(detail,'pre',source,lang)
  pre.tabIndex=0
 }
 title.textContent=rows.length?'Read diagram as text':'Read diagram source'
 figure.append(detail)
}
