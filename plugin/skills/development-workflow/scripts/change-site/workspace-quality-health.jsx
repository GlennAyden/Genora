import React,{useState} from 'react'
import {Panel,Button,Row,Details,Select} from './workspace-ui.jsx'
import {levels} from './health-model.mjs'
import {link,label,labels,matches,unique} from './workspace-route.mjs'
import {useQuality,qlink,Search,Paged,Lines,plural,value} from './workspace-quality-common.jsx'

function Integrity(){
 const {q,open}=useQuality()
 const source=q.integrity,report=source.importChecks
 const candidates=report?.review||[]
 const rows=Array.isArray(candidates)?candidates:[]
 const [query,set]=useState('')
 const links=[
  ['Archive',plural(source.links,'link'),'Recorded relationships',()=>open('Archive & source details',<Details record={q.scope.sourceScope}/>)],
  ['Index integrity',source.state||'—',source.revision||'No comparison',()=>open('Index integrity',<Lines rows={source.issues}/>)],
  ['Import report',report?plural(rows.length,'candidate'):'—','Relationship review',()=>open('Import report',<Details record={report}/>)],
  ['Source metadata',report?plural(report.gaps?.length,'gap'):'—','References',()=>open('Source metadata',<><Lines rows={report?.gaps}/><Lines rows={source.warnings}/></>)]
 ]
 return <div className="gq-validation">
 <div className="gq-metrics">{links.map(([name,amount,note,action])=><button key={name} className="gq-metric" onClick={action}>{name}<strong>{amount}</strong><small>{note}</small></button>)}</div>
 <div className="gq-grid"><div className="gw-stack">
 <Panel title="Relationship review"><Search label="Filter candidates" value={query} set={set}/>
 <Lines rows={rows.filter(r=>matches(query,r,...(r.ids||[])))} select={r=>open('Relationship review',<Details record={r}/>)}/>
 <div className="gw-bar"><Button kind="selected" href="?view=Health#import-checks">Import report</Button><Button href={qlink('Health')}>Close report</Button></div></Panel>
 <Panel title="Data integrity"><h3>Read-only archive</h3><p>Preview the recorded checks without modifying the archive.</p>
 <div className="gw-bar"><Button onClick={()=>open('Preview repair',<><p>Read-only preview. No changes will be applied.</p><Lines rows={source.issues}/></>)}>Preview repair</Button>
 <Button onClick={()=>open('Check permissions',<p>Repair and migration are unavailable in this read-only workspace.</p>)}>Check permissions</Button></div></Panel></div>
 <Panel title="Source checks">
 <Row title="Migration & metadata" detail="Review conflicts before import" onClick={()=>open('Migration & metadata',<Details record={report}/>)}/>
 <Row title="Source inventory" detail="Components, data and operations" href={link('Architecture','Inventory')}/>
 <Row title="Registry" detail="Inspect identifiers and references" href={link('Knowledge','Registry')}/>
 <Row title="Check scope" detail="Source, Git and optional inputs" onClick={links[0][3]}/>
 <Row title="Documentation" detail="Inspect missing descriptions" href={link('Knowledge')}/>
 <Row title="Decisions export" detail="Preview the JSON format" onClick={()=>open('Decisions export',<pre>{JSON.stringify(report?.decisions||[],null,2)}</pre>)}/>
 </Panel></div></div>
}
export function Health(){
 const {q,tab,open,p}=useQuality()
 const [query,set]=useState(''),[filter,choose]=useState(p.get('filter')||''),[group,select]=useState('')
 if(tab==='Import & integrity')return <Integrity/>
 const groups=q.health.groups
 const all=groups.flatMap(g=>g.items.map(item=>({...item,group:g.name})))
 const rows=all.filter(r=>(!filter||r.level===filter)&&(!group||r.group===group)&&matches(query,r.id,r.title,r.message,r.group,r.code))
 function reset(){set('');choose('');select('')}
 return <div className="gq-stack">
 <div className="gq-controls"><Search label="Search checks or IDs…" value={query} set={set}/>
 {['','review','unknown'].map(k=><Button key={k} aria-pressed={filter===k} onClick={()=>choose(k)}>{levels[k]||'All'}　·　{!k?all.length:all.filter(r=>r.level===k).length}</Button>)}
 <Select label="More filters" options={[['','More filters'],...unique(groups.map(g=>g.name))]} value={group} onChange={select}/><Button onClick={reset}>Reset</Button></div>
 <div className="gq-grid gq-tall">
 <Panel title="Project health">
 <Paged rows={rows} state={q.availability.health} size={6} pageKey={JSON.stringify([query,group,filter])}>{(r,i)=><Row key={i} title={r.title||r.name||r.code||r.message||r.id}
  detail={labels([r.group,r.title||r.name||r.code?r.message:r.reason])} note={levels[r.level]||r.level} onClick={()=>open('Project health',<Details record={r}/>)}/>}</Paged>
 </Panel>
 <Panel title="Source scope">
 <Row title="Archive & source details" detail={q.integrity.revision} onClick={()=>open('Source scope',<Details record={q.scope.sourceScope}/>)}/>
 <Row title="Index integrity" detail={plural(q.integrity.issues.length,'issue')} href={qlink('Import & integrity')}/>
 <Row title="Workflow evidence" detail="Changes, tasks and regressions" href={qlink('Retest')}/>
 <Row title="Documentation" detail="Source documents" href={link('Knowledge')}/>
 <Row title="Architecture & contracts" detail="Inspection profile and baseline" href={link('Architecture')}/>
 <Row title="Import checks" detail="Review suggested relationships" href={qlink('Import & integrity')}/>
 <Row title="Runtime & privacy" detail="Local diagnostics and export scope" onClick={()=>open('Runtime & privacy',<><Details record={q.scope.sharing}/><Row title="Diagnostics" href={link('Settings','Diagnostics')}/><Row title="Runtimes" href={qlink('Runtimes')}/></>)}/>
 <Button kind="selected" href={qlink('Validation')}>View validation</Button>
 </Panel></div></div>
}
