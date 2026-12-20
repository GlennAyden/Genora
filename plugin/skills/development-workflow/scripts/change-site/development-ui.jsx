import React,{createContext,useContext,useState,useRef} from 'react'
import {Button,Row,Empty} from './workspace-ui.jsx'
import {link,matches} from './workspace-route.mjs'
import {titles} from './development-route.mjs'
export const DevelopmentContext=createContext(null)
export const useDevelopment=()=>useContext(DevelopmentContext)
export const useRoadmapState=(name,initial)=>usePageState('roadmap:'+name,initial)

// Transient, per-entry selections only. Never serialize project records or draft text.
export function usePageState(name,initial){
 const {entry,viewState}=useDevelopment()
 const key=entry+'|'+name
 const [value,set]=useState(()=>viewState.has(key)?viewState.get(key):typeof initial==='function'?initial():initial)
 const current=useRef(value)
 function change(v){
  current.current=typeof v==='function'?v(current.current):v
  viewState.set(key,current.current)
  set(current.current)
 }
 return [value,change]
}
export function Search({map=false}){
 const {data,url,available}=useDevelopment()
 const [q,set]=useState('')
 const work=[...data.overview.active||[],...data.overview.planned||[]].filter(w=>w.id&&!w.ambiguous&&!w.identityIssue)
 const rows=[
  ...available.map(page=>[titles[page],'Development',url(page)]),
  ...work.map(w=>[w.title,w.id,url('overview',{change:w.id})]),
  ['Workspace','Project overview',link('Overview')],['Quality','Workspace',link('Quality')],
  ['Knowledge','Workspace',link('Knowledge')],['Tasks','Classic Studio','?view=Tasks'],
  ['Developer Tools','Settings',link('Settings','Developer Tools')]
 ].filter(([a,b])=>matches(q,a,b))
 return <>{!map&&<input aria-label="Search Studio" type="search" placeholder="Find pages or work…" value={q} onChange={e=>set(e.target.value)}/>}
 {rows.length?rows.map(([a,b,href],i)=><Row key={i} title={a} detail={b} href={href}/>):<Empty>No matching records</Empty>}</>
}
export function Preview(){
 const {demo,go,close,openSettings}=useDevelopment()
 return <div className="gw-stack"><p>{demo?'This simulation is separate from your project.':'Preview Development using a separate sample project.'}</p>
 <div className="gw-bar"><Button kind="primary" onClick={()=>go('overview',{},!demo)}>{demo?'Return to project':'Open simulation'}</Button>
 <Button onClick={()=>openSettings('Developer Tools')}>Developer Tools</Button>
 <Button onClick={close}>Cancel</Button></div></div>
}
