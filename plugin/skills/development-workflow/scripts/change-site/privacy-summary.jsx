import React from 'react'
import './export-panel.css'
export function PrivacySummary({sharing,area}){
 if(!sharing?.documents)return null
 const docs=sharing.documents
 const blocked=docs.filter(d=>d.issues.some(i=>i.blocking)).length
 const images=new Set(docs.flatMap(d=>d.assets.map(a=>a.id))).size
 const external=docs.filter(d=>d.external).length
 const advisory=sharing.supply?.advisory
 return <details className="ep-panel ep-summary">
  <summary>{area==='assets'?'Image privacy':area==='validation'?'Public export checks':'Security & privacy'} · {area==='assets'?images+' PNGs in documents':blocked+' of '+docs.length+' documents flagged'}</summary>
  {area==='assets'?<p>Images stay out of public plans until reviewed. Approve the exact file or use a masked copy. Review the entire image manually. Other media and remote images are omitted.</p>:<>
   <p>{blocked} documents require changes or exclusion. {external} external sources require separate selection. Automated checks cannot identify all personal information.</p>
   {area==='validation'?<p>Preflight only. The final check runs during a public build. It verifies the approved pages, search index, file list and hashes before releasing the folder. Keep the build receipt for that revision.</p>:
    <p>Studio dependencies · {advisory?.status==='reported'?'Local advisory report attached':'Advisories unverified'} · <a href="?view=Technical&point=36">Inspect inventory</a></p>}
  </>}
  <a href="?view=Documents&sharing=1">Review export plan →</a>
 </details>
}
