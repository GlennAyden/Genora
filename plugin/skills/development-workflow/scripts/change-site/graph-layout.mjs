import * as dagre from '@dagrejs/dagre'

// Only imported inside graph chunks. Edge policy, filtering and saved positions stay with the caller.
export function graphLayout(ids,edges,{width,height,ranksep=90,nodesep}){
 const graph=new dagre.graphlib.Graph().setGraph({rankdir:'LR',ranksep,nodesep}).setDefaultEdgeLabel(()=>({}))
 const positions=new Map()
 for(const id of ids){
  graph.setNode(id,{width,height})
  positions.set(id,null)
 }
 for(const edge of edges)graph.setEdge(edge.source??edge.from,edge.target??edge.to)
 dagre.layout(graph)
 for(const id of positions.keys()){
  const {x,y}=graph.node(id)
  positions.set(id,{x:x-width/2,y:y-height/2})
 }
 return positions
}
