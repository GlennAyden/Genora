import {strictJSON} from './strict-json.mjs'
import {planPrototype,commitPrototype} from './prototype.mjs'
import {randomUUID} from 'node:crypto'
import {existsSync,realpathSync} from 'node:fs'
import {join,basename} from 'node:path'
import {commitSelection,planSelection} from './selection.mjs'

// Attach controls only to the local preview. No key or request capability in built output.
export function selectionEndpoint(source,args,view,readOnly=false,refresh=()=>{}){
 const root=realpathSync(source),extras=[]
 let target=root
 for(let i=0;i<args.length;i++){
  const [option,val]=args[i].split(/=(.*)/s)
  if(['--model','--reference','--change'].includes(option)){
   const file=realpathSync(val??args[++i])
   if(option==='--model'){target=file;extras.push(root)}
   else extras.push(file)
  }
 }
 const enabled=!readOnly&&(basename(root)==='.room'||existsSync(join(root,'studio.json'))||target!==root)
 const secret=randomUUID()
 const pending=new Map()
 return {
  inject(data){
   if(!enabled)return data
   const meta='<meta name="genora-selection" content="'+secret+'">'
   return Buffer.from(data.toString().replace('<meta charset="utf-8">','<meta charset="utf-8">'+meta))
  },
  async handle(req,res){
   const send=(code,body)=>{
    res.statusCode=code
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.end(JSON.stringify(body))
   }
   const origin='http://'+req.headers.host
   if(!enabled||req.method!=='POST'||req.headers.origin!==origin||req.headers['x-genora-selection']!==secret||
    req.headers['content-type']?.split(';')[0]!=='application/json')return send(403,{error:'Hanya tersedia di Studio lokal.'})
   try{
    let data=''
    req.setEncoding('utf8')
    for await(const chunk of req){
     data+=chunk
     if(data.length>65536)return send(413,{error:'Cakupan terlalu besar.'})
    }
    const payload=strictJSON(data)
    if(payload.kind==='recovery'){
     if(target!==root||extras.length||!view())throw Error('Recovery needs an up-to-date local project without external sources.')
     const {recover}=await import('./recovery.mjs')
     if(Object.hasOwn(payload,'confirm')){
      const ticket=pending.get(payload.confirm)
      pending.delete(payload.confirm)
      if(!ticket||ticket.kind!=='recovery'||ticket.view!==view()||Date.now()>ticket.until)throw Error('Expired recovery preview. Preview again.')
      const result=recover(root,ticket.signature)
      refresh()
      return send(200,{filesWritten:result.filesWritten,integrity:result.integrity})
     }
     const {token,...plan}=recover(root)
     if(!token)return send(200,plan)
     const ticket=randomUUID()
     if(pending.size>=32)pending.delete(pending.keys().next().value)
     pending.set(ticket,{kind:'recovery',signature:token,view:view(),until:Date.now()+300000})
     return send(200,{...plan,ticket})
    }
    if(payload.kind!==undefined&&payload.kind!=='prototype')throw Error('Jenis persetujuan tidak didukung.')
    const [planFor,commitFor]=payload.kind==='prototype'?[planPrototype,commitPrototype]:[planSelection,commitSelection]
    const current=view()
    if(!current)throw Error('Tunggu hingga pratinjau terbaru tersedia.')
    if(Object.hasOwn(payload,'confirm')){
     const ticket=pending.get(payload.confirm)
     pending.delete(payload.confirm)
     if(!ticket||ticket.kind!==payload.kind||current!==ticket.view||Date.now()>ticket.until)throw Error('Pratinjau berubah atau kedaluwarsa. Tinjau kembali.')
     return send(200,commitFor(target,payload,ticket.signature,extras))
    }
    const plan=planFor(target,payload,extras)
    if(pending.size>=32)pending.delete(pending.keys().next().value)
    const ticket=randomUUID()
    pending.set(ticket,{kind:payload.kind,view:current,signature:plan.signature,until:Date.now()+300000})
    send(200,{...plan.preview,ticket})
   }catch(e){
    send(409,{error:e.code?'Berkas tidak dapat diperbarui. Periksa izin dan revisi sumber.':e.message})
   }
  }
 }
}
