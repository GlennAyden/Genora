import React from 'react'
import {registryTab} from './registry-tools.mjs'
import {paths} from './registry-model.mjs'
import {diagnostic} from './ui-labels.mjs'

function Integrity({model,link}){
 const {issues,index,available}=model
 if(!available&&!issues.length)return <p role="status">No index available. Integrity cannot be determined.</p>
 if(!issues.length)return <div className="rg-ok" role="status">No index issues recorded.<p>Only indexed IDs, references and available project checks are covered.</p></div>
 return <>
  <p>{issues.length} to review · Includes the integrity checks shown in <a href="?view=Health">Project health</a>.</p>
  {issues.map((item,i)=>{
   const text=diagnostic(item.message)
   const id=item.id||text.split(' · ')[0]
   const row=index.get(id)
   const category=/index|revision|baseline/i.test(text)?'Index':/legacy|schema/i.test(text)?'Compatibility':/evidence|test/i.test(text)?'Evidence':/asset/i.test(text)?'Assets':'Reference'
   const advice={Index:'Check the saved index and its project ID before updating.',Compatibility:'Review the mapping limits in Compatibility.',Evidence:'Compare the linked result with the current revision.',Assets:'Verify the file and its owner before changing references.',Reference:'Check the owner and the referenced ID.'}
   return <div className="rg-issue" key={i}>
    <small>{item.level==='issue'?'Issue':item.level==='unknown'?'Unknown':'Review'} · {category}</small>
    <h3>{text}</h3>
    {row?<div>{link(row)} · {row.source||'Source unavailable'}</div>:<small>Project scope · No indexed owner identified</small>}
    <p>{advice[category]}</p>
   </div>
  })}
 </>
}
function Revisions({model,link}){
 const {previous,revision,baseline,changes,index,delta}=model
 if(!baseline)return <p role="status">No previous index to compare. Changes are unknown until a matching baseline is available.</p>
 const labels=delta.added?['Added','Modified']:['New or changed']
 const groups=[...labels,'Removed','Affected'].map(k=>[k,[...changes].filter(([,v])=>v===k).map(([id])=>id)])
 return <>
  <ol className="rg-history"><li>Previous index <code>{previous}</code></li><li>Current index <code>{revision||'Unavailable'}</code></li></ol>
  <p>Changes since the last index · Each ID appears once. Affected records have a changed relationship fingerprint only.</p>
  {!changes.size&&<p className="rg-ok">No entity changes recorded.</p>}
  {groups.map(([name,ids])=><details key={name} className="rg-file" open={ids.length>0}>
   <summary>{name} · {ids.length}</summary>
   {ids.length?ids.map(id=><div key={id} className="rg-line">{index.has(id)?link(index.get(id)):<code>{id}</code>}
    {index.get(id)?.source&&<small>{index.get(id).source}</small>}</div>):<p>No records in this group.</p>}
  </details>)}
  {!!delta.semantic?.length&&<details className="rg-file"><summary>Contract differences · {delta.semantic.length}</summary>
   {delta.semantic.map(({id,field,before,after},i)=><div className="rg-line" key={i}><b>{id} · {field}</b><code>{before} → {after}</code></div>)}
  </details>}
 </>
}
function Compatibility({model}){
 const {m,rows,links,available,baseline}=model
 const unmapped=rows.filter(x=>!paths(x).length).length
 const incomplete=links.filter(l=>!model.index.has(l.from)||!model.index.has(l.to)).length
 const report=[
  ['Source format',m.schemaVersion?'Schema '+m.schemaVersion:'Legacy project',m.schemaVersion?'Declared schema. Existing files are read without migration.':'Only recognized IDs and relationships are available. No migration is performed.'],
  ['Index',available?rows.length+' indexed entities':'Unavailable',available?model.types.length+' recognized entity types.':'Record coverage cannot be determined.'],
  ['Relationships',available?links.length+' references':'Unknown',available?incomplete+' unresolved in the loaded index. Unrecorded links cannot be checked.':'No relationship mapping to inspect.'],
  ['Sources',available?rows.length-unmapped+' mapped':'Unknown',available?unmapped+' without a source path. A mapped path does not verify file contents.':'Source mapping unavailable.'],
  ['Revision comparison',baseline?'Available':'Unknown',baseline?'Compared with the last saved project index.':'No comparable baseline.'],
  ['Documentation',(m.docs||[]).length+' reader pages','Only documents present in this build can be opened.']
 ]
 return <>
  {report.map(([name,value,hint])=><div className="rg-report" key={name}><b>{name}</b><strong>{value}</strong><span>{hint}</span></div>)}
  <p>Based on records Studio could read. Unsupported content outside the index is unknown.
   {' '}<a href={registryTab(new URLSearchParams(location.search),'04')}>Review integrity</a></p>
 </>
}
export function Reports(props){
 return <div className="rg-box">{props.point==='04'?<Integrity {...props}/>:props.point==='05'?<Revisions {...props}/>:<Compatibility {...props}/>}</div>
}
