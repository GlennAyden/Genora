import {createHash} from 'node:crypto'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')

// One revision per projection. The edge references its location by node ID,
// keeping source paths, confidence and site coordinates in their original rows.
export function flowEvidence(flow,{scan,model}){
 const files=(scan.syntax?.symbols||[]).filter(s=>s.kind==='module').map(s=>[s.path,s.fileHash||s.syntaxHash||s.behaviorHash])
 files.sort(([a],[b])=>a<b?-1:a>b?1:0)
 const scope=scan.products?'repository':scan.syntax?'mapped sources':'documentation'
 const revision=hash([model?.id,scan.syntax?.signature,files,flow.nodes,flow.edges.map(({provenance,...edge})=>edge),scope])
 const byId=new Map(flow.nodes.map(n=>[n.id,n]))
 for(const p of flow.paths||[]){
  const ops=p.nodes.map(id=>byId.get(id)).filter(n=>n?.kind==='api')
  if(ops.length!==1||!ops[0].method)continue
  const [op]=ops
  p.trace={action:hash(['action',p.from]),operation:hash(['operation',op.id]),method:op.method,
   branch:hash(['branch',p.nodes,p.conditions,p.sites])}
 }
 for(const e of flow.edges){
  const origin=e.confidence==='recorded'||e.kind==='documented'?'declared':
   e.confidence==='unmapped'?'unresolved':'static'
  const source=[e.site?.ownerId,e.from,e.to].find(id=>byId.get(id)?.source)
  e.provenance={origin,...source?{source}:{}}
 }
 flow.evidence={revision,scope,
  basis:'Selected source and flow digest. A static link or recorded decision cannot establish runtime behavior.'}
}
