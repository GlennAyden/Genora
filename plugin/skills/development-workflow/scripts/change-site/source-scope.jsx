import React from 'react'
import {diagnostic} from './ui-diagnostics.mjs'

export function SourceScope({m}){
 const scope=m.content.sourceScope
 if(!scope)return null
 const {git,external:e}=scope
 return <details className="hc-scope source-scope" id="source-scope" open={location.hash==='#source-scope'}>
  <summary>Source scope · {m.docs.length} selected{git?.untracked||git?.deleted?' · Check Git':''}</summary>
  <p>{scope.active} base documents · {scope.schema?'Schema '+scope.schema:'Legacy profile'}. Several checks can refer to one finding. Verified requires a recorded positive result.</p>
  <p>Generator {scope.generator} · Content <code>{scope.revision}</code></p>
  <p>{git?.state==='available'?<>Git <code>{git.head||'No commit'}</code> · {git.untracked} untracked in .room · {git.deleted} deleted Markdown files · {git.modified} other tracked changes in .room or docs</>:git?'Git status '+git.state:'Local discovery details excluded from export'}</p>
  <p>Document review available · Architecture {scope.architecture||'not declared'} · Standards {scope.standards||'not declared'} · {scope.baseline?'Comparison index available':'No usable comparison index'}. Missing declarations do not establish compliance. {m.content.testing?.discovery?.state==='unavailable'?'Test discovery skipped. ':''}{!scope.baseline&&'Confirm before creating a first index.'}</p>
  {!!m.content.referenceWarnings?.length&&<details><summary>Reference warnings · {m.content.referenceWarnings.length}</summary><ul>{m.content.referenceWarnings.map(w=><li key={w}>{w.replace(/\(([^()]+)\)$/,(_,reason)=>'('+diagnostic(reason)+')')}</li>)}</ul></details>}
  <details><summary>Base documents ({scope.active})</summary><ul>{scope.documents.map(x=><li key={x}>{x}</li>)}</ul></details>
  {e&&<details><summary>Optional sources · {e.packages.length} packages · {e.notes.length} loose notes · {e.references.length} references</summary>
   <p>Preview of immediate Markdown files in docs and its change folders. Select packages with --change and individual files with --reference. Confirm scope before including files.{e.partial?' Preview incomplete.':''}</p>
   {e.packages.map(p=><details key={p.path}><summary>{p.path} ({p.files.length})</summary><ul>{p.files.map(x=><li key={x}>{x}</li>)}</ul></details>)}
   <ul>{[...e.notes,...e.references].map(x=><li key={x}>{x}</li>)}</ul>
  </details>}
 </details>
}
