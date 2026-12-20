import React,{useRef,useState,useContext,createContext} from 'react'
import {Button,useWorkspace} from './workspace-ui.jsx'
import {link} from './workspace-route.mjs'

// A memory-only sandbox. Deliberately has no project, model, storage or write API.
const Simulation=createContext(null)
export const useSimulation=()=>useContext(Simulation)
const defaults={viewport:'Desktop',state:'Default',profile:'Web & mobile',access:'Read-only'}
export function SimulationProvider({children}){
 const [demo,set]=useState(defaults)
 return <Simulation.Provider value={{demo,change:patch=>set(current=>({...current,...patch})),reset:()=>set(defaults)}}>{children}</Simulation.Provider>
}
const controls=[
 ['viewport','Viewport',['Desktop','Tablet','Mobile']],
 ['state','Page state',['Default','Loading','Empty','Error','Offline']],
 ['profile','Project profile',['Web & mobile','API only']],
 ['access','Access mode',['Read-only','Editable']]
]
function Demo({demo,change,title}){
 const {model}=useWorkspace()
 const api=demo.profile==='API only'
 if(demo.state==='Loading')return <p role="status">Loading sample data…</p>
 if(demo.state==='Empty')return <p role="status">No sample records</p>
 if(demo.state==='Error')return <><p role="alert">Demo request failed</p><Button onClick={()=>change({state:'Default'})}>Retry</Button></>
 return <div className="gws-card" data-access={demo.access}>
 <strong>{api?'API only':title}</strong>
 {demo.state==='Offline'?<small>Offline · Cached example</small>:demo.access==='Editable'&&<small>Editable demo</small>}
 {api&&model.demo?<Button href={link('Design','Library',null,{section:'Assets'})}>View assets</Button>:<><div/><div/><div/></>}</div>
}
export function DeveloperTools({pick}){
 const {model,data,close,page,returnToWorkspace}=useWorkspace()
 const {demo,change,reset}=useSimulation()
 const confirmation=useRef(null)
 function control([key,fallback,values]){
  const id={viewport:'viewport',state:'page-state',profile:'project-profile',access:'demo-access'}[key]
  const name=data.settings.developerTools.tools.find(tool=>tool.id===id)?.label||fallback
  return <div className="gws-control" key={key}><strong>{name}</strong>
  <div role="group" aria-label={name}>{values.map(v=><Button key={v} kind={demo[key]===v?'selected':''} aria-pressed={demo[key]===v} onClick={()=>change({[key]:v})}>{v}</Button>)}</div></div>
 }
 return <div className="gws-demo">
 {controls.slice(0,2).map(control)}
 <div className="gws-frame"><div className="gws-sample" data-size={demo.viewport} role="region" aria-label="Demo preview"><small>{demo.viewport}</small>
 <Demo demo={demo} change={change} title={model.demo?data.project.title:'Demo project'}/></div></div>
 {controls.slice(2).map(control)}
 <div role="status">The sample changes only this preview.</div>
 <div className="gws-footer"><Button kind="primary" onClick={()=>pick('Project & access')}>Project & access</Button>
 <Button onClick={()=>confirmation.current.showModal()}>Reset demo…</Button>
 <Button onClick={e=>e.currentTarget.closest('dialog')||page!=='Settings'?close():returnToWorkspace()}>Done</Button></div>
 <dialog ref={confirmation} aria-label="Reset demo?" onCancel={e=>e.stopPropagation()}>
 <div><b className="gw-note">Settings　/　Developer Tools</b><h2>Reset demo?</h2>
 <p>This resets only the four simulation controls for the current preview.</p>
 <div className="gws-defaults"><strong>Desktop　·　Default　·　Web & mobile　·　Read-only</strong>
 <p>Theme, sidebar, review drafts and project files stay unchanged.</p></div>
 <div className="gws-footer"><Button onClick={()=>confirmation.current.close()}>Cancel</Button>
 <Button kind="primary" onClick={()=>{reset();confirmation.current.close()}}>Reset demo</Button></div></div></dialog>
 </div>
}
