import {statusKey} from './review-filters.mjs'
import {statuses} from './review-state.mjs'
import {memoryTypes} from './memory-model.mjs'
import {recordURL,testSections,testingHref} from './record-links.mjs'
import {requirementsURL} from './requirements-model.mjs'
import {integrationLink} from './engineering-route.mjs'
import {routeName,viewLabel} from './ui-labels.mjs'
import {directory} from './directory.mjs'
import {hasUI,featuresOf} from './product-data.mjs'

export const project=['Overview','Features','Perubahan','Dokumen','Kesehatan']
import {canvasModes} from './performance-data.mjs'
export {canvasModes}
export const tools=['Review','Jelajah']
export const topics=[
 ['Goals, users, and features','Ringkasan'],
 ['Flows and interfaces',...canvasModes,'Peta layar','Desain','Prototipe','Katalog','Aset'],
 ['Architecture, data, and APIs','Integrasi'],
 ['Planning and releases','Tugas','Releases'],
 ['Testing and evidence','Validasi'],
 ['Monitoring and recovery']
]
export const workViews=['Jelajah','Relasi','Paspor','Aset','Kesehatan','Memori','Simulasi','Teknis']
export const modesFor=domains=>[...new Set([...project,...tools,...workViews,'Usage',...domains,...topics.flatMap(t=>t.slice(1))])]
export function children(m,i){
 if(i===1)return hasUI(m)?['Kanvas',...topics[i].slice(1).filter(x=>!canvasModes.includes(x))]:['Aset']
 return topics[i].slice(1)
}
export function navState(m,mode){
 const domains=m.review.domains
 const active=canvasModes.includes(mode)?'Kanvas':mode==='Paspor'?'Features':mode
 const parent=domains.findIndex((d,i)=>children(m,i).includes(active))
 const hiddenExperience=parent<0&&(active==='Kanvas'||topics[1].slice(1).includes(active))
 const root=hiddenExperience?domains[1]:parent>=0?domains[parent]:domains.includes(active)||project.includes(active)||tools.includes(active)?active:'Jelajah'
 const trail=[...new Set([root,active,mode])]
 return {root,trail,active:parent>=0?active:root,parent,domain:domains.indexOf(root)}
}
export const navLabel=mode=>mode==='Peta layar'?'Screens':viewLabel(mode)
export const hrefFor=mode=>'?view='+routeName(mode)
export const reviewLink=(domain,state)=>hrefFor('Review')+(domain?'&domain='+encodeURIComponent(domain):'')+
 (state?'&rv_status='+encodeURIComponent(statusKey(state))+'#review-list':'')
export const reviewIssues=domain=>reviewLink(domain,statuses[3])

import {derived,neighbors} from './snapshot-index.mjs'
export const searchIndex=m=>derived(m,'search',buildIndex)
function buildIndex(m){
 const {domains,docs=[]}=m.review
 const items=[]
 const seen=new Set()
 function add(name,group,href,also='',recordId=''){
  if(!href||seen.has(href))return
  seen.add(href)
  items.push({name,group,href,recordId,keywords:[name,group,also].join(' ').toLowerCase()})
 }
 const addView=(x,group)=>add(canvasModes.includes(x)?'Canvas · '+navLabel(x):navLabel(x),group,hrefFor(x),[x,routeName(x),viewLabel(x),x==='Integrasi'?'api database services contracts':x==='Releases'?'release history distribution deployment release readiness':x==='Ringkasan'?'summary acceptance criteria requirements':x==='Review'?'standards checklist':x==='Features'?'paspor feature passport':x==='Aset'?'asset library':x==='Kesehatan'?'project health':canvasModes.includes(x)?'canvas kanvas':''].join(' '))
 for(const x of project)addView(x,'Project')
 domains.forEach((d,i)=>{
  addView(d,'Domains')
  for(const x of children(m,i))for(const child of x==='Kanvas'?['Wireflow',...canvasModes.filter(v=>v!=='Wireflow')]:[x])addView(child,d)
  if(d==='Validation')for(const [id,title] of Object.entries(testSections)){
   if(id==='visual-check'&&!m.screens?.length)continue
   if(!m.content?.testing&&!['regression','evidence','sources'].includes(id))continue
   add(title,'Testing',testingHref(id),id==='readiness'?'quality gate':'')
  }
  add('Review '+d,d,reviewLink(d),'checklist')
 })
 for(const x of [...tools,'Relasi','Memori','Simulasi','Teknis','Usage'])addView(x,'Tools')
 for(const g of directory)for(const t of g.items){
  add(t.name,g.title,t.href,[t.point,t.detail,t.keywords,viewLabel(t.view)].join(' '))
 }
 for(const f of featuresOf(m))add(f.name||f.id,'Features','?view=FeaturePassport&feature='+encodeURIComponent(f.id),f.id,f.id)
 for(const x of m.screens||[]){
  if(!x.id)continue
  for(const mode of ['Peta layar','Desain','Prototipe']){
   add(x.name||x.id,navLabel(mode),screenDestination(mode,x.id),[x.id,x.route,routeName(mode)].join(' '),x.id)
  }
 }
 for(const d of [...(m.docs||[]),...docs])add(d.title||d.label||d.file||d.url,'Documents',d.url,[d.id,d.file].join(' '))
 for(const c of m.content?.changePages?.items||[])add(c.title||c.id,'Changes','?view=Changes&change='+encodeURIComponent(c.id),c.id,c.id)
 return items
}

const screenDestination=(mode,id)=>hrefFor(mode)+'&screen='+encodeURIComponent(id)
// Resolve registered IDs only on exact matches. A large registry should not
// render thousands of options on every invocation of the search dialog.
export function directResult(m,query){
 const key=query.trim().toLowerCase()
 if(!key)return null
 const groups=derived(m,'direct',model=>{
  const build=(list,type)=>{
   const exact=new Map(),folded=new Map()
   if(Array.isArray(list))for(const row of list){
    if(typeof row?.id!=='string')continue
    const lower=row.id.toLowerCase()
    if(!exact.has(row.id))exact.set(row.id,row)
    if(!folded.has(lower))folded.set(lower,row)
   }
   return {exact,folded,type}
  }
  const registry=neighbors(model).index
  const folded=new Map()
  for(const [id,row] of registry)if(typeof id==='string'&&!folded.has(id.toLowerCase()))folded.set(id.toLowerCase(),row)
  return [{exact:registry,folded},...['features','assets',...Object.keys(memoryTypes)].map(type=>build(model.content?.[type]||model[type],type))]
 })
 let item
 for(const {exact,folded,type} of groups){
  const row=exact.get(query.trim())||folded.get(key)
  if(row){item=type?{...row,type}:row;break}
 }
 if(!item)return null
 return {href:destinationFor(item,m),name:[item.id,item.name!==item.id&&item.name].filter(Boolean).join(' · '),group:item.type==='screens'?'Screens':'Project record'}
}
export function destinationFor(item,m){
 const {id,type}=item
 if(type==='screens')return screenDestination('Peta layar',id)
 const tab=new Map([['endpoints','contracts'],['implementations','implementations'],['services','data'],['entities','data']]).get(type)
 const href=tab?integrationLink({id,tab}):type==='requirements'?requirementsURL({id}):recordURL(type,id,m)
 return href
}
