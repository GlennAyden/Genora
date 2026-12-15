import {posix} from 'node:path'
import {tokenize} from './scan-script.mjs'

// Browser-side normalization is neither an HTTP redirect nor a route
// declaration. Require a literal table, its lookup and a History API caller.
const script=/\.[cm]?[jt]sx?$/i
const name=s=>!!s&&/^[A-Za-z_$][\w$]{0,95}$/.test(s)
const path=s=>!!s&&s.length<=256&&!/^\/api(?:\/|$)/i.test(s)&&/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]*$/.test(s)
const tokensAt=(w,i,...pattern)=>pattern.every((s,k)=>w[i+k]===s)
const limit='Some client navigation patterns exceeded the static analysis budget.'

function table(t,i,prefix){
 const {words:w,match,values,lines}=t
 const stop=match.get(i),rows=[],keys=new Set()
 if(!stop)return []
 for(let j=i+1;j<stop;){
  if(prefix&&w[j++]!=='[')return []
  const from=values.get(j),to=values.get(j+2)
  if(!tokensAt(w,j,'"',prefix?',':':','"')||keys.has(from))return []
  if(path(from)&&path(to)&&from!==to&&(!prefix||from.endsWith('/')&&to.endsWith('/')))
   rows.push({from,to,kind:prefix?'prefix':'literal',line:lines[j]})
  keys.add(from)
  j+=3
  if(prefix&&w[j++]!==']')return []
  if(j<stop&&w[j++]!==',')return []
 }
 return rows
}

function aliases(t,open,objects){
 const {words:w,match}=t
 const input=w[open-2],local=new Set([input]),used=new Set(),rows=[]
 if(!name(input)||w[open-3]!=='(')return []
 for(let i=open+1;i<match.get(open);i++){
  const id=w[i+1]
  // A normalizer may trim a trailing slash before the lookup.
  if(tokensAt(w,i,'const',id,'=',input)&&name(id)){
   if(w[i+4]===';'||tokensAt(w,i+4,'.','replace','(')||
      tokensAt(w,i+4,'=','=','=', '"','?',input,':',input,'.','replace','('))local.add(id)
  }
  if(w[i]==='return'&&!used.has(id)&&objects.has(id)&&w[i+2]==='['&&local.has(w[i+3])&&w[i+4]===']'&&
     [';','}','?','||'].includes(w[i+5])){
   rows.push(...objects.get(id))
   used.add(id)
  }
  if(!tokensAt(w,i,'for','(','const','['))continue
  const from=w[i+4],to=w[i+6],array=i+9
  if(!name(from)||!name(to)||!tokensAt(w,i+5,',',to,']','of','['))continue
  let j=match.get(array)+1
  if(w[j++]!==')')continue
  if(w[j]==='{')j++
  const key=w[j+2]
  if(local.has(key)&&tokensAt(w,j,'if','(',key,'.','startsWith','(',from,')',')','return',to,'+',key,'.','slice','(',from,'.','length',')')&&
     [';','}'].includes(w[j+20]))rows.push(...table(t,array,true))
 }
 return rows
}

function historyUse(t,i){
 const {words:w,match}=t
 const key=w[i+1]
 if(!name(key)||w[i+2]!=='='||!name(w[i+3])||w[i+4]!=='(')return
 let p=i+5
 if(w[p]==='window'&&w[p+1]==='.')p+=2
 if(!tokensAt(w,p,'location','.','pathname',')'))return
 // Require the value produced by this call to be the URL of a history write.
 for(let j=p+4;j<p+100&&j<w.length&&w[j]!=='}';j++){
  if(!tokensAt(w,j,'history','.')||!['replaceState','pushState'].includes(w[j+2])||w[j+3]!=='(')continue
  const end=match.get(j+3)
  if(!end||end-j>100)continue
  let commas=0,k=j+4
  while(k<end&&commas<2){
   if(w[k]===',')commas++
   k=Math.max(k,match.get(k)??k)+1
  }
  if(commas===2&&w[k]===key&&(k+1===end||w[k+1]==='+'))return w[i+3]
 }
}

// Retain the destination and source location, never conditions, query
// strings or other JSX properties. A runtime decision is still required.
function redirects(t,i){
 const {words:w,values,match}=t
 if(w[i+2]!=='to'||w[i+3]!=='=')return []
 const at=i+4,braces=w[at]==='{',end=braces?match.get(at):at
 if(!end||!tokensAt(w,end+1,'/','>'))return []
 let destinations=[values.get(at)]
 if(braces){
  if(end-at===2)destinations=[values.get(at+1)]
  else if(end-at>5&&tokensAt(w,end-4,'?','"',':','"'))destinations=[values.get(end-3),values.get(end-1)]
  else return []
 }
 for(let j=i-1;j>=Math.max(0,i-96)&&w[j]!==';'&&w[j]!=='{';j--){
  if(w[j]!=='return')continue
  const guarded=braces||w[j-1]==='else'||w[j-1]===')'&&w[match.get(j-1)-1]==='if'||w.slice(j,i).includes('?')
  return destinations.filter(path).map(to=>({to,kind:guarded?'conditional':'fallback'}))
 }
 return []
}

function inspect(source,t){
 const {words:w,match,values,lines}=t
 const objects=new Map(),maps=new Map(),imports=new Map(),uses=[],links=[]
 let redirect=false
 for(let i=0;i<w.length;i++){
  if(tokensAt(w,i,'import','{')){
   const end=match.get(i+1),spec=values.get(end+2)
   if(w[end+1]!=='from'||!spec||!/^\.{1,2}\/[\w./-]+$/.test(spec))continue
   for(let j=i+2;j<end;j++){
    const original=w[j]
    if(!name(original)||!['{',','].includes(w[j-1]))continue
    const local=w[j+1]==='as'?w[j+2]:original
    imports.set(local,{original,spec})
   }
  }
  if(w[i]==='const'&&name(w[i+1])&&tokensAt(w,i+2,'=','{'))objects.set(w[i+1],table(t,i+3,false))
  if(tokensAt(w,i,'export','function')&&name(w[i+2])){
   const open=match.get(i+3)+1
   if(w[open]!=='{'||!match.has(open))continue
   if(w[i+2]==='Redirect'){
    for(let j=open+1;j<match.get(open);j++)if(tokensAt(w,j,'navigate','(','to'))redirect=true
   }else if(w[open-3]==='('){
    const rows=aliases(t,open,objects)
    if(rows.length)maps.set(w[i+2],rows)
   }
  }
  if(match.has(i)&&match.get(i)>i)i=match.get(i)
 }
 for(let i=0;i<w.length;i++){
  if(w[i]==='const'&&imports.has(w[i+3])){
   const normalizer=historyUse(t,i)
   if(normalizer)uses.push({...imports.get(normalizer),line:lines[i]})
  }
  if(w[i]==='<'&&imports.get(w[i+1])?.original==='Redirect'){
   for(const row of redirects(t,i))links.push({...row,line:lines[i],spec:imports.get(w[i+1]).spec})
  }
 }
 return {source,maps,uses,links,redirect}
}

export function navigationScanner({product=()=>'.',limits=new Set()}={}){
 const modules=new Map(),files=new Set()
 let remaining=8*1024*1024
 function observe(source,body){
  if(!script.test(source))return
  files.add(source)
  if(!/\b(?:Redirect|replaceState|pushState|startsWith)\b|\breturn\s+[\w$]+\s*\[/.test(body))return
  if(remaining<body.length||modules.size>=1024){limits.add(limit);return}
  remaining-=body.length
  try{
   const mod=inspect(source,tokenize(body))
   if(mod.maps.size||mod.uses.length||mod.links.length||mod.redirect)modules.set(source,mod)
  }catch{limits.add(limit)}
 }
 function resolve(source,spec){
  const key=posix.join(posix.dirname(source),spec)
  const matches=(script.test(key)?[key]:['.js','.jsx','.ts','.tsx','.mjs'].map(ext=>key+ext)).filter(x=>files.has(x))
  if(matches.length===1&&product(source)===product(matches[0]))return modules.get(matches[0])
 }
 function finish(){
  const navigationAliases=[],navigationRedirects=[],seen=new Set()
  for(const {source,uses,links} of modules.values()){
   for(const {original,spec,line} of uses){
    const mod=resolve(source,spec),rows=mod?.maps.get(original)
    if(!rows||seen.has(rows))continue
    seen.add(rows)
    for(const row of rows){
     if(navigationAliases.length>=4096){limits.add(limit);break}
     navigationAliases.push({...row,source:mod.source,router:source,routerLine:line})
    }
   }
   for(const {spec,...row} of links){
    if(navigationRedirects.length>=4096){limits.add(limit);break}
    const mod=resolve(source,spec)
    if(mod?.redirect)navigationRedirects.push({...row,source,router:mod.source})
   }
  }
  return {...(navigationAliases.length?{navigationAliases}:{}),...(navigationRedirects.length?{navigationRedirects}:{})}
 }
 return {observe,finish}
}
