// Only index colliding function names. The ordinary unique-symbol path and
// public exports keep their existing identity. Never guess between two
// definitions in the same block or follow an unrelated sibling.
export function scopedFunctions({words:w,match},regions,functions){
 const collisions=new Set()
 for(const [name,fn] of functions)if(fn===null)collisions.add(name)
 if(!collisions.size)return ()=>undefined

 const blocks=new Int32Array(w.length),parents=new Map(),bindings=new Map()
 const bind=(block,name,fn)=>{
  if(!bindings.has(block))bindings.set(block,new Map())
  const local=bindings.get(block)
  local.set(name,local.has(name)?null:fn)
 }
 let current=-1
 const definitions=new Map(),sequence=new Map()
 for(const {offset,fn} of regions.values()){
  if(fn&&collisions.has(fn.symbol)&&w[offset]===fn.symbol)definitions.set(offset,fn)
 }
 for(let i=0;i<w.length;i++){
  if(w[i]==='}'&&match.get(i)===current)current=parents.get(current)
  blocks[i]=current
  if(w[i]==='{'&&match.has(i)){
   parents.set(i,current);current=i
   // A parameter with the same spelling hides an enclosing binding.
   const arrow=w[i-1]==='=>',close=i-(arrow?2:1)
   if(w[close]===')'&&match.has(close)&&(arrow||w[match.get(close)-2]==='function'||w[match.get(close)-1]==='catch')){
    for(let p=match.get(close)+1;p<close;p++)if(collisions.has(w[p]))bind(i,w[p],null)
   }else if(arrow&&collisions.has(w[close]))bind(i,w[close],null)
   continue
  }
  const name=w[i]
  if(!collisions.has(name))continue
  const fn=definitions.get(i)
  if(fn){
   if(current!==-1){
    const owner=regions.get(current)?.fn?.symbol||'block'
    const key=name+'@'+owner.slice(0,120),n=(sequence.get(key)||0)+1
    sequence.set(key,n)
    fn.symbol=key+':'+n
    functions.set(fn.symbol,fn)
   }
   bind(current,name,fn)
  }else if(['const','let','var','function','class'].includes(w[i-1]))bind(current,name,null)
 }
 for(const [name,fn] of bindings.get(-1)||[])if(fn)functions.set(name,fn)
 return (i,name)=>{
  if(!collisions.has(name))return
  let block=blocks[i]
  for(let depth=0;block!==-1&&depth<192;depth++){
   const local=bindings.get(block)
   if(local?.has(name)){
    const fn=local.get(name)
    return fn?{path:fn.path,symbol:fn.symbol}:{symbol:name,unavailable:'shadowed-binding'}
   }
   block=parents.get(block)
  }
 }
}
