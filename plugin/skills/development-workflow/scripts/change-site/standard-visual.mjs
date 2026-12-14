import {viewportSize} from './platform-views.mjs'
// Expected states are explicit, so a catalog does not imply mandatory screenshots.
export function checkVisual(m,warnings,{viewports,screenStates,tokenTypes}){
 for(const s of m.screens){
  const views=s.views||[]
  for(const state of s.expectedStates||[]){
   if(!views.some(v=>v.state===state))warnings.push(s.id+' · kondisi belum dipetakan '+state)
  }
  for(const v of views){
   if(!screenStates.includes(v.state)&&!v.note)warnings.push(v.id+' · jelaskan kondisi khusus '+v.state)
   if((v.width==null)!==(v.height==null))throw Error(v.id+' · tentukan lebar dan tinggi bersama')
   if(v.width){
    const pair=viewportSize(Object.hasOwn(viewports,v.device)?viewports[v.device]:null,m.targets?.length?v.orientation:null)
    if(!Number.isInteger(v.width)||!Number.isInteger(v.height))throw Error(v.id+' · ukuran dalam piksel utuh')
    if(pair&&(v.width!==pair[0]||v.height!==pair[1])&&!v.note)warnings.push(v.id+' · ukuran khusus perlu catatan')
   }
   for(const key of ['design','actual']){
    const path=v[key]
    if(path&&/[\\/](Desktop|Tablet|Mobile)[\\/]/.test(path))warnings.push(v.id+' · gunakan huruf kecil untuk folder perangkat baru')
   }
  }
 }
 for(const [key,t] of Object.entries(m.tokens||{})){
  if(typeof t==='string')continue
  if(!t||Array.isArray(t)||typeof t!=='object'||!tokenTypes.includes(t.type)||t.value==null||
     (t.unit!=null&&typeof t.unit!=='string')||(t.theme!=null&&typeof t.theme!=='string'))throw Error('Token tidak valid '+key)
 }
 for(const c of m.components||[])for(const name of c.tokenNames||[])
  if(!Object.hasOwn(m.tokens||{},name))throw Error(c.id+' · token tidak dikenal '+name)
}
