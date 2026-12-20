import {sameIdentity} from './file-identity.mjs'
import {strictJSON} from './strict-json.mjs'
import {projectDestination} from './project-destination.mjs'
import {contentLanguage,frontMatter} from './content-language.mjs'
import {capabilities,collections} from './validate.mjs'
import {readFileSync,writeFileSync,renameSync,realpathSync,existsSync,mkdirSync,lstatSync,unlinkSync,openSync,closeSync,fstatSync,fsyncSync} from 'node:fs'
import {join,basename,dirname,relative,resolve,isAbsolute} from 'node:path'
import {randomUUID} from 'node:crypto'
import {hostname} from 'node:os'
import {protectFile,checksum} from './checkpoints.mjs'
import {contracts,fields} from './handoff.mjs'
import MarkdownIt from 'markdown-it'

const md=new MarkdownIt()
export const owners={
 index:['targets','architectureVersion','standardsVersion','schemaVersion','capabilities','id','title','stage','projectVersion','updatedAt'],product:['decisions','constraints','scope','description','goals','modules','features','requirements','criteria','roles'],
 experience:['resources','tokens','components','flows','layers'],engineering:['implementations','codeLayout','engineeringReview','integrations','architecture','persistence','services','endpoints','entities','bindings'],
 delivery:['tasks','release','releases'],validation:['lessons','testing','findings','lastValidation','checks','quality','cases','runs','evidence'],
 operations:['environments','incidents','controls','operations','recovery','monitors'],changes:['history','events']
}
const domains=Object.keys(owners).slice(1,-1)
const read=f=>readFileSync(f,'utf8')
// Read both generations. Save only the JSON body of an existing block.
export const blockType=info=>/^(?:genora|gramework)-(data|canvas|baseline)$/.exec(info.trim())?.[1]
export const fence=(name,data)=>'~~~genora-'+name+'\n'+JSON.stringify(data,null,2)+'\n~~~\n'
const title=s=>s[0].toUpperCase()+s.slice(1)
export function init(folder,name,profile=[],report=console.log){
 if(profile.some(x=>!capabilities.includes(x))||new Set(profile).size!==profile.length)throw Error('Gunakan profil unik dari '+capabilities.join(', '))
 const root=projectDestination(folder)
 if(basename(root)!=='.room'||existsSync(root))throw Error('Gunakan path .room baru. Folder yang ada tidak diubah.')
 const project=(name||basename(dirname(root))).replace(/[\r\n]+/g,' ').trim()
 if(!project)throw Error('Nama proyek diperlukan')
 mkdirSync(root)
 mkdirSync(join(root,'changes'))
 const prompts={
  engineering:'## Arsitektur dan dependensi\n\nGunakan profil Engineering → Integration sesuai kemampuan proyek. Catat penyesuaian lokasi kode dan alasannya di sini.\n\n## Serah terima frontend\n\nPetakan aksi ke kode, kontrak, akses dan persistensi saat frontend diimplementasikan. Catat keputusan terbuka.\n\n## Database, migrasi dan pemulihan',
  validation:'## Kualitas kode dan perintah proyek\n\n## Bukti pengujian\n\nTautkan setiap bug yang diperbaiki ke tes regresi permanen sesuai standar 10.',
  delivery:'## Target dan urutan deployment\n\n## Uji rilis dan rollback',
  operations:'## Pemantauan dan pemulihan layanan'
 }
 const put=(file,body)=>writeFileSync(join(root,file+'.md'),body,{flag:'wx'})
 put('INDEX','# '+project+'\n\n'+fence('data',{schemaVersion:1,standardsVersion:1,architectureVersion:1,id:'PRJ-'+randomUUID(),capabilities:profile,stage:'Perencanaan'})+'\n'+domains.map(d=>'- ['+title(d)+']('+d+'.md)').join('\n')+'\n\n## Keputusan terbuka\n\n## Bukti\n')
 for(const d of domains)put(d,'# '+title(d)+'\n'+(d==='experience'?'\n## Peta layar\n\n'+fence('canvas',[]):prompts[d]?'\n'+prompts[d]+'\n':''))
 report(root)
}

import {discover} from './document-sources.mjs'
const sameFile=(a,b)=>sameIdentity(a,b)&&a.birthtimeNs===b.birthtimeNs
function unchanged(file,expected,prior){
 const st=lstatSync(file,{bigint:true})
 if(!st.isFile()||st.nlink!==1n||realpathSync(file)!==file)throw Error('Sumber bersama atau tidak aman · '+file)
 if(prior&&!sameFile(st,prior)||!readFileSync(file).equals(Buffer.from(expected)))throw Error('Sumber berubah, ulangi setelah meninjau '+file)
 return st
}
export function replace(file,original,next,guard){
 const before=unchanged(file,original)
 if(original===next){guard?.();return}
 // Serialize local writers. Preserve the staged copy if an external edit wins.
 const lock=file+'.genora.lock',tmp=file+'.'+randomUUID()+'.tmp'
 const handle=openSync(lock,'wx',0o600)
 const owner=fstatSync(handle,{bigint:true})
 try{
  writeFileSync(handle,JSON.stringify({pid:process.pid,host:hostname(),created:new Date().toISOString(),id:randomUUID()}))
  fsyncSync(handle)
  unchanged(file,original,before)
  protectFile(file,original)
  const fd=openSync(tmp,'wx',Number(before.mode&0o777n))
  let staged
  try{
   writeFileSync(fd,next)
   fsyncSync(fd)
   staged=fstatSync(fd,{bigint:true})
  }finally{closeSync(fd)}
  try{
   guard?.()
   unchanged(tmp,next,staged)
   if(!sameFile(lstatSync(lock,{bigint:true}),owner))throw Error('Kunci penyimpanan berubah')
   unchanged(file,original,before)
   renameSync(tmp,file)
  }catch(error){throw Error(error.message+' · Salinan disimpan di '+tmp,{cause:error})}
 }finally{
  closeSync(handle)
  if(sameFile(lstatSync(lock,{bigint:true,throwIfNoEntry:false}),owner))unlinkSync(lock)
 }
}
export function baselineHashes(root,keys,apply=true){
 if(!keys.length)throw Error('Baseline memerlukan setidaknya satu berkas')
 return Object.fromEntries(keys.map(key=>{
  const file=realpathSync(resolve(root,key)),path=relative(root,file)
  if(path.startsWith('..')||isAbsolute(path))throw Error('Di luar sumber: '+key)
  if(apply&&/^validation(?:[\\/]|[.]md$)/i.test(path))throw Error('Hindari baseline sirkular')
  return [key,checksum(readFileSync(file))]
 }))
}
function valueRange(text,t){
 const lines=text.split(/(?<=\n)/)
 const [start,end]=t.map
 const close=lines[end-1]?.trim()||''
 if(t.level||close.length<t.markup.length||[...close].some(c=>c!==t.markup[0]))throw Error('Gunakan blok Genora tertutup di tingkat utama')
 return [lines.slice(0,start+1).join('').length,lines.slice(0,end-1).join('').length]
}
export function project(folder,explicit,documents){
 const root=realpathSync(folder)
 const legacy=explicit||(existsSync(join(root,'studio.json'))?join(root,'studio.json'):null)
 if(!explicit&&legacy&&dirname(realpathSync(legacy))!==root)throw Error('Model di luar sumber')
 const model=legacy?strictJSON(read(legacy).replace(/^\uFEFF/,''),legacy):{}
 const manifest=documents?.manifest||discover(root)
 const index=manifest.rows.find(d=>d.path.toLowerCase()==='index.md')
 const language=index&&contentLanguage(frontMatter(read(index.file)))
 const files=manifest.rows.map(d=>d.file)
 const dataBlocks=[],inputs=new Map(),blocks=new Map(),history=[],historyPaths=[],origins=new Map(),events=[]
 const remember=(item,file)=>{if(item?.id)origins.set(item.id,relative(root,file).replaceAll('\\','/'))}
 let heading
 for(const file of files){
  const key=relative(root,file).replaceAll('\\','/').split('/')[0].replace(/\.md$/i,'').toLowerCase()
  if(!Object.hasOwn(owners,key))continue
  const text=read(file)
  inputs.set(file,text)
  const parsed=md.parse(text,{})
  if(key==='index'){const i=parsed.findIndex(t=>t.type==='heading_open'&&t.tag==='h1');if(i>=0)heading=parsed[i+1]?.content}
  for(const t of parsed){
   const type=t.type==='fence'&&blockType(t.info)
   if(!type)continue
   const range=valueRange(text,t)
   let data
   try{data=strictJSON(t.content,file,t.map[0]+1)}catch(e){if(e.code==='DUPLICATE_KEY')throw e;throw Error('JSON tidak valid pada '+file+' baris '+(t.map[0]+1))}
   if(type!=='data'){
    if(blocks.has(type))throw Error('Blok ganda '+type)
    blocks.set(type,{file,range})
    if(type==='canvas'){
     if(key!=='experience'||!Array.isArray(data)||model.screens?.length)throw Error('Pilih satu sumber layar di Experience atau model lama')
     model.screens=data
     data.forEach(x=>remember(x,file))
    }else{
     if(key!=='validation'||model.baseline||!data||Array.isArray(data)||typeof data!=='object')throw Error('Baseline tidak valid')
     model.baseline=data
    }
    continue
   }
   if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Objek diperlukan di '+file)
   dataBlocks.push({file,range,fields:Object.keys(data)})
   for(const [field,v] of Object.entries(data)){
    if(!owners[key].includes(field)||Object.hasOwn(model,field))throw Error('Pemilik salah atau data ganda '+field+' di '+file)
    if(field==='architectureVersion'||field==='schemaVersion'||field==='standardsVersion'){if(v!==1)throw Error('Versi skema tidak didukung')}
    else if([...collections,'capabilities','history'].includes(field)){
     if(!Array.isArray(v))throw Error('Daftar diperlukan untuk '+field)
    }else if(['resources','testing','codeLayout','engineeringReview','integrations','architecture','checks','tokens',...Object.keys(contracts)].includes(field)){
     if(!v||Array.isArray(v)||typeof v!=='object')throw Error('Objek diperlukan untuk '+field)
    }else if(typeof v!=='string')throw Error('Teks diperlukan untuk '+field)
    if(collections.includes(field))v.forEach(x=>remember(x,file))
    if(field==='events')events.push(...v)
    else if(field==='history'){
     history.push(...v)
     historyPaths.push(...v.map(()=>relative(root,file).replaceAll('\\','/')))
    }
    else model[field]=v
   }
  }
 }
 if(events.length)model.events=events.sort((a,b)=>Date.parse(a?.at)-Date.parse(b?.at))
 if(history.length)model.history=history
 if(!model.title&&heading)model.title=heading
 model.screens??=[]
 if(!Array.isArray(model.screens))throw Error('Daftar layar tidak valid')
 function prepare(type,data){
  const b=blocks.get(type)
  if(!b)throw Error('Blok tidak tersedia '+type)
  const old=inputs.get(b.file),[a,z]=b.range
  const eol=old.includes('\r\n')?'\r\n':'\n'
  const payload=(JSON.stringify(data,null,2)+'\n').replaceAll('\n',eol)
  return {file:b.file,original:old,next:old.slice(0,a)+payload+old.slice(z)}
 }
 function save(type,data){
  const {file,original,next}=prepare(type,data)
  replace(file,original,next)
 }
 return {model,root,language,manifest,files,inputs,origins,historyPaths,legacy,dataBlocks,canvasBlock:blocks.get('canvas'),prepareScreens:()=>prepare('canvas',model.screens),hasCanvas:blocks.has('canvas'),
  outsideCanvas(file){
   const text=read(file),b=blocks.get('canvas')
   if(inputs.has(file)&&inputs.get(file)!==text)throw Error('Dokumen berubah')
   return b?.file===file?text.slice(0,b.range[0])+text.slice(b.range[1]):text
  },
  saveScreens:()=>save('canvas',model.screens),
  saveBaseline(data,{dryRun=false,replace:allowRemoval=false}={}){
   if(model.baseline&&!blocks.has('baseline'))throw Error('Baseline sudah ada di model lama')
   const keys=Object.keys(data),prior=model.baseline||{}
   const removed=Object.keys(prior).filter(key=>!Object.hasOwn(data,key))
   const report={dryRun,removed,requiresReplace:removed.length>0,added:[],changed:[],unchanged:[]}
   for(const key of keys)report[!Object.hasOwn(prior,key)?'added':prior[key]===data[key]?'unchanged':'changed'].push(key)
   const guard=()=>{
    const current=baselineHashes(root,keys)
    for(const key of keys)if(current[key]!==data[key])throw Error('Masukan baseline berubah · '+key)
   }
   guard()
   if(dryRun)return report
   if(removed.length&&allowRemoval!==true)throw Error('Pengurangan baseline memerlukan --replace. Tinjau --dry-run · '+JSON.stringify(removed))
   if(blocks.has('baseline')){
    const {file,original,next}=prepare('baseline',data)
    replace(file,original,next,guard)
   }else{
    const file=[join(root,'validation.md'),join(root,'validation','README.md')].find(x=>inputs.has(x))
    if(!file)throw Error('Dokumen Validation belum tersedia')
    const old=inputs.get(file),eol=old.includes('\r\n')?'\r\n':'\n'
    replace(file,old,old+eol+fence('baseline',data).replaceAll('\n',eol),guard)
   }
   return report
  },
  // Combine domain records only for consumers. Never write merged fields into Experience.
  render(){
   const m=structuredClone(model)
   for(const [field,allowed] of [['integrations',['source','actions','operations']],['checks',['tests','evidence','status']]]){
    for(const [id,values] of Object.entries(m[field]||{})){
     const screen=m.screens.find(s=>s.id===id)
     if(!screen)throw Error('Layar tidak ditemukan '+id)
     for(const [k,v] of Object.entries(values)){
      if(!allowed.includes(k))throw Error('Kolom tidak valid '+k)
      if(k==='actions'){
       for(const link of v){
        const hits=(screen.actions||[]).filter(a=>link.actionId?a.id===link.actionId:a.to===link.to&&(!link.label||link.label===a.label))
        if(hits.length!==1)throw Error('Target integrasi tidak unik '+link.to)
        for(const prop of ['api','data','result','kind','handler','service','contract','access','errors','dependencies','proof','pending'])if(Object.hasOwn(link,prop)){
         if(Object.hasOwn(hits[0],prop))throw Error('Integrasi ganda '+prop)
         hits[0][prop]=link[prop]
        }
       }
      }else{
       if(Object.hasOwn(screen,k))throw Error('Data layar ganda '+k)
       screen[k]=v
      }
     }
    }
   }
   for(const [key,props] of [['architecture',fields],...Object.entries(contracts).map(([k,v])=>[k,v.items])]){
    for(const [prop,value] of Object.entries(m[key]||{})){
     if(!Object.hasOwn(props,prop)||typeof value!=='string')throw Error('Periksa '+key+'.'+prop)
    }
   }
   for(const s of m.screens){
    if(s.actions!=null&&!Array.isArray(s.actions))throw Error('Daftar aksi diperlukan '+s.id)
    if(s.operations&&!Array.isArray(s.operations))throw Error('Daftar operasi diperlukan')
    for(const op of s.operations||[])if(!op||typeof op.label!=='string'||!op.label.trim()||op.to!=null)throw Error('Operasi tanpa navigasi memerlukan label dan tidak memakai to')
    for(const op of [...(s.operations||[]),...(s.actions||[])]){
     if(op.kind!=null&&!['navigation','local','mock','planned','api'].includes(op.kind))throw Error('Jenis aksi tidak valid')
     for(const k of ['handler','api','data','service','contract','access','errors','dependencies','proof','result','pending'])if(op[k]!=null&&typeof op[k]!=='string')throw Error('Teks diperlukan '+k)
    }
   }
   {
    const text=x=>typeof x==='string'
    const list=(a,check)=>Array.isArray(a)&&a.every(check)
    for(const s of m.screens){
     if(!s||!text(s.name)||!text(s.id)||!list(s.actions??[],a=>text(a?.label)&&text(a?.to)))throw Error('Periksa id, name, actions')
     for(const key of ['roles','layers','components','tests'])if(s[key]!=null&&!list(s[key],text))throw Error('Daftar teks diperlukan '+key)
     for(const key of ['route','status','goal','source','evidence','requirement'])if(s[key]!=null&&!text(s[key]))throw Error('Teks diperlukan '+key)
    }
    if(!list(m.tasks??[],t=>text(t?.id)&&text(t?.name)&&text(t?.status)&&list(t.depends??[],text))||!list(m.history??[],text))throw Error('Periksa tugas atau riwayat')
   }
   return m
  }
 }
}
export function editable(folder){
 const p=project(folder)
 if(!p.hasCanvas)throw Error('Gunakan folder dengan blok genora-canvas atau file JSON lama')
 return p
}
