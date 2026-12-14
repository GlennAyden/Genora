import React,{useState} from 'react'

export function Candidates({model}){
 const rows=model.content.featureCandidates||[]
 const [choices,set]=useState(new Map())
 if(!rows.length)return null
 const choose=(key,value)=>set(previous=>new Map(previous).set(key,value))
 const names=new Map(model.screens.map(s=>[s.id,s.name]))
 const picked=rows.filter(x=>choices.get(x.key)==='keep')
 return <details className="ft-candidates">
  <summary>Suggested mappings · {rows.length}</summary>
  <p>Grouped by route, sign-in or requirement. Review each group before editing Product. Choices last for this view only. Counts change after confirmed IDs are saved in the source.</p>
  {rows.map(({key,screens,requirements,operations})=><details key={key}>
   <summary>{key} · {screens.length} screens{choices.get(key)==='skip'?' · Rejected':choices.get(key)==='keep'?' · Shortlisted':''}</summary>
   <p>{screens.map(id=>names.get(id)+' ('+id+')').join(' · ')}</p>
   {!!requirements.length&&<p>Requirement references · {requirements.join(', ')}</p>}
   {!!operations.length&&<p>Operations · {operations.join(' · ')}</p>}
   <button type="button" aria-pressed={choices.get(key)==='keep'} onClick={()=>choose(key,'keep')}>Shortlist</button>{' '}
   <button type="button" aria-pressed={choices.get(key)==='skip'} onClick={()=>choose(key,choices.get(key)==='skip'?'':'skip')}>{choices.get(key)==='skip'?'Restore':'Reject'}</button>
  </details>)}
  {!!picked.length&&<label>Mapping proposal for review · {picked.length}<textarea readOnly rows={5} value={JSON.stringify(picked,null,2)} onFocus={e=>e.target.select()}/></label>}
 </details>
}
