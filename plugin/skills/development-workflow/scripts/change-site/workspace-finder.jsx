import React,{useMemo,useState} from 'react'
import {Button,Row,useWorkspace,Empty} from './workspace-ui.jsx'
import {link,pages,label,matches} from './workspace-route.mjs'

const sections={
 Product:['Brief','Goals & Metrics','Users & Roles','Requirements','Scope & Constraints'],
 Features:['Feature list','Dependencies','Lifecycle','Suggested mappings'],
 Design:['Gallery','Screens','Canvas','Prototype','Library'],
 Architecture:['Project map','Full-stack','Backend','Database','Inventory','Impact'],
 Quality:['Validation','Health','Testing','Review','Import & integrity','Retest','Coverage','Cases & evidence','Visual','Runtimes','Saved drafts'],
 Releases:['Overview','Versions','Readiness','Distribution'],
 Operations:['Overview','Monitoring','Environments','Incidents','Security'],
 Knowledge:['Library','Project Memory','Registry','Export','Handoff'],
 Settings:['General','Project & access','Diagnostics','Storage & recovery','Utilities','Developer Tools','Runtime','Dependencies','Connection']
}
const functions=Object.entries(sections).flatMap(([page,tabs])=>tabs.map((t,i)=>[t,page,link(page,i?t:null)]))
const locations=pages.map(p=>[p,sections[p]?.[0]||'Project summary',link(p)])
const summaries=['Project summary','Brief and requirements','Feature list','Screen gallery','Project map','Check evidence','Readiness','Incidents']
const quality=[
 ['Validation','Assess goals and target readiness'],['Health','Check source findings'],
 ['Import & integrity','Verify references and recovery'],['Retest','Prioritize reruns'],
 ['Coverage','Find missing links'],['Cases & evidence','Inspect case evidence'],
 ['Visual','Compare reference and capture'],['Runtimes','Check environments'],
 ['Review','Assess six domains'],['Drafts & recovery','Manage local notes','Saved drafts']
]
const explore=['Classic Studio','Studio','?view=Overview']
const development=['Development','Current work','?development=overview']
const itemRows=(rows,page,tab,detail=r=>r.id)=>rows?.filter(r=>r.id&&!r.ambiguous&&!r.identityIssue)
 .map(r=>[label(r),page,link(page,tab,r.id),detail(r),r.id])||[]
function records(data){
 return [
 ...itemRows(data.features.items,'Features','Passport',r=>[r.id,r.description].filter(Boolean).join('　/　')),
 ...itemRows(data.design.screens,'Design','Preview',s=>s.route),
 ...itemRows(data.knowledge.documents,'Knowledge','Reader'),
 ...itemRows(data.product.requirements,'Product','Requirements').map(r=>[r[0],'Requirements',...r.slice(2)]),
 ...itemRows(data.architecture.nodes,'Architecture',null),
 ...itemRows(data.quality.cases,'Quality','Cases & evidence'),
 ...itemRows(data.releases.items,'Releases','Versions',r=>r.build),
 ...itemRows(data.operations.incidents,'Operations','Incidents')]
}
function mapEntries(page){
 if(page==='Quality')return quality.map(([name,description,tab])=>[name,description,link(page,tab||name)])
 if(page==='Knowledge')return locations.slice(0,8).map(([title,,href],i)=>[title,summaries[i],href])
 return [...functions.filter(r=>r[1]===page),...locations.filter(r=>r[0]!==page)]
}
function shortcuts(page){
 if(page==='Quality')return [locations[0],['Requirements','',link('Product','Requirements')],locations[4],locations[6],development]
 if(page==='Knowledge')return [['Knowledge map','',link('Knowledge','Registry',null,{section:'Graph'})],locations[9],development]
 if(page==='Design')return [['All screens','',link('Design','Screens')],['Library','',link('Design','Library')]]
 return [['Find feature','',link('Features')],['Requirements','',link('Product','Requirements')],['Library','',link('Knowledge')]]
}
export function Finder({map=false}){
 const {data,page,close}=useWorkspace()
 const [query,set]=useState(''),[scope,select]=useState('All'),[limit,more]=useState(40)
 const entries=useMemo(()=>map?mapEntries(page):records(data),[data,page,map])
 const title=map?(page==='Quality'?'Quality function map':'Workspace navigation'):page==='Design'?'Find a screen':'Search Studio'
 const local=page==='Design'?'Design':'Features'
 const suggestions=page==='Knowledge'?
  [['Original Markdown','Search by title, ID or section',link('Knowledge')],['Project Memory','Decisions and rationale',link('Knowledge','Project Memory')],['Features','Find a feature, user story or requirement.',link('Features')]]:
  entries.filter(r=>r[1]===local)
 const pool=map?entries:scope==='Functions'?[...locations,...functions]:scope==='Explore'?entries:
  !query.trim()&&suggestions.length?suggestions:[...locations,...entries,...functions,development,explore,['All Studio tools','Studio','?view=Explore']]
 const found=pool.filter(([name,context,,detail,id])=>matches(query,name,context,detail,id))
 function key(e){
  if(!['ArrowUp','ArrowDown','Enter'].includes(e.key)||e.isComposing)return
  const items=Array.from(e.currentTarget.querySelectorAll('.gw-find-grid a'))
  if(!items.length)return
  const i=items.indexOf(e.target)
  if(e.key==='Enter'){
   if(e.target.type==='search'){e.preventDefault();items[0].click()}
   return
  }
  e.preventDefault()
  items[(i+(e.key==='ArrowDown'?1:i<0?0:-1)+items.length)%items.length].focus()
 }
 const description=page==='Quality'?'Open a section or review the linked project pages.':'Workspace　/　Open a connected destination.'
 return <div className={'gw-find gw-find-'+page.toLowerCase()+(map?' gw-find-map':'')} onKeyDown={key}>
 <div><small>{page==='Knowledge'?'Knowledge　/　Library':page==='Quality'?'Genora　/　Workspace':(data.project.title||'Workspace')+'　/　'+page}</small>
 <Button aria-label="Close" onClick={close}>×</Button><h2>{title}</h2>
 {map?<p>{description}</p>:<div className="gw-find-controls">
 <input type="search" aria-label="Search Studio" placeholder="Search Studio" value={query} onChange={e=>{set(e.target.value);more(40)}}/>
 {['All','Functions','Explore'].map(s=><Button key={s} aria-pressed={scope===s} kind={scope===s?'selected':''} onClick={()=>{select(s);more(40)}}>{s}</Button>)}</div>}</div>
 <div className="gw-find-grid">{found.slice(0,limit).map(([name,group,href,detail],i)=>
 <Row key={href+'-'+i} title={name} detail={map||!detail?group:query?group+'　/　'+detail:detail} href={href}/>)}
 {!found.length&&<Empty>No results</Empty>}
 {found.length>limit&&<Button onClick={()=>more(limit+40)}>Show more</Button>}</div>
 {page==='Knowledge'&&<div className="gw-find-notice">Archive records and demo examples are labeled separately.</div>}
 <div className="gw-find-foot">{shortcuts(page).map(([name,,href],i)=><Button key={href} href={href} kind={i?'':'selected'}>{name}</Button>)}</div>
 </div>
}
