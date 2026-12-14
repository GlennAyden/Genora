import {optionsFor,planSelection,commitSelection} from './selection.mjs'
import {parseArgs} from 'node:util'
const {values,positionals:[target,key,...extra]}=parseArgs({allowPositionals:true,options:{
 screen:{type:'string'},exploration:{type:'string'},pick:{type:'string',multiple:true},reason:{type:'string'},confirm:{type:'boolean'},ticket:{type:'string'}
}})
if(!target||extra.length||[values.screen,values.exploration,values.pick].filter(Boolean).length>1)throw Error('choose <sumber> B --screen ID atau --pick ID=A --pick ID=B')
const available=optionsFor(target)
let choices
if(values.pick){
 if(key)throw Error('Gunakan --pick tanpa pilihan umum')
 choices=values.pick.map(value=>{
  const parts=value.split('=')
  if(parts.length!==2)throw Error('Gunakan --pick ID=A')
  return {screenId:parts[0],optionId:parts[1]}
 })
}else if(values.screen)choices=[{screenId:values.screen,optionId:key}]
else if(values.exploration)choices=available.filter(a=>a.explorationId===values.exploration).map(a=>({screenId:a.id,optionId:key}))
else{
 if(available.length!==1)throw Error('Tentukan --screen, --exploration atau --pick untuk membatasi cakupan')
 choices=[{screenId:available[0].id,optionId:key}]
}
const payload={choices,reason:values.reason??'Pilihan eksplisit melalui CLI'}
const plan=planSelection(target,payload)
if(values.confirm){
 if(!values.ticket&&(choices.length!==1||available.length>1||plan.preview.screens[0].explorationId))throw Error('Sertakan --ticket dari pratinjau')
 console.log(JSON.stringify(commitSelection(target,payload,values.ticket??plan.signature),null,2))
}else console.log(JSON.stringify({...plan.preview,ticket:plan.signature},null,2))
