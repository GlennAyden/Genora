import React,{useState} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {Route,join,refs} from './development-requirements-evidence.jsx'
import {intentURL,titles} from './development-route.mjs'
import {selectChangeHistory} from './development-data.mjs'
import {designAsset} from './development-design-assets.mjs'

const labels={design:'Design',attempts:'Attempts',plan:'Plan',records:'Records'}

export function LogLink({intent,children}){
 const {demo}=useDevelopment()
 const href=intent?.area==='development'&&intent.page==='task-detail'&&intentURL(intent,demo)
 return href?<Button href={href} data-task-tab="evidence">{children}</Button>:null
}

export function HistoryComparison({item}){
 const {pageData:page,demo}=useDevelopment()
 const [kind,choose]=useState(item?.comparison?.kind||page.comparison?.kind)
 const kinds=[...new Set(page.items.map(e=>e.comparison?.kind).filter(Boolean))]
 const comparison=kinds.includes(kind)?selectChangeHistory(page,{action:'compare',kind}).comparison:page.comparison
 if(!comparison)return <p>No comparable revisions are available for this change.</p>
 const {before,planned,actual,changed,unknown,status}=comparison
 const archive=demo&&page.example&&comparison.example&&comparison.kind==='design'&&designAsset(before?.revision)
 return <>
 {kinds.length>1&&<div className="gw-bar">
 {kinds.map(k=><Button key={k} data-comparison={k} aria-pressed={k===comparison.kind} onClick={()=>choose(k)}>{labels[k]}</Button>)}
 </div>}
 <p data-comparison-kind={comparison.kind}>{join([page.work.id,labels[comparison.kind],status])}</p>
 {[['Before',before],['Planned',planned],['Actual',actual]].map(([label,part])=>
 <div key={label} className="gdh12-card gw-stack" data-side={label.toLowerCase()} data-revision={part?.revision}>
 <h3>{label}</h3>
 {!part?<p>Unavailable</p>:<>
 <strong>{join([...new Set([part.title,part.id,part.revision])])}</strong>
 {label==='Before'&&archive&&<img src={archive} alt="Archived lesson player design A"/>}
 {part.summary&&<p>{part.summary}</p>}
 <div className="gw-bar">{part.taskId&&part.attemptId?
  <LogLink intent={part.destination}>Open {part.taskId} log · {part.attemptId}</LogLink>:
  <Route intent={part.destination}>Open {titles[part.destination?.page]||'source'}</Route>}</div>
 </>}</div>)}
 {changed.length>0&&<p>Changed · {refs(changed)}</p>}
 {unknown.map((issue,i)=><p role="status" key={i}>{issue.reason}</p>)}
 <Route intent={page.actions.validation}>Final validation</Route>
 </>
}

export function NoteHistory({item}){
 const {pageData:page,demo,setChangeHistory}=useDevelopment()
 const pending=page.draft?.id===item.id?page.draft:null
 const [edit,setEdit]=useState(()=>pending?{baseRevision:pending.baseRevision,text:pending.text}:null)
 const [review,setReview]=useState(false)
 const [message,announce]=useState(pending?.reason||'')
 const notes=page.notes.filter(n=>n.id===item.id)
 const current=notes.at(-1)
 const editable=demo&&page.canEdit&&current
 function begin(note){
  announce('')
  setEdit({baseRevision:note.revision,text:note.text})
  setReview(false)
 }
 function change(action){
  const next=selectChangeHistory(page,{action,id:item.id,...edit})
  if(!next.actionReason||next.draft?.conflict)setChangeHistory(next)
  if(next.actionReason){announce(next.actionReason);setReview(false);return}
  setReview(action==='edit')
  if(action==='edit')setEdit({baseRevision:next.draft.baseRevision,text:next.draft.text})
  else setEdit(null)
  announce(action==='cancel'?'Edit discarded.':action==='save'?'Revision saved in this simulation only.':'')
 }
 return <>
 {notes.map((note,i)=><div className="gdh12-card gw-stack" key={i} data-note-revision={note.revision}>
 <strong>{join([note.id,note.revision,note.state,note.prior?.revision&&'After '+note.prior.revision])}</strong>
 <p>{note.text}</p>
 {!edit&&editable&&<Button onClick={()=>begin(note)}>{current===note?'Edit note':'Edit from '+note.revision}</Button>}
 </div>)}
 {!editable?<p>Notes are read only in this view.</p>:edit&&<>
 <p>Simulation only. Do not include private details or links.</p>
 {review?<p data-note-preview>{edit.text}</p>:
 <textarea aria-label="Change note" value={edit.text} maxLength={1000} onChange={e=>setEdit({...edit,text:e.target.value})}/>}
 <div className="gw-bar">
 {page.draft?.conflict&&<Button onClick={()=>{setEdit({...edit,baseRevision:current.revision});announce('Review the note against '+current.revision+'.')}}>
 Use latest revision</Button>}
 <Button kind="primary" disabled={!edit.text.trim()} onClick={()=>change(review?'save':'edit')}>{review?'Simulate save':'Review changes'}</Button>
 <Button onClick={()=>change('cancel')}>Cancel edit</Button>
 </div></>}
 {message&&<p role="status">{message}</p>}
 </>
}
