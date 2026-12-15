// Orthogonal lanes use node-space coordinates. All the routes share one
// calculation, independent of viewport zoom, filters, selection and panning.
const pad=11
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
const same=(a,b)=>a.x===b.x&&a.y===b.y
const center=(a,b)=>(a+b)/2
const vertical=p=>({x:p.y,y:p.x})
function rect(node){
 const {x,y}=node.position
 const w=node.measured?.width||node.width||228,h=node.measured?.height||node.height||(node.data?.wire?264:116)
 return {id:node.id,x:x+w/2,y:y+h/2,l:x,t:y,r:x+w,b:y+h}
}
// The user's manual positions win over newly calculated positions. Move
// only automatic cards obstructed by a pin, and keep Reset layout independent.
export function restorePositions(layout,saved,width,height,gap){
 const placed=new Map(),occupied=index(),displaced=[]
 function mark(id,p){
  placed.set(id,p)
  occupied.add({l:p.x,r:p.x+width,t:p.y,b:p.y+height},p)
 }
 function overlaps(p){
  const rect={l:p.x-26,r:p.x+width+26,t:p.y-26,b:p.y+height+26}
  for(const q of occupied.near(rect))if(q.x<rect.r&&q.x+width>rect.l&&q.y<rect.b&&q.y+height>rect.t)return true
  return false
 }
 for(const id of layout.keys()){
  const p=saved[id]
  if(Number.isFinite(p?.x)&&Number.isFinite(p?.y))mark(id,{x:p.x,y:p.y})
 }
 if(!placed.size)return layout
 for(const [id,p] of layout)if(!placed.has(id)){
  if(overlaps(p))displaced.push(id)
  else mark(id,p)
 }
 for(const id of displaced){
  const p={...layout.get(id)}
  while(overlaps(p))p.y+=height+gap
  mark(id,p)
 }
 return placed
}

// Include the lane headings, outer tracks and fixed controls in the frame.
export function canvasFrame(nodes,width,height){
 if(!nodes.length||!width||!height)return
 const boxes=nodes.map(rect)
 const left=Math.min(...boxes.map(b=>b.l)),right=Math.max(...boxes.map(b=>b.r))
 const top=Math.min(...boxes.map(b=>b.t)),bottom=Math.max(...boxes.map(b=>b.b))
 const inset=width>600?58:36
 const floor=height>470&&width>600?86:12
 const headroom=nodes.some(node=>node.data?.platform)?152:80
 const zoom=Math.max(.07,Math.min(1,(width-2*inset)/(right-left+62),(height-floor-16)/(bottom-top+headroom+65)))
 return {zoom,x:(width-(right+left)*zoom)/2,y:(height-floor-(bottom+top+65-headroom)*zoom)/2}
}

function simplify(points){
 const output=[]
 for(const p of points){
  const a=output.at(-2),b=output.at(-1)
  if(b&&same(b,p))continue
  if(a&&((a.x===b.x&&b.x===p.x)||(a.y===b.y&&b.y===p.y))&&distance(a,b)+distance(b,p)===distance(a,p))output.pop()
  output.push(p)
 }
 return output
}
function pathData(points){
 let path='M'+points[0].x+' '+points[0].y
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],p=points[i],b=points[i+1]
  const r=Math.min(9,distance(a,p)/2,distance(p,b)/2)
  const by=q=>(p.x+Math.sign(q.x-p.x)*r)+' '+(p.y+Math.sign(q.y-p.y)*r)
  path+=' L'+by(a)+' Q'+p.x+' '+p.y+' '+by(b)
 }
 const last=points.at(-1)
 return path+' L'+last.x+' '+last.y
}
function segment(a,b){
 const v=a.x===b.x
 const [from,to]=v?[a.y,b.y]:[a.x,b.x]
 return {v,at:v?a.x:a.y,lo:Math.min(from,to),hi:Math.max(from,to)}
}
function obstructed(s,b){
 return s.v?s.at>b.l-pad&&s.at<b.r+pad&&s.hi>b.t-pad&&s.lo<b.b+pad:
  s.at>b.t-pad&&s.at<b.b+pad&&s.hi>b.l-pad&&s.lo<b.r+pad
}
function proximity(s,other){
 if(s.v!==other.v)return Number(s.at>other.lo&&s.at<other.hi&&other.at>s.lo&&other.at<s.hi)*66
 const d=Math.abs(s.at-other.at)
 if(d>=9)return 0
 const shared=Math.min(s.hi,other.hi)-Math.max(s.lo,other.lo)
 return shared>0?(d<3?230:90)+shared*.8:0
}
// Use a spatial index for both obstacles and already occupied segments.
function index(){
 const cells=new Map(),large=new Set(),all=new Set()
 function visit({l,r,t,b},fn){
  const x=Math.floor(l/320),y=Math.floor(t/320),u=Math.floor(r/320),v=Math.floor(b/320)
  if(![x,y,u,v].every(Number.isSafeInteger)||(u-x+1)*(v-y+1)>512)return false
  for(let i=x;i<=u;i++)for(let j=y;j<=v;j++)fn(i+','+j)
  return true
 }
 return {
  add(bounds,item){
   all.add(item)
   if(!visit(bounds,key=>{
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(item)
   }))large.add(item)
  },
  near(bounds){
   const out=new Set(large)
   if(!visit(bounds,key=>{for(const value of cells.get(key)||[])out.add(value)}))return all
   return out
  }
 }
}
function terminals(edges,boxes){
 const ports=new Map(),spans=[]
 for(const edge of edges){
  const a=boxes.get(edge.source),b=boxes.get(edge.target)
  if(!a||!b)continue
  const loop=a===b
  const apart=a.b+46<=b.t||b.b+46<=a.t
  const bridge=!loop&&Math.abs(a.t-b.t)<4&&Math.abs(a.x-b.x)>2*(a.r-a.l)
  const side=loop||!(apart&&(edge.data?.platformLink||edge.data?.path==='extra'))&&(a.r+46<=b.l||b.r+46<=a.l||!apart&&Math.abs(a.x-b.x)>Math.abs(a.y-b.y))
  const forward=loop|| (side?a.x<=b.x:a.y<=b.y)
  const first=bridge?forward?'t':'b':side?forward?'r':'l':forward?'b':'t'
  const last=bridge?first:loop?'t':side?forward?'l':'r':forward?'t':'b'
  function attach(node,peer,face,out){
   if(!ports.has(node))ports.set(node,{l:[],r:[],t:[],b:[]})
   const pin={peer,edge,out,face}
   ports.get(node)[face].push(pin)
   return pin
  }
  spans.push({edge,a,b,side,loop,bridge,start:attach(a,b,first,true),end:attach(b,a,last,false)})
 }
 for(const [box,sides] of ports)for(const [side,pins] of Object.entries(sides)){
  const k=side==='l'||side==='r'?'y':'x',other=k==='x'?'y':'x'
  const sign=side==='l'||side==='t'?-1:1
  const gap=Math.min(28,((k==='y'?box.b-box.t:box.r-box.l)-32)/Math.max(1,pins.length-1))
  pins.sort((a,b)=>a.peer[k]-b.peer[k]||a.peer[other]-b.peer[other]||a.edge.id.localeCompare(b.edge.id))
  pins.forEach((pin,i)=>{
   const offset=i-(pins.length-1)/2
   pin.point={[k]:box[k]+offset*gap,[other]:box[side]+sign*(pin.out?1:4)}
   pin.offset=offset
  })
 }
 return spans.sort((a,b)=>distance(a.a,a.b)-distance(b.a,b.b)||a.edge.id.localeCompare(b.edge.id))
}
function rectangle(s,p=0){
 return s.v?{l:s.at-p,r:s.at+p,t:s.lo,b:s.hi}:{l:s.lo,r:s.hi,t:s.at-p,b:s.at+p}
}
function plot(span,obstacles,ink){
 const {start,end,a,b,side,loop,bridge}=span
 const flip=p=>side?p:vertical(p)
 const A=flip(start.point),B=flip(end.point)
 const sign=['r','b'].includes(start.face)?1:-1
 const bounds={l:Math.min(a.l,b.l)-420,r:Math.max(a.r,b.r)+420,t:Math.min(a.t,b.t)-420,b:Math.max(a.b,b.b)+420}
 const near=[...obstacles.near(bounds)]
 const taken=[...ink.near(bounds)]
 const min=Math.min(A.x,B.x),max=Math.max(A.x,B.x)
 let best,score=Infinity
 function consider(points){
  const ps=simplify(points.map(flip))
  let cost=(ps.length-2)*27
  for(let i=1;i<ps.length;i++){
   const s=segment(ps[i-1],ps[i])
   cost+=s.hi-s.lo
   if(cost>=score)return
   for(const item of near){
    if(i===1&&item===a||i===ps.length-1&&item===b)continue
    if(obstructed(s,item))cost+=1e6
   }
   for(const prior of taken)cost+=proximity(s,prior)
  }
  if(cost<score){best=ps;score=cost}
 }
 if(bridge){
  // A direct A → E transition travels above intermediate cards. Returns
  // travel below the row. Short spans get the inner tracks first.
  for(const d of [20,33,46,59,72]){
   const y=(start.face==='t'?Math.min(a.t,b.t)-d:Math.max(a.b,b.b)+d)
   consider([A,{x:A.x,y},{x:B.x,y},B])
  }
 }else if(loop){
  for(const d of [32,47,62])consider([A,{x:A.x+d,y:A.y},{x:A.x+d,y:B.y-d},{x:B.x,y:B.y-d},B])
 }else{
  const space=sign*(B.x-A.x)
  if(space>0&&space<=30){
   const x=center(A.x,B.x)
   consider([A,{x,y:A.y},{x,y:B.y},B])
  }
  if(space>30){
   const mid=center(A.x,B.x)
   const lane=(start.offset-end.offset)*12
   for(const x of new Set([mid+Math.max(-36,Math.min(36,lane)),mid,mid+16,mid-16,A.x+sign*26,B.x-sign*26])){
    if(x>=min+14&&x<=max-14)consider([A,{x,y:A.y},{x,y:B.y},B])
   }
  }
  if(score>distance(A,B)+72){
   const low=n=>side?n.t:n.l,high=n=>side?n.b:n.r
   const rows=new Set()
   const gap=22
   for(const n of [a,b]){
    rows.add(low(n)-gap)
    rows.add(high(n)+gap)
   }
   for(const n of near){
    if((side?n.r:n.b)<min||(side?n.l:n.t)>max)continue
    if(rows.size<72){rows.add(low(n)-gap);rows.add(high(n)+gap)}
   }
   const levels=[...rows].sort((x,y)=>Math.abs(x-A.y)+Math.abs(x-B.y)-Math.abs(y-A.y)-Math.abs(y-B.y))
   const candidates=new Set([...levels.slice(0,14),Math.min(...rows),Math.max(...rows)])
   for(const y of candidates){
    for(const d of [0,12,24]){
     const x1=A.x+sign*(20+d+Math.abs(start.offset)%3*9)
     const x2=B.x-sign*(20+d+Math.abs(end.offset)%3*9)
     if((x2-x1)*sign<0&&Math.abs(A.x-B.x)>46)continue
     consider([A,{x:x1,y:A.y},{x:x1,y},{x:x2,y},{x:x2,y:B.y},B])
    }
   }
  }
 }
 return best
}

// A fan-out to many siblings uses a common trunk in the open gap, then
// one branch above each row. Only share a path when every segment is clear.
function siblingBranches(spans,obstacles){
 const families=new Map(),shared=new Map()
 for(const span of spans){
  const {a,b}=span
  if(b.l-a.r<86||span.edge.data?.path==='extra')continue
  if(!families.has(a))families.set(a,[])
  families.get(a).push(span)
 }
 for(const [a,family] of families){
  if(family.length<6)continue
  const trunk=a.r+Math.min(54,(Math.min(...family.map(s=>s.b.l))-a.r)/2)
  for(const span of family){
   const {b}=span
   const y=b.t-36
   const points=simplify([{x:a.r+1,y:a.y},{x:trunk,y:a.y},{x:trunk,y},{x:b.x,y},{x:b.x,y:b.t-4}])
   const clear=points.slice(1).every((p,i)=>{
    const s=segment(points[i],p)
    for(const box of obstacles.near(rectangle(s))){
     if(i===0&&box===a||i===points.length-2&&box===b)continue
     if(obstructed(s,box))return false
    }
    return true
   })
   if(clear)shared.set(span,points)
  }
 }
 return shared
}

export function routeCanvas(nodes,edges){
 const boxes=new Map(nodes.map(n=>[n.id,rect(n)])),routes=new Map()
 const obstacles=index(),ink=index()
 for(const box of boxes.values())obstacles.add({l:box.l-pad,r:box.r+pad,t:box.t-pad,b:box.b+pad},box)
 const spans=terminals(edges,boxes)
 const bundles=siblingBranches(spans,obstacles)
 for(const span of spans){
  const points=bundles.get(span)||plot(span,obstacles,ink)
  if(!points)continue
  let label
  for(let i=1;i<points.length;i++){
   const s=segment(points[i-1],points[i])
   ink.add(rectangle(s,9),s)
   if(!s.v&&(!label||s.hi-s.lo>label.hi-label.lo))label=s
  }
  routes.set(span.edge.id,{points,path:pathData(points),labelX:label&&center(label.lo,label.hi),labelY:label?.at,
   shared:bundles.has(span),capacity:label&&!bundles.has(span)?Math.max(0,Math.floor((label.hi-label.lo-34)/8)):0})
 }
 return routes
}
