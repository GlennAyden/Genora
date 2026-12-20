import React from 'react'
import {Button,Row,useWorkspace} from './workspace-ui.jsx'
import {link} from './workspace-route.mjs'

// Scenarios stay entirely inside Settings. They cannot mark a host check as successful.
export const descriptions={
 'Local preview':'The browser can inspect only the preview it loaded. Installation details require a Studio report.',
 'Sample report':'Example only　/　Offline report after a missing local resource. No machine was scanned.',
 Recheck:'Simulation　/　After restoring the bundle, the example offline check passes.',
 'Browser permissions':'Browser access and local installation permissions have separate scopes.',
 'Storage full':'Example　/　No capacity remains. Save a separate draft before trying again.',
 'Storage diagnostics':'Example　/　The browser denied writes. The previous preference remains active.',
 'Studio log':'Illustrative events　/　Source validation failed before the next preview was built.',
 'Handoff context':'Check which records are included before preparing a handoff.',
 'Imported usage example':'Design example only　/　Fictional values, excluded from all recorded estimates.'
}
export function Example({section,pick}){
 const {close}=useWorkspace()
 const jump=(name,to=name)=><Button onClick={()=>pick(to)}>{name}</Button>
 switch(section){
 case 'Sample report':return <>
 {['Platform','Node.js','Package manager','Permissions','Offline resources'].map((k,i)=><Row key={k} title={k} note={['Passed','Passed','Warning','Unchecked','Failed'][i]} detail={['Accessible project path','Compatible runtime','Review version compatibility','No current result','Image bundle missing. Restore it and check again.'][i]}/>)}
 <div className="gw-bar">{jump('Recheck example','Recheck')}{jump('Recorded status','Diagnostics')}</div></>
 case 'Recheck':return <>
 <Row title="Before　/　Example 10:10" detail="One required offline bundle was missing." note="Failed"/>
 <Row title="After　/　Example 10:15" detail="Required files were restored in this scenario." note="Passed"/>
 <Row title="Current installation" detail="No fresh report was received from Studio." note="Unchecked"/>
 <div className="gw-bar">{jump('Recorded status','Diagnostics')}{jump('Doctor','Genora Doctor')}</div></>
 case 'Studio log':return <>
 <Row title="10:30:00　Preview loaded" detail="Revision A　·　Last valid content retained" note="Ready"/>
 <Row title="10:32:14　Validation failed" detail="Revision B　·　Missing document ID" note="Error"/>
 <Row title="10:32:15　Update stopped" detail="Build skipped. Correct the reference and retry." onClick={()=>pick('Refreshing preview')}/>
 <Row title="Affected source" detail="Registry　/　Document relationships" href={link('Knowledge','Registry')}/>
 <Row title="Health checks" detail="Review content quality." href={link('Quality','Health')}/></>
 case 'Storage full':case 'Storage diagnostics':return <>
 <h3>No changes saved</h3><p>{descriptions[section]}</p>
 {section==='Storage full'?<Row title="Review cache before clearing" onClick={()=>pick('Task cache')}/>:<Row title="Review browser permissions" onClick={()=>pick('Browser permissions')}/>}
 <Row title="Return to storage" detail="Inspect browser storage separately from the source project." onClick={()=>pick('Storage & recovery')}/></>
 case 'Imported usage example':return <>
 <Row title="Model and run" detail="Sample model / Demo task / Example 09:00 UTC" note="Example"/>
 <Row title="Input" detail="Prompt and selected source text" note="120 tokens"/>
 <Row title="Output" detail="Generated text" note="42 tokens"/>
 <Row title="Total" detail="Example input plus output" note="162 tokens"/>
 <div className="gw-bar">{jump('Actual usage')}{jump('Method','Estimation method')}</div></>
 case 'Handoff context':return <>
 <Row title="Selection" detail="Review included documents." href={link('Knowledge')}/>
 <Row title="Source context" detail="Compare archive sizes with the selected scope." onClick={()=>pick('Sources')}/>
 <Row title="Task scope" detail="Inspect task descriptions." onClick={()=>pick('Tasks')}/>
 <Row title="Open Context Builder" detail="Continue in Knowledge." href={link('Knowledge','Handoff')}/></>
 default:return <Button onClick={close}>Close</Button>
 }
}
