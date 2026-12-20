// The flow already carries screen, action and data cards. Only persist the extra
// symbol and ownership projection in this same lazy Studio payload.
const key=e=>JSON.stringify([e.from,e.to,e.kind])
export function attachCode(flow,index){
 const ui=new Map(flow.nodes.map(n=>[n.id,n]))
 const rows=index.nodes.map(n=>{
  const source=ui.get(n.id)
  if(!source)return n
  const extra={id:n.id}
  for(const [k,v] of Object.entries(n))if(v!==source[k])extra[k]=v
  return extra
 })
 const links=index.edges.filter(e=>e.origin!=='flow')
 const code={revision:index.revision,limits:index.limits,unresolved:index.unresolved,rows,links,total:index.edges.length}
 return {...flow,code}
}
export function readCode(flow){
 const {revision,limits,rows,links}=flow.code
 const ui=new Map(flow.nodes.map(n=>[n.id,n]))
 const nodes=rows.map(n=>({...ui.get(n.id),...n}))
 const ids=new Set(nodes.map(n=>n.id))
 const both=new Set(links.filter(e=>e.flow).map(key))
 const edges=[...links,...flow.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)&&(!both.has(key(e))||e.label))
  .map(e=>({...e,directed:true,origin:'flow'}))]
 return {revision,nodes,edges,limits,unresolved:flow.code.unresolved||[],...flow.analysis&&{analysis:flow.analysis}}
}
