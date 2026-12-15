// Work only with the role/flow-scoped nodes and routes already drawn by Graph.
export function neighbourhood(edges,active,hierarchy=false){
 const near=new Set([active]),connections=[]
 for(const edge of edges){
  const incoming=edge.target===active,outgoing=edge.source===active
  if(!incoming&&!outgoing)continue
  const peer=outgoing?edge.target:edge.source
  near.add(peer)
  const direction=incoming&&outgoing?'Loop':hierarchy&&edge.data?.hierarchy!==false?(incoming?'Parent':'Child'):(incoming?'Incoming':'Outgoing')
  const actions=edge.data?.actions||[]
  if(!actions.length)connections.push({id:edge.id,peer,direction,label:edge.label})
  else actions.forEach((action,i)=>connections.push({id:edge.id+'-'+i,peer,direction,label:action.label,action:outgoing?action:undefined}))
 }
 return {near,connections}
}

// Only recorded parent IDs establish hierarchy. Legacy action-only maps
// can still show navigation, with no implied parent/child relationships.
export function sitemapMode(screens,ids){
 return screens.some(a=>a.parent&&a.parent!==a.id&&ids.has(a.parent))?'hierarchy':'navigation'
}

// Compact Dagre ranks into platform lanes without introducing group nodes.
export function sitemapLayout(screens,layout,rowHeight){
 const lanes=new Map()
 for(const {id,platformId} of screens){
  const target=platformId||''
  if(!lanes.has(target))lanes.set(target,new Map())
  const lane=lanes.get(target),pos=layout.get(id)
  if(!lane.has(pos.x))lane.set(pos.x,[])
  lane.get(pos.x).push({id,y:pos.y})
 }
 if(lanes.size<2)return layout
 const grouped=new Map()
 let top=0
 for(const lane of lanes.values()){
  let rows=0
  for(const [x,column] of lane){
   column.sort((a,b)=>a.y-b.y).forEach(({id},index)=>grouped.set(id,{x,y:top+index*rowHeight}))
   rows=Math.max(rows,column.length)
  }
  top+=rows*rowHeight+32
 }
 return grouped
}

export function canvasMatches(list,{query='',feature='',platform=''}={}){
 const needle=query.trim().toLowerCase()
 return list.filter(a=>(!feature||a.featureIds?.includes(feature))&&
  (!platform||platform===a.platformId)&&
  (!needle||[a.name,a.id,a.route,a.goal,...(a.roles||[]),...(a.featureIds||[])].join(' ').toLowerCase().includes(needle)))
}

// Never apply a stale camera to a deep link for a different screen or diagram.
export function readCamera(raw,active){
 try{
  const {id,x,y,zoom}=JSON.parse(raw)
  if(id===active&&[x,y,zoom].every(Number.isFinite)&&zoom>=0.07&&zoom<=3)return {x,y,zoom}
 }catch{}
}

// A restored transform is in pixels relative to the old graph, not the window.
export function cameraContains(node,viewport,width,height){
 if(!node||!viewport||!width||!height)return false
 const {x,y,zoom}=viewport
 const left=node.position.x*zoom+x,top=node.position.y*zoom+y
 const w=node.measured?.width*zoom,h=node.measured?.height*zoom
 const visible=(start,size,limit)=>size>0&&Math.min(limit,start+size)-Math.max(start,0)>=Math.min(size,limit)*.75
 return visible(left,w,width)&&visible(top,h,height)
}
