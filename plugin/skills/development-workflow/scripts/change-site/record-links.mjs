import {memoryTypes,memoryURL} from './memory-model.mjs'
import {featureURL} from './feature-model.mjs'
import {changeURL} from './change-model.mjs'

const encode=encodeURIComponent
const testTypes=new Map([['cases','case'],['runs','run'],['findings','finding']])
export const relationship=id=>id?'?view=Relationships&id='+encode(id):'?view=Relationships'
export const testLink=(kind,id,page='?view=Testing')=>id?page+'#'+kind+'-'+encode(id):page
export const scopedLink=(view,id)=>'?view='+view+(id?'&feature='+encode(id):'')
export function assetURL(id,feature){
 const params=new URLSearchParams({view:'Assets'})
 if(feature)params.set('as_feature',feature)
 if(id)params.set('as_id',id)
 return '?'+params
}
export const runtimeLink=id=>'?view=Technical&point=32'+(id?'&target='+encode(id):'')

// IDs can be arbitrary in legacy projects. Use the registered type, never a prefix guess.
export function recordURL(type,id,m){
 if(Object.hasOwn(memoryTypes,type)&&m?.[type]?.some(x=>x.id===id))return memoryURL(memoryTypes[type],{id})
 if(type==='evidence'&&m?.evidence?.some(x=>x.id===id)&&m.runs?.some(r=>r.evidenceIds?.includes(id)))return testLink('proof',id)
 if(testTypes.has(type))return testLink(testTypes.get(type),id)
 switch(type){
  case 'assets':return assetURL(id)
  case 'features':return featureURL({},id)
  case 'changes':return changeURL({},id)
  case 'releases':return id?'?view=Releases&release='+encode(id):'?view=Releases'
  case 'tasks':return id?'?view=Tasks&task='+encode(id):'?view=Tasks'
  case 'screens':return id?'?view=Design&screen='+encode(id):'?view=ScreenMap'
  case 'targets':return runtimeLink(id)
  case 'documents':return m?.docs?.find(d=>d.id===id)?.url||relationship(id)
  case 'events':{
   const page=m?.content?.changePages?.items?.find(g=>g.events?.includes(id))
   if(page)return changeURL({},page.id,'history')
  }
 }
 return relationship(id)
}

// Both the project and change viewers can contain a collapsed historical result.
export function focusTestRecord(hash,root=document){
 let id
 try{id=decodeURIComponent(hash.slice(1))}catch{return false}
 const node=id.startsWith('proof-')?[...root.querySelectorAll('[data-evidence-id]')].find(e=>e.dataset.evidenceId===id.slice(6)):document.getElementById(id)
 if(!node||!root.contains(node))return false
 for(let group=node.closest('details');group;group=group.parentElement.closest('details'))group.open=true
 node.focus({preventScroll:true})
 const bar=document.querySelector('.testing-header')?.getBoundingClientRect().bottom||0
 node.scrollIntoView({block:node.getBoundingClientRect().height>innerHeight-2*bar?'start':'center'})
 return true
}

export function readScreen(search){
 const query=new URLSearchParams(search)
 return {id:query.get('screen'),device:query.get('device'),state:query.get('state'),viewId:query.get('variant')}
}

export function screenURL(url,{id,device,state,viewId}){
 const next=new URL(url)
 if(next.searchParams.get('screen')!==id)next.searchParams.delete('xp_option')
 for(const [key,v] of Object.entries({screen:id,device,state,variant:viewId})){
  if(v)next.searchParams.set(key,v)
  else next.searchParams.delete(key)
 }
 return next
}

// The project and change readers expose a subset of the same report.
export const testSections={
 coverage:'Coverage',impact:'Impact',matrix:'Feature coverage',readiness:'Feature readiness',
 reports:'Code coverage',inventory:'Test inventory',regression:'Regression',
 evidence:'Cases and evidence','visual-check':'Visual comparison',sources:'Source changes'
}
export function focusTestSection(hash){
 const key=hash.slice(1)
 if(!Object.hasOwn(testSections,key))return null
 const node=document.getElementById(key)
 if(!node)return false
 if(node.matches('details'))node.open=true
 const focus=node.matches('details')?node.querySelector('summary'):node
 if(focus){
  if(!focus.matches('summary'))focus.tabIndex=-1
  focus.focus({preventScroll:true})
 }
 node.scrollIntoView({block:'start'})
 return true
}

export const testingHref=key=>'?view=Testing#'+key
export function sectionFor(hash){
 const key=hash.slice(1)
 if(/^(case|run|proof)-/.test(key))return 'evidence'
 if(key.startsWith('finding-'))return 'regression'
 return Object.hasOwn(testSections,key)?key:''
}

// Browser Back can restore a filtered matrix, impact row or expanded inventory.
export function restoreTestOrigin(){
 const point=history.state?.tcOrigin
 if(!point||point.hash!==location.hash)return false
 const button=document.querySelectorAll('.tc-review button')[point.index]
 if(!button)return false
 const details=button.closest('details')
 if(details)details.open=true
 button.focus({preventScroll:true})
 window.scrollTo(0,point.y)
 history.replaceState({...history.state,tcOrigin:null},'')
 return true
}

// Keep every historic anchor addressable, including case and run permalinks.
export const testingTabs=[
 {key:'retest',label:'Retest',sections:['impact','sources']},
 {key:'coverage',label:'Coverage',sections:['coverage','matrix','readiness','reports','inventory']},
 {key:'cases',label:'Cases & evidence',sections:['evidence','regression']},
 {key:'visual',label:'Visual',sections:['visual-check']}
]
export const testingTab=hash=>testingTabs.find(t=>t.sections.includes(sectionFor(hash)))||testingTabs[0]

