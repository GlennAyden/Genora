// A wrapper can supply a callable without invoking it at registration time.
// Keep this dispatch explicit. A known framework must have a real import,
// a matching configuration and local callbacks. Do not execute dependencies.
const identifier=name=>!!name&&/^[A-Za-z_$][\w$]{0,95}$/.test(name)
const http=/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/
// Proof is intentionally narrow. A returned arrow is not an invocation,
// and an arbitrary external scheduler may never run its argument.
export function inlineInvocation({words:w,match},arg,start){
 const end=match.get(arg)
 return w[arg]==='('&&end===match.get(start)+1&&w[end+1]==='('&&match.has(end+1)&&
  (arg===0||['void','return','await',';','{','=',':','(','!',',','=>'].includes(w[arg-1]))
}
export function invokesFirst({words:w,match},params,start){
 const param=w[params+1]
 if(!identifier(param)||![':',')'].includes(w[params+2]))return false
 let i=start+1
 if(w[i]==='try'&&w[i+1]==='{')i+=2
 return w[i]==='return'&&w[i+1]===param&&w[i+2]==='('&&match.has(i+2)
}
export function frameworkBindings({words:w,match,values,lines},path,functions,imports,aliases,regions,callbacks){
 const auth=new Set(),bindings=new Map(),wrappers=new Set()
 const ref=name=>imports.get(name)||{path,symbol:name}
 const make=(symbol,i)=>{
  const fn={path,symbol,line:lines[i],calls:[],data:[],rules:[]}
  if(functions.has(symbol)){functions.set(symbol,null);return}
  functions.set(symbol,fn)
  return fn
 }
 function edge(fn,target,index,via){
  if(!fn||fn.calls.length>=96){if(fn)fn.incomplete=true;return}
  fn.calls.push({...ref(target),line:lines[index],via,callbackLine:lines[index]})
 }
 function parts(open,stop=match.get(open)){
  const args=[]
  for(let k=open+1;k<stop&&k<open+8192&&args.length<96;k++){
   if(k===open+1||w[k-1]===',')args.push(k)
   if(match.get(k)>k)k=match.get(k)
  }
  return args
 }
 // Track object methods separately from the surrounding adapter factory.
 function hooks(parent,open,via){
  for(const index of parts(open)){
   const key=w[index]==='async'?index+1:index
   if(!identifier(w[key]))continue
   let k=key+1
   if(w[k]===':'){
    k++
    if(w[k]==='async')k++
    if(identifier(w[k])&&[',','}'].includes(w[k+1])){
     edge(parent,w[k],k,via);continue
    }
   }
   const end=match.get(k)
   if(w[k]!=='('||!end)continue
   const start=w[end+1]==='=>'?end+2:end+1
   if(w[start]!=='{'||!match.has(start))continue
   const name=parent.symbol+'.'+w[key],fn=make(name,key)
   if(!fn){parent.incomplete=true;continue}
   regions.set(start,{start,stop:match.get(start),fn})
   edge(parent,name,key,via)
  }
 }
 const adapters=new Set()
 for(let i=0;i<w.length;i++){
  if(w[i]==='import'&&identifier(w[i+1])&&w[i+2]==='from'&&values.get(i+3)==='next-auth')auth.add(w[i+1])
 }
 for(let i=0;i<w.length;i++){
  if(!['const','let','var'].includes(w[i])||!identifier(w[i+1]))continue
  const name=w[i+1]
  let at=i+2
  if(w[at]===':')while(at<i+40&&w[at]&&w[at]!=='='&&w[at]!==';')at++
  if(w[at]!=='=')continue
  const rhs=at+1,wrapper=w[rhs],open=rhs+1
  if(wrapper==='{'&&match.has(rhs)){
   const fields=parts(rhs)
   const adapter=fields.find(j=>w[j]==='adapter'&&w[j+1]===':')
   const hooksAt=fields.find(j=>w[j]==='callbacks'&&w[j+1]===':'&&w[j+2]==='{')
   if(adapter===undefined&&hooksAt===undefined)continue
   if(!/auth|options|config/i.test(name)&&!w.slice(i+2,at).some(x=>/auth/i.test(x)))continue
   const fn=make(name,i)
   if(!fn)continue
   if(adapter!==undefined){
    const target=w[adapter+2]
    if(identifier(target)){
     edge(fn,target,adapter,'adapter')
     adapters.add(target)
    }else if(target==='{')hooks(fn,adapter+2,'adapter')
    else fn.incomplete=true
   }
   if(hooksAt!==undefined)hooks(fn,hooksAt+2,'framework')
   continue
  }
  if(w[open]!=='('||!match.has(open)||!identifier(wrapper))continue
  const args=parts(open)
  const provider=auth.has(wrapper)
  const cache=wrapper==='withCache'
  const guarded=http.test(name)&&/^(?:with(?:[A-Z]\w*)?|middleware|wrap(?:Handler)?|guard|compose)$/i.test(wrapper)
  if(!provider&&!guarded&&!cache)continue
  const target=args.at(-1)
  if(!target)continue
  if(guarded)wrappers.add(name)
  if(functions.has(name)){
   // The existing inline wrapper parser owns this function's body.
   for(const j of args){
    const param=w[j]==='async'?j+1:j
    const start=(match.get(param)||param)+2
    if(w[start-1]==='=>'&&regions.get(start)?.fn===functions.get(name))callbacks.delete(start)
   }
   continue
  }
  if(!identifier(w[target])||![',',')'].includes(w[target+1]))continue
  if(guarded&&args.length===1&&aliases.has(name))continue
  if(!provider&&!imports.has(w[target])&&!functions.has(w[target])&&!aliases.has(w[target]))continue
  aliases.delete(name)
  const fn=make(name,i)
  if(!fn)continue
  edge(fn,w[target],target,provider?'framework':cache?'cache':'middleware')
 }
 for(const {start,stop,fn} of [...regions.values()]){
  if(!fn||!adapters.has(fn.symbol)&&!/Adapter$/.test(fn.symbol))continue
  for(let j=start+1;j<stop;j++){
   if(w[j]==='return'&&w[j+1]==='{')hooks(fn,j+1,'adapter')
   if(match.get(j)>j)j=match.get(j)
  }
 }
 // NextAuth(req, ctx, {...options}) can also dispatch callbacks without
 // using a pre-built handler. Follow only explicit option bindings.
 for(let i=0;i<w.length;i++){
  if(!auth.has(w[i])||w[i+1]!=='('||!match.has(i+1))continue
  const args=parts(i+1),last=args.at(-1)
  if(!last)continue
  const target=w[last]==='{'&&w.slice(last+1,last+4).join('')==='...'?last+4:last
  if(identifier(w[target])&&[',',')','}'].includes(w[target+1]))bindings.set(i,ref(w[target]))
 }
 return {bindings,wrappers}
}

// A useCallback body does not run on render. Only a matching JSX handler
// gives its request a reviewable UI call site, never a production execution.
export function eventLine({words:w,match,lines},arg,scope){
 const name=w[arg-3],close=match.get(arg)
 if(!scope||!close||close>=scope.stop||!identifier(name)||w[arg-4]!=='const'||w[arg-2]!=='='||
   arg-4<=scope.start||scope.stop-scope.start>8192)return
 const hook=w[arg-1]
 let site
 for(let i=scope.paramsOpen??scope.start;i<scope.stop;i++){
  if((w[i]===name&&i!==arg-3||w[i]===hook||w[i]==='fetch')&&
   (['const','let','var','function','class','catch'].includes(w[i-1])||w[i+1]==='=>'||
    w[i+1]==='='&&w[i+2]!=='='||['(',','].includes(w[i-1])&&[':',')',','].includes(w[i+1])&&
    (i<scope.start||w[match.get(i-1)+1]==='=>')))return
  if(i<=close||!/^on[A-Z]/.test(w[i])||w[i+1]!=='='||w[i+2]!=='{')continue
  const end=match.get(i+2)
  if(!end)continue
  let f=i+3
  if(w[f]==='async')f++
  if(w[f]==='('&&w[f+1]===')'&&w[f+2]==='=>')f+=3
  if(w[f]===name&&(f+1===end||w[f+1]==='('&&match.get(f+1)===end-1))site??=lines[f]
 }
 return site
}
