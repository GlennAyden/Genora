// Build only. Reuse resolved link tokens, project IDs, change packages and Health.
import {isMermaid} from './document-pages.mjs'
const unique=values=>[...new Set(values.filter(Boolean))]
function groups(rows,key){
 const map=new Map()
 for(const row of rows||[]){
  const k=row[key]
  if(!map.has(k))map.set(k,[])
  map.get(k).push(row)
 }
 return map
}
function readPage(page,byURL){
 let diagramCount=0
 let section={anchor:'',heading:'',text:[]}
 const sections=[section],links=new Set(),broken=new Set()
 for(const [i,token] of page.tokens.entries()){
  if(isMermaid(token))diagramCount++
  if(token.type==='heading_open'){
   const anchor=token.attrGet('id')
   section={anchor,heading:page.headings.get(anchor)||'',text:[]}
   sections.push(section)
  }
  if(token.type==='inline'){
   for(const child of token.children||[]){
    if(child.type==='link_open'){
     const id=byURL.get(child.attrGet('href')?.split(/[?#]/)[0])
     if(id)links.add(id)
     if(child.attrGet('class')==='unavailable-reference')broken.add(section.heading||page.title)
    }
   }
   if(page.tokens[i-1]?.type==='heading_open')continue
   section.text.push((token.children||[]).map(t=>t.type.endsWith('break')?' ':t.content||'').join(''))
  }
  if(['fence','code_block'].includes(token.type)&&! /^(?:genora-|gramework-|mermaid\b)/i.test(token.info?.trim()||''))section.text.push(token.content)
 }
 return {diagramCount,links:[...links],broken:[...broken],sections:sections.map(s=>({...s,text:s.text.join(' ').replace(/\s+/g,' ').trim()})).filter(s=>s.heading||s.text)}
}
const docTypes={proposal:'Proposal',plan:'Plan',review:'Review',brief:'Brief',requirements:'Requirements',investigation:'Investigation',design:'Design',validation:'Validation',summary:'Summary'}
export function documentIndex(m,pages){
 const c=m.content
 const byURL=new Map(m.docs.map(d=>[d.url,d.id]))
 const domains=new Map(m.review.domains.map(name=>[name.toLowerCase(),name]))
 const keys=new Map(m.review.docs.map(d=>[d.url,d.key?.toLowerCase()]))
 const packages=new Map((c.changePages?.items||[]).flatMap(g=>g.docs.map(id=>[id,g])))
 const notes=groups(c.health?.groups.find(x=>x.name==='Documentation')?.items,'id')
 const entries=new Map((c.registry?.entries||[]).map(x=>[x.id,x]))
 const incoming=groups(c.registry?.links,'to')
 const references=new Map()
 const index=m.docs.map((doc,i)=>{
  const {id,url,file,title,label,path,hash}=doc
  const {sections,links,broken,diagramCount}=readPage(pages[i],byURL)
  for(const to of links)if(to!==id){
   if(!references.has(to))references.set(to,[])
   references.get(to).push(id)
  }
  const pkg=packages.get(id),key=keys.get(url)
  const domain=domains.get(key)||''
  const isIndex=key==='index'||/^index\.md$/i.test(file)
  const collection=pkg||doc.change?'Changes':domain||isIndex?'Project':'Other'
  const stem=file.replace(/^\d+[-. ]+/,'').replace(/\.md$/i,'').toLowerCase()
  const type=pages[i].packageRole==='reference'?'Reference':collection==='Changes'?(Object.hasOwn(docTypes,stem)?docTypes[stem]:pkg?.docs.length===1?'Note':'Change document')
   :isIndex?'Index':domain?'Domain':'Reference'
  const related=unique([...(incoming.get(id)||[]).map(r=>r.from),...(pkg?.scope.features||[])])
  const features=related.filter(k=>entries.get(k)?.type==='features'||pkg?.scope.features.includes(k))
  const problems=notes.get(id)||[]
  const reasons=unique([...problems.map(x=>x.message),...broken.map(x=>'Unavailable link in '+x)])
  const health=broken.length?'Broken reference':problems.some(x=>x.code==='empty')?'Incomplete':reasons.length?'Needs review':'Unknown'
  const change=pkg?{id:pkg.id,title:pkg.title}:null
  // Only expose an explicit document date. Build time and package events describe different things.
  const date=pages[i].front
  const value=date?.match(/^(?:updatedAt|updated|last_updated):\s*["']?(\d{4}-\d{2}-\d{2})(?:T[^\s"']+)?["']?\s*$/mi)?.[1]
  const updated=value&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)?value:undefined
  return {id,url,file,title,label,lang:doc.lang,path,collection,type,domain,change,sections,diagramCount,health,reasons,hasHealthCheck:problems.length>0,features,updated,revision:hash?.slice(0,12)}
 })
 for(const d of index)d.referencedBy=references.get(d.id)||[]
 const features=Object.fromEntries((c.features||[]).map(f=>[f.id,f.name||f.id]))
 return {items:index,features}
}
