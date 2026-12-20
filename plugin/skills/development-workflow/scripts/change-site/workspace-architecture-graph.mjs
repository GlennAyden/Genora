import {label,labels,media} from './workspace-route.mjs'

export const architectureTabs=['Project map','Full-stack','Backend','Database','Inventory','Impact']
const rank=['requirement','screen','service','api','table','entity','test','case']
const kindNames={requirements:'requirement',screens:'screen',features:'feature',services:'service',endpoints:'api',entities:'table',cases:'test',tasks:'task'}
export function graphIndex(data){
 const a=data.architecture
 const byId=rows=>new Map(rows.map(r=>[r.id,r]))
 const screens=byId(data.design.screens)
 const features=byId(data.features.items)
 const detail=byId([...a.services,...a.endpoints,...a.implementations,...a.entities,...a.bindings,...data.product.requirements])
 const byKind=new Map()
 const nodes=new Map(a.nodes.map(node=>{
  const {id}=node
  const kind=(Object.hasOwn(kindNames,node.kind)?kindNames[node.kind]:node.kind||node.type||'object').toLowerCase()
  const record=features.get(id)||screens.get(id)||detail.get(id)
  const screen=screens.get(id)||features.get(id)?.screenIds?.map(x=>screens.get(x)).find(s=>media(s))
  const image=media(screen)
  const title=label(node.label)||label(record)||id
  const caption=labels(node.detail)||labels([node.method,node.path])||labels([record?.method,record?.path])||
   (record?.columns&&labels([record.columns.length+' fields',record.primaryKey?.length&&record.primaryKey.length+' keys']))||
   label(record?.goal)||label(record?.outcome)||label(record?.text)||label(node.source)||id
  byKind.set(kind,(byKind.get(kind)||0)+1)
  return [id,{...node,kind,title,caption,record,screen,image}]
 }))
 const incoming=new Map(),outgoing=new Map()
 for(const edge of a.edges){
  if(!nodes.has(edge.from)||!nodes.has(edge.to))continue
  if(!incoming.has(edge.to))incoming.set(edge.to,[])
  if(!outgoing.has(edge.from))outgoing.set(edge.from,[])
  incoming.get(edge.to).push(edge)
  outgoing.get(edge.from).push(edge)
 }
 return {nodes,incoming,outgoing,byKind,edges:a.edges}
}
export function neighbors(index,id){
 const ins=index.incoming.get(id)||[],outs=index.outgoing.get(id)||[]
 return [...ins,...outs.filter(edge=>edge.to!==id)]
}
export const presets={
 'Services only':['service','api','handler','endpoint'],
 'UI + services':['screen','action','api','service','handler','endpoint'],
 'Services + data':['service','api','table','entity','column','test','endpoint'],
 'Product + UI':['requirement','feature','screen','action','criterion']
}
export const inLayer=(node,layer)=>!layer||(Object.hasOwn(presets,layer)?presets[layer].includes(node?.kind):node?.kind===layer)
export function centerNode(index,tab,selected,kind){
 const selectedNode=index.nodes.get(selected)
 if(selectedNode&&inLayer(selectedNode,kind))return selectedNode
 const priority=tab==='Database'?['table','entity','column']:tab==='Backend'?['api','service','handler','endpoint']:
  tab==='Full-stack'?['api','endpoint','screen','action','service','query','table']:['feature','screen','service','module','api','requirement']
 let best=null,score=-1
 for(const node of index.nodes.values()){
  if(!inLayer(node,kind))continue
  const degree=(index.incoming.get(node.id)?.length||0)+(index.outgoing.get(node.id)?.length||0)
  const weight=priority.includes(node.kind)?priority.length-priority.indexOf(node.kind):0
  if(['Backend','Database','Full-stack'].includes(tab)&&!weight&&!kind&&!(tab==='Full-stack'&&node.origin==='flow'))continue
  const value=weight*10+Math.min(degree,9)+(['Full-stack','Backend'].includes(tab)&&node.record?.executionPath?.length?100:0)
  if(value>score){score=value;best=node}
 }
 return best
}
// The canvas is a bounded view of actual links. Keep disconnected objects in the
// inventory; never fabricate edges to fill empty slots in a project.
export function neighborhood(index,node,kind=''){
 if(!node)return {objects:[],links:[]}
 const nodes=[node],selected=new Set([node.id])
 for(let i=0;i<nodes.length&&nodes.length<6;i++){
  const linked=[]
  for(const e of neighbors(index,nodes[i].id)){
   const id=e.to===nodes[i].id?e.from:e.to
   const next=index.nodes.get(id)
   if(!next||selected.has(id)||!inLayer(next,kind))continue
   selected.add(id)
   linked.push(next)
  }
  const order=n=>rank.includes(n.kind)?rank.indexOf(n.kind):rank.length
  linked.sort((a,b)=>order(a)-order(b))
  const used=new Set(nodes.map(n=>n.kind))
  const reserve=[]
  for(const next of linked){
   if(nodes.length===6)break
   if(used.has(next.kind)||!rank.includes(next.kind))reserve.push(next)
   else{nodes.push(next);used.add(next.kind)}
  }
  // Prefer a recorded service-to-table edge over a second endpoint or task.
  if(i===0&&nodes.length<6&&!used.has('table')&&!used.has('entity')){
   for(const service of nodes.filter(n=>['api','service'].includes(n.kind))){
    const table=(index.outgoing.get(service.id)||[]).map(e=>index.nodes.get(e.to))
     .find(n=>n&&['table','entity'].includes(n.kind)&&inLayer(n,kind)&&!selected.has(n.id))
    if(table){nodes.push(table);selected.add(table.id);break}
   }
  }
  nodes.push(...reserve.slice(0,6-nodes.length))
 }
 // Each kind has a preferred slot. Resolve conflicts only after placing the preferred kinds.
 const slots=new Map([[0,node]]),rest=[]
 const preferred={requirement:1,screen:2,service:3,api:3,table:4,entity:4,test:5,case:5}
 for(const n of nodes.slice(1)){
  const position=Object.hasOwn(preferred,n.kind)&&preferred[n.kind]
  if(position&&!slots.has(position))slots.set(position,n)
  else rest.push(n)
 }
 for(const n of rest)slots.set([1,3,2,4,5].find(i=>!slots.has(i)),n)
 const coordinates=[[405,338],[129,178],[129,456],[681,187],[681,456],[405,591]]
 const objects=[...slots.entries()].map(([slot,n])=>{
  const [cx,cy]=coordinates[slot]
  const height=n.image&&slot!==5?(slot===0?212:178):118
  return {...n,slot,x:cx-112,y:cy-height/2,cx,cy,height}
 })
 const layout=new Map(objects.map(o=>[o.id,o]))
 const links=objects.flatMap(n=>(index.outgoing.get(n.id)||[]).filter(e=>layout.has(e.to)))
 return {objects,links,layout}
}
export function connector(a,b){
 if(a.id===b.id)return 'M'+(a.cx-18)+' '+a.y+'v-22h36v22'
 if(a.cx===b.cx){
  const dir=Math.sign(b.cy-a.cy)
  return 'M'+a.cx+' '+(a.cy+dir*a.height/2)+'V'+(b.cy-dir*b.height/2)
 }
 const dir=Math.sign(b.cx-a.cx),x=a.cx+dir*112,x2=b.cx-dir*112
 if(Math.abs(a.cx-b.cx)>280){
  const top=Math.min(a.cy,b.cy)<300,pathY=top?61:673
  return 'M'+x+' '+a.cy+'h'+dir*26+'V'+pathY+'H'+(x2-dir*26)+'V'+b.cy+'H'+x2
 }
 const port=(n,other)=>n.slot===0?(other.cy<n.cy?-1:1)*Math.min(42,n.height/3):0
 return 'M'+x+' '+(a.cy+port(a,b))+'H'+((x+x2)/2)+'V'+(b.cy+port(b,a))+'H'+x2
}
export const colorFor=kind=>['service','api','table','column','entity'].includes(kind)?'blue':
 ['screen','test','case','action'].includes(kind)?'teal':kind==='requirement'?'gold':'accent'

export function adjacent(index,id){
 const ids=new Set(neighbors(index,id).map(e=>e.from===id?e.to:e.from))
 ids.delete(id)
 return [...ids].map(key=>index.nodes.get(key)).filter(Boolean)
}
export function relationLabel(edge){
 const fields={featureId:'specifies',featureIds:'feature',entityIds:'data',serviceId:'service',targetId:'target',foreignKey:'references'}
 return label(edge.label)||(Object.hasOwn(fields,edge.kind)?fields[edge.kind]:edge.kind)
}
