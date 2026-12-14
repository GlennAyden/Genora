import {productReturn} from './product-return.mjs'
import {libraryReturn,readerContext,documentHealthURL,loadDocuments,searchDocuments,relations,groupDocuments} from './document-search.mjs'

const find=id=>document.getElementById(id)
function make(tag,text,href){
 const node=document.createElement(tag)
 if(text)node.textContent=text
 if(href)node.href=href
 return node
}
// Decorative paths only. Text labels stay available at compact widths.
const symbols={
 browse:'M3 4h18v16H3z M9 4v16',
 outline:'M3 4h18v16H3z M15 4v16',
 focus:'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5',
 exit:'M4 9h5V4 M20 9h-5V4 M9 20v-5H4 M15 20v-5h5',
 copy:'M8 8h12v12H8z M4 15V4h11',
 page:'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h5',
 arrow:'M5 12h14 M13 6l6 6-6 6'
}
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('aria-hidden','true')
 svg.setAttribute('viewBox','0 0 24 24')
 svg.setAttribute('class','reader-icon')
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',symbols[name])
 svg.append(path)
 return svg
}
function panels(){
 const slim=matchMedia('(max-width: 68rem)')
 const browse=find('browse'),outline=find('outline'),focus=find('focus-reading')
 const buttons=[browse,outline]
 for(const button of buttons)button.replaceChildren(icon(button.id),make('span',button.textContent))
 let visible,prior
 function paint(){
  for(const b of buttons){
   const on=visible.includes(b)
   b.setAttribute('aria-expanded',String(on))
   find(b.getAttribute('aria-controls')).hidden=!on
  }
  document.body.classList.toggle('left-open',visible.includes(browse))
  document.body.classList.toggle('right-open',visible.includes(outline))
  find('content').inert=slim.matches&&visible.length>0
  document.documentElement.classList.toggle('reading-focus',!!prior)
  focus.setAttribute('aria-pressed',String(!!prior))
  focus.title=prior?'Exit focus':'Focus mode'
  focus.replaceChildren(icon(prior?'exit':'focus'),make('span',focus.title))
 }
 function layout(){
  if(slim.matches)buttons.find(b=>find(b.getAttribute('aria-controls')).contains(document.activeElement))?.focus({preventScroll:true})
  visible=slim.matches?[]:buttons
  prior=null
  paint()
 }
 layout()
 slim.addEventListener('change',layout)
 function close(){
  if(!slim.matches||!visible.length)return
  visible[0].focus({preventScroll:true})
  visible=[]
  paint()
 }
 for(const b of buttons)b.onclick=()=>{
  prior=null
  visible=visible.includes(b)?visible.filter(x=>x!==b):slim.matches?[b]:[...visible,b]
  paint()
  if(slim.matches&&visible.length)find(b.getAttribute('aria-controls')).querySelector('input,a,button,summary')?.focus({preventScroll:true})
 }
 focus.onclick=()=>{
  if(prior){visible=prior;prior=null}
  else{prior=visible;visible=[]}
  paint()
 }
 document.querySelector('.skip').addEventListener('click',close)
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||document.fullscreenElement)return
  if(prior)focus.click()
  else close()
 })
 return close
}
export function activeSection(links,hash,top,bottom,atEnd){
 // Multiple headings can share a scroll position on short pages.
 const target=links.find(([a,h])=>a.hash===hash&&h.getBoundingClientRect().top>=top-4&&h.getBoundingClientRect().top<bottom)
 if(target)return target[0]
 if(atEnd)return links.at(-1)[0]
 return links.findLast(([,h])=>h.getBoundingClientRect().top<=top+36)?.[0]||links[0][0]
}
function contents(close){
 const links=[...document.querySelectorAll('#toc a')].map(a=>[a,find(decodeURIComponent(a.hash.slice(1)))]).filter(([,h])=>h)
 if(!links.length)return
 const status=find('doc-status')
 for(const [link,heading] of links){
  link.addEventListener('click',()=>{
   close()
   heading.tabIndex=-1
   heading.focus({preventScroll:true})
  })
  const copy=make('button')
  copy.append(icon('copy'))
  copy.className='copy-section'
  copy.title='Copy section link'
  copy.setAttribute('aria-label','Copy section link · '+link.textContent)
  copy.onclick=async()=>{
   const url=new URL(location.href)
   if(document.body.dataset.document)url.pathname=new URL(document.body.dataset.document,url).pathname
   url.search=''
   url.hash=link.hash
   status.replaceChildren()
   try{
    await navigator.clipboard.writeText(url.href)
    status.textContent='Section link copied'
   }catch{
    const field=make('input')
    field.readOnly=true
    field.value=url.href
    field.setAttribute('aria-label','Section link')
    status.append('Copy this link',field)
    field.select()
   }
   status.scrollIntoView({block:'nearest'})
  }
  link.after(copy)
 }
 let current
 function active(){
  const pos=document.querySelector('.reader-tools').getBoundingClientRect().bottom
  const atEnd=scrollY>0&&scrollY+innerHeight>=document.documentElement.scrollHeight-2
  const next=activeSection(links,location.hash,pos,innerHeight,atEnd)
  if(current===next)return
  current?.removeAttribute('aria-current')
  next.setAttribute('aria-current','location')
  current=next
 }
 addEventListener('hashchange',active)
 addEventListener('scroll',active,{passive:true})
 addEventListener('resize',active)
 active()
}
// Enhance only simple, top-level lists of known document links in an index.
// Keep the original list, anchors, order, fragments and accessible names.
export function documentLinks(list,includes){
 const anchors=[]
 for(const li of list.children){
  const link=li.firstElementChild
  if(li.childElementCount!==1||link?.tagName!=='A'||link.childElementCount||!link.textContent.trim())return
  if([...li.childNodes].some(node=>node!==link&&node.textContent.trim()))return
  if(!includes(link.getAttribute('href')))return
  anchors.push(link)
 }
 if(anchors.length>=2)return anchors
}
function indexLinks(includes){
 for(const list of document.querySelectorAll('.document article > ul')){
  const anchors=documentLinks(list,includes)
  if(!anchors)continue
  list.classList.add('doc-links')
  list.setAttribute('role','list')
  for(const a of anchors)a.replaceChildren(icon('page'),make('span',a.textContent),icon('arrow'))
 }
}
function setupNavigation(d,catalog,context){
 const {items}=catalog
 const reading=find('konten')
 const group=d.change?items.filter(x=>x.change?.id===d.change.id):items
 const pos=group.indexOf(d)
 const label=d.change?'Changes':d.collection
 const crumb=make('div')
 crumb.className='doc-crumb'
 crumb.append(make('span',label))
 if(d.change)crumb.append(make('a',[d.change.id,d.change.title].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · '),'studio.html?view=Changes&change='+encodeURIComponent(d.change.id)))
 else if(d.domain)crumb.append(make('a',d.domain,'studio.html?view='+encodeURIComponent(d.domain)))
 crumb.append(make('span',d.type))
 reading.replaceChildren(crumb,make('span',(pos+1)+' / '+group.length))
 function item(x){
  const link=make('a',x.label||x.title,context(x.url))
  if(x.lang)link.lang=x.lang
  if(x.id===d.id)link.setAttribute('aria-current','page')
  const li=make('li')
  li.append(link)
  return li
 }
 const list=find('doc-list')
 if(d.change){
  list.before(make('h2','In this change'))
  list.append(...group.map(item))
  const more=make('details')
  more.append(make('summary','Other documents'))
  for(const g of groupDocuments(items.filter(x=>!group.includes(x)))){
   const ol=make('ol')
   ol.append(...g.rows.map(item))
   more.append(make('h2',g.label),ol)
  }
  if(more.childElementCount>1)list.after(more)
  const pager=document.querySelector('.pager')
  function step(row,label){
   if(!row)return make('span')
   const a=make('a',null,context(row.url))
   a.append(make('small',label),make('strong',row.label||row.title))
   return a
  }
  pager.replaceChildren(step(group[pos-1],'← Previous'),step(group[pos+1],'Next →'))
  if(group.length===1)pager.hidden=true
 }else{
  for(const g of groupDocuments(items)){
   const li=make('li'),ol=make('ol')
   ol.append(...g.rows.map(item))
   li.append(make('h2',g.label),ol)
   list.append(li)
  }
  for(const a of document.querySelectorAll('.pager a'))a.href=context(a.href)
 }
 const related=find('related')
 const links=relations(d,catalog).filter(([kind])=>!['Domain','Change'].includes(kind))
 if(links.length)related.append(make('h2','Related'))
 for(const [kind,name,href] of links)related.append(make('a',kind+' · '+name,kind==='Referenced by'?context(href):href))
 const details=make('details')
 details.append(make('summary','Document details'),make('code',d.id),make('code',d.path),make('p','Content hash · '+d.revision),make('p','Health · '+d.health))
 for(const reason of d.reasons||[])details.append(make('p',reason))
 if(d.updated)details.append(make('p','Updated · '+d.updated))
 const health=documentHealthURL(d)
 if(health)details.append(make('a','Open Health →','studio.html'+health))
 related.append(details)
 for(const a of document.querySelectorAll('.document article a[href]')){
  const href=a.getAttribute('href')
  const next=context(href)
  if(next!==href)a.href=next
 }
}
function readerSearch(catalog,{link,includes}){
 const input=find('search'),results=find('results'),status=document.querySelector('.search-status')
 const nav=find('doc-list').parentElement
 document.querySelector('.search').hidden=false
 input.value=new URLSearchParams(location.search).get('reader_q')||''
 // Keep copied and new-tab links current, without touching external or Studio destinations.
 const links=[...document.querySelectorAll('.layout a[href]')].filter(a=>includes(a.getAttribute('href')))
 function show(event){
  const q=input.value.trim()
  if(event){
   const url=new URL(location.href)
   if(q)url.searchParams.set('reader_q',q)
   else url.searchParams.delete('reader_q')
   history.replaceState(history.state,'',url.href)
   for(const a of links)a.href=link(a.href,q)
  }
  nav.hidden=!!q
  results.replaceChildren()
  status.textContent=''
  if(!q)return
  const matches=searchDocuments(catalog.items,{q})
  status.textContent=matches.length?matches.length+(matches.length===1?' document':' documents')+' found':'No matching documents.'
  for(const row of matches){
   const result=make('a',row.title,link(row.url+(row.anchor?'#'+encodeURIComponent(row.anchor):''),q))
   const sub=[row.change?.id,row.reason==='Title'?'':row.reason,row.heading,row.reason!=='Title'&&row.snippet].filter(Boolean).join(' · ')
   if(sub)result.append(make('small',sub))
   const li=make('li')
   li.append(result)
   results.append(li)
  }
  if(!matches.length){
   const reset=make('button','Clear search')
   reset.onclick=()=>{input.value='';show(true);input.focus()}
   status.append(' ',reset)
  }
 }
 input.addEventListener('input',show)
 show()
}
export function startReader(){
 const close=panels()
 contents(close)
 const params=new URLSearchParams(location.search)
 const back=find('back-results')
 const origin=productReturn(params)
 const destination=!document.body.dataset.public&&libraryReturn(params,origin)
 if(destination){
  back.href=destination.href
  back.textContent=destination.label
  back.title=destination.title||destination.label
 }else back.title=document.body.dataset.public?'First document':'Open the full document library'
 loadDocuments().then(catalog=>{
  const context=readerContext(new URL(location.href),catalog.items,origin)
  const name=decodeURIComponent(location.pathname.split('/').pop())||'index.html'
  const canonical=document.body.dataset.document||name
  const d=catalog.items.find(x=>x.url===canonical)
  if(!d)throw Error('Document absent from current build')
  // doc_focus is a return target, never an instruction to redirect the reader.
  if(name===document.body.dataset.numbered&&!params.has('figure')){
   const hint=catalog.items.find(x=>x.id===params.get('doc_focus'))
   const note=make('aside','Numbered link · Confirm the document. ')
   note.className='document-alias'
   note.setAttribute('aria-label','Legacy document link')
   for(const item of [d,...(hint&&hint!==d?[hint]:[])]){
    note.append(make('a',item.title,item.url+location.search+location.hash),document.createTextNode(' · '))
   }
   note.append(make('a','Browse documents',back.href))
   document.querySelector('article').prepend(note)
  }
  if(d.type==='Index')indexLinks(context.includes)
  setupNavigation(d,catalog,context.link)
  if(document.body.dataset.public)for(const a of document.querySelectorAll('#related a[href^="studio.html"]'))a.remove()
  readerSearch(catalog,context)
 }).catch(()=>{
  const message=make('p','Document index unavailable. ')
  message.setAttribute('role','status')
  message.append(make('a','Browse documents',back.href))
  find('doc-list').before(message)
  if(find('doc-side').contains(document.activeElement))message.querySelector('a').focus()
 })
}
