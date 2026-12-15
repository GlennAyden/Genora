import {tokenize} from './scan-script.mjs'
import {htmlRedirect} from './scan-vite.mjs'
import {sourceAllowed} from './source-policy.mjs'

// Only literal local destinations leave the scanner. Query and fragment
// forwarding are flags. A conditional jump must never erase the source page.
const safe=value=>typeof value==='string'&&/^\/?(?:[\w-][\w.-]*\/)*(?:[\w-][\w.-]*\.html)?$/.test(value)&&
 value.length>0&&value.length<=512&&(value==='/'||sourceAllowed(value.replace(/^\/|\/$/g,''),'checkpoint'))
export function htmlNavigation(body){
 const simple=htmlRedirect(body)
 if(simple)return {rule:simple}
 if(body.length>16384||!body.includes('replace'))return {}
 body=body.replace(/<!--(?:(?!--)[\s\S])*?-->/g,' ')
 if(/<!--|-->|<(?:base|template|noscript|iframe|textarea|style|pre|code|title[^>]*>[^<]*<script)\b/i.test(body))return {}
 const parts=[...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
 if(!parts.length||parts[0][1].trim()||parts.slice(1).some(p=>!/\bsrc\s*=/i.test(p[1])||p[2].trim()))return {}
 const {words:w,values,match}=tokenize(parts[0][2])
 let i=0,end=w.length
 const at=(p,...seq)=>seq.every((s,k)=>w[p+k]===s)
 if(w[end-1]===';')end--
 if(w[0]==='('&&at(match.get(0),')','(',')')&&match.get(0)+3===end){
  let j=w[1]==='async'?2:1
  if(!at(j,'(',')','=>','{')||match.get(j+3)!==end-4)return {}
  i=j+4;end-=4
  if(w[end-1]===';')end--
 }
 const replace=p=>at(p,'location','.','replace','(')&&match.get(p+3)===end-1
 if(replace(i)&&safe(values.get(i+4))){
  const flags=w.slice(i+5,end-1).join(' ')
  if(['','+ location . search','+ location . hash','+ location . search + location . hash'].includes(flags)){
   return {rule:{target:values.get(i+4),preserveQuery:flags.includes('search'),preserveHash:flags.includes('hash')}}
  }
 }
 if(w[i]==='const'&&w[i+2]==='='&&/^[\w$]+$/.test(w[i+1])){
  const name=w[i+1],j=i+3
  let p,target
  if(at(j,'new','URL','(','"',',','location','.','href',')',';',name,'.','search','=','location','.','search',';',name,'.','hash','=','location','.','hash',';')){
   target=values.get(j+3);p=j+26
  }else if(at(j,'"','+','location','.','search','+','location','.','hash',';')){
   target=values.get(j);p=j+10
   if(at(p,'try','{')){
    let k=match.get(p+1)+1
    if(w[k++]!=='catch')return {}
    if(w[k]==='(')k=match.get(k)+1
    if(w[k]!=='{'||!match.has(k))return {}
    const region=w.slice(p,match.get(k)+1)
    if(region.some(x=>['return','throw',name,'replace'].includes(x)))return {}
    p=match.get(k)+1
   }
  }
  if(safe(target)&&replace(p)&&w[p+4]===name&&end===p+6)
   return {rule:{target,preserveQuery:true,preserveHash:true}}
 }
 // Record the branch only. No conditions, tokens or query keys are emitted.
 for(let p=i;p<end;p++)if(w[p]==='if'&&w[p+1]==='('){
  const k=match.get(p+1)+1
  if(replace(k)&&end===k+6&&values.get(k+4)?.startsWith('/')&&safe(values.get(k+4)))
   return {conditional:values.get(k+4)}
 }
 return {}
}
