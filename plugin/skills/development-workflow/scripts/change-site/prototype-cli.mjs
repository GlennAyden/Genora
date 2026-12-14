import {parseArgs} from 'node:util'
import {registerPrototype,planPrototype,commitPrototype} from './prototype.mjs'
const text={type:'string'},many={...text,multiple:true},flag={type:'boolean'}
const {values:v,positionals:[target,...extra]}=parseArgs({allowPositionals:true,options:{
 screen:text,revision:text,source:text,url:text,native:text,view:many,file:many,approve:flag,confirm:flag,ticket:text,reason:text
}})
if(!target||!v.screen||extra.length)throw Error('prototype <sumber> --screen ID')
const payload={screenId:v.screen,reason:v.reason}
let result
if(v.approve){
 if(v.source||v.url||v.native||v.revision||v.file||v.view)throw Error('Pisahkan pendaftaran dan persetujuan.')
 if(v.confirm)result=commitPrototype(target,payload,v.ticket)
 else{
  const plan=planPrototype(target,payload)
  result={...plan.preview,ticket:plan.signature}
 }
}else{
 if(v.confirm||v.ticket||v.reason)throw Error('Gunakan --approve untuk persetujuan.')
 const views=v.view?.map(pair=>{
  const [viewId,image,...rest]=pair.split('=')
  if(!viewId||!image||rest.length)throw Error('Gunakan --view ID=lokasi.png')
  return {viewId,image}
 })
 result=registerPrototype(target,{...v,screenId:v.screen,files:v.file,views})
}
console.log(JSON.stringify(result,null,2))
