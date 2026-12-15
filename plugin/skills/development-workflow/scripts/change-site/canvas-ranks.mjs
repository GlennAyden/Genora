const byId=new Intl.Collator('en',{numeric:true}).compare
const columns=n=>n<=5?1:Math.ceil(n/Math.ceil(Math.sqrt(n)))

// Wrap crowded ranks only. A continuation through a busy rank keeps its own
// row. Other siblings retain Dagre's ordering, or ID order for one parent.
export function balanceRanks(screens,positions,{width,height,gap,platform,parents,spine}){
 const levels=new Map(),lanes=new Map()
 for(const s of screens){
  const p=positions.get(s.id)
  const lane=platform?s.platformId||'':''
  if(!lanes.has(lane))lanes.set(lane,new Map())
  const ranks=lanes.get(lane)
  if(!ranks.has(p.x))ranks.set(p.x,[])
  ranks.get(p.x).push({id:s.id,y:p.y})
  levels.set(p.x,1)
 }
 for(const ranks of lanes.values())for(const [x,items] of ranks)
  levels.set(x,Math.max(levels.get(x),columns(items.length)))
 if(![...levels.values()].some(n=>n>1))return {layout:positions,groups:[]}
 const stride=width+114,step=height+gap,left=new Map(),layout=new Map(),groups=[]
 let shift=0,top=0
 for(const x of [...levels.keys()].sort((a,b)=>a-b)){
  left.set(x,x+shift)
  shift+=(levels.get(x)-1)*stride
 }
 for(const ranks of lanes.values()){
  const tallest=Math.max(...Array.from(ranks.values(),items=>Math.ceil(items.length/columns(items.length))))
  let bottom=top
  for(const [rank,items] of ranks){
   const x=left.get(rank),cols=columns(items.length)
   const first=items.findIndex(item=>spine?.has(item.id))
   if(first>=0){
    layout.set(items.splice(first,1)[0].id,{x,y:top})
    if(!items.length)continue
   }
   const rows=Math.ceil(items.length/cols)
   const parent=parents?.get(items[0].id)
   const siblings=parent!=null&&items.every(item=>parents.get(item.id)===parent)
   items.sort((a,b)=>(siblings?0:a.y-b.y)||byId(a.id,b.id))
   const y=top+(first>=0?1:(tallest-rows)/2)*step
   items.forEach(({id},i)=>layout.set(id,{x:x+i%cols*stride,y:y+Math.floor(i/cols)*step}))
   bottom=Math.max(bottom,y+(rows-1)*step)
   if(cols>1)groups.push({ids:items.map(v=>v.id),x,y,width:(cols-1)*stride+width,height:(rows-1)*step+height})
  }
  top=bottom+step+60
 }
 return {layout,groups}
}

// Compute order from transitions before placing cards. A selected route can
// span multiple platforms, and its first action can be bundled with others.
export function canvasPlan(screens,positions,edges,settings){
 const {width,height,gap,flow,hierarchy,names}=settings
 const layout=new Map(),groups=[],chosen=new Map(),main=new Set()
 const out=new Map(),incoming=new Map(),lanes=new Map(),platform=new Map()
 const preferred=new Map(),priorities=new Map(),parents=new Map()
 for(const [i,id] of (flow?.actionIds||[]).entries())if(!preferred.has(id))preferred.set(id,i)
 for(const s of screens){
  const lane=s.platformId||''
  if(!lanes.has(lane))lanes.set(lane,[])
  lanes.get(lane).push(s)
  platform.set(s.id,lane)
  out.set(s.id,[]);incoming.set(s.id,[])
 }
 const links=edges.filter(e=>e.source!==e.target&&out.has(e.source)&&out.has(e.target))
 const cross=e=>platform.get(e.source)!==platform.get(e.target)
 const priority=e=>priorities.get(e)
 const rank=id=>positions.get(id).x
 for(const edge of links){
  let best=Infinity
  for(const action of edge.data?.actions||[])best=Math.min(best,preferred.get(action?.id)??Infinity)
  priorities.set(edge,best)
  out.get(edge.source).push(edge);incoming.get(edge.target).push(edge)
 }
 for(const [id,entries] of incoming)if(entries.length===1)parents.set(id,entries[0].source)
 const lengths=new Map()
 for(const id of [...out.keys()].sort((a,b)=>rank(b)-rank(a))){
  let length=0
  for(const e of out.get(id))if(rank(e.target)>rank(id))length=Math.max(length,1+lengths.get(e.target))
  lengths.set(id,length)
 }
 const forward=e=>Number(rank(e.target)>rank(e.source))
 for(const steps of out.values())steps.sort((a,b)=>priority(a)-priority(b)||
  forward(b)-forward(a)||byId(a.target,b.target))
 const selected=new Map()
 if(out.has(flow?.startId)){
  let id=flow.startId
  selected.set(id,0)
  while(true){
   const edge=out.get(id).find(e=>priority(e)<Infinity&&!selected.has(e.target))
   if(!edge)break
   chosen.set(edge.id,'main')
   id=edge.target
   selected.set(id,selected.size)
  }
 }
 const order=id=>selected.get(id)??Infinity
 const hasExit=id=>Number(out.get(id).length>0)
 const isRoot=id=>Number(incoming.get(id).every(cross))
 const compareRoots=(a,b)=>order(a)-order(b)||hasExit(b)-hasExit(a)||isRoot(b)-isRoot(a)||
  lengths.get(b)-lengths.get(a)||rank(a)-rank(b)||byId(a,b)
 const cols=7,step=width+114,row=height+gap
 let top=0
 const laneOrder=[...lanes.keys()]
 if(selected.size){
  const start=platform.get(flow.startId)
  laneOrder.splice(laneOrder.indexOf(start),1)
  laneOrder.unshift(start)
 }
 for(const lane of laneOrder){
  const members=lanes.get(lane),ids=members.map(s=>s.id).sort(compareRoots)
  const unseen=new Set(ids),queue=[],occupied=new Set(),spine=new Set()
  let rows=0,cursor=0,head=0
  const spot=(x,y)=>y*cols+x
  const available=(x,y)=>x<cols&&!occupied.has(spot(x,y))
  const remaining=e=>unseen.has(e.target)&&(!selected.has(e.target)||chosen.has(e.id))
  while(unseen.size){
   while(cursor<ids.length&&!unseen.has(ids[cursor]))cursor++
   let branch
   if(!selected.has(ids[cursor]))while(head<queue.length&&!branch){
    const e=queue[head++]
    if(remaining(e))branch=e
   }
   let id=branch?.target??ids[cursor]
   const primary=selected.has(id)||(!branch&&!spine.size)
   const parent=branch&&layout.get(branch.source)
   let col=parent?Math.round(parent.x/step):0
   let depth=parent?Math.round((parent.y-top)/row)+1:rows
   if(col===cols-1&&out.get(id).some(remaining))col=0
   while(!available(col,depth))depth++
   if(branch)chosen.set(branch.id,'related')
   while(id!=null){
    unseen.delete(id)
    layout.set(id,{x:col*step,y:top+depth*row})
    occupied.add(spot(col,depth))
    rows=Math.max(rows,depth+1)
    if(primary)spine.add(id)
    const options=out.get(id).filter(remaining)
    // Prefer a genuine continuation over a dead end or an immediate return.
    const continuing=options.find(e=>out.get(e.target).some(remaining))
    const first=options[0]
    let next=continuing||first
    if(selected.size>1&&selected.has(id))next=options.find(e=>chosen.has(e.id))
    else if(first&&priority(first)<Infinity)next=first
    else if(options.length>5&&!continuing)next=undefined
    for(const e of options)if(e!==next)queue.push(e)
    if(!next)break
    chosen.set(next.id,primary?'main':'related')
    id=next.target
    if(available(col+1,depth))col++
    else{col=0;depth=rows}
   }
  }
  for(const id of spine)main.add(id)
  // A large platform must not switch all other platforms to a rank grid.
  const balanced=balanceRanks(members,positions,{width,height,gap,parents,spine:spine.size>1?spine:null})
  const dense=balanced.groups.length>0
  const left=Math.min(...ids.map(id=>positions.get(id).x))
  if(dense)for(const id of ids){
   const p=balanced.layout.get(id)
   layout.set(id,{x:p.x-left,y:p.y+top})
  }
  const right=Math.max(...ids.map(id=>layout.get(id).x))+width
  const bottom=Math.max(...ids.map(id=>layout.get(id).y))+height
  if(lanes.size>1){
   const inset=dense?48:0
   groups.push({ids,platform:true,title:names?.get(lane)||lane||'Other screens',
    x:-inset,y:top-inset,width:right+2*inset,height:bottom-top+inset*2})
  }
  for(const g of balanced.groups)groups.push({...g,x:g.x-left,y:g.y+top})
  top=bottom+gap+144
 }
 // Keep a spanning forest. Prefer actual main-to-main handoffs over a
 // reverse link that happens to be earlier in the source file.
 const parent=new Map(screens.map(n=>[n.id,n.id]))
 function root(id){
  while(parent.get(id)!==id){parent.set(id,parent.get(parent.get(id)));id=parent.get(id)}
  return id
 }
 for(const e of links)if(chosen.has(e.id))parent.set(root(e.source),root(e.target))
 const bridge=e=>cross(e)&&main.has(e.source)&&main.has(e.target)
 const candidates=links.filter(e=>!chosen.has(e.id))
 candidates.sort((a,b)=>priority(a)-priority(b)||Number(bridge(b))-Number(bridge(a))||
  order(a.source)-order(b.source)||forward(b)-forward(a)||byId(a.source,b.source)||byId(a.target,b.target))
 for(const e of candidates){
  const a=root(e.source),b=root(e.target)
  if(a!==b){
   parent.set(a,b)
   chosen.set(e.id,bridge(e)||cross(e)&&priority(e)<Infinity?'main':'related')
  }else if(hierarchy)chosen.set(e.id,'related')
 }
 return {layout,groups,paths:chosen}
}
