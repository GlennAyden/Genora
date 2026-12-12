import {readFileSync,writeFileSync,renameSync,readdirSync,realpathSync,existsSync,mkdirSync,statSync} from 'node:fs'
import {join,basename,dirname,relative,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {contracts,fields} from './handoff.mjs'
import MarkdownIt from 'markdown-it'

const md=new MarkdownIt()
const owners={
 index:['id','title','stage'],product:['scope','description'],
 experience:['tokens','components'],engineering:['integrations','architecture','persistence'],
 delivery:['tasks','release'],validation:['lastValidation','checks','quality'],
 operations:['operations','recovery'],changes:['history']
}
const domains=Object.keys(owners).slice(1,-1)
const read=f=>readFileSync(f,'utf8')
// Read both generations. Save only the JSON body of an existing block.
export const blockType=info=>/^(?:genora|gramework)-(data|canvas|baseline)$/.exec(info.trim())?.[1]
const fence=(name,data)=>'~~~genora-'+name+'\n'+JSON.stringify(data,null,2)+'\n~~~\n'
const title=s=>s[0].toUpperCase()+s.slice(1)
export function init(folder,name){
 const root=resolve(folder)
 if(basename(root)!=='.room'||existsSync(root))throw Error('Gunakan path .room baru. Folder yang ada tidak diubah.')
 const project=(name||basename(dirname(root))).replace(/[\r\n]+/g,' ').trim()
 if(!project)throw Error('Nama proyek diperlukan')
 mkdirSync(root)
 mkdirSync(join(root,'changes'))
 const prompts={
  engineering:'## Arsitektur dan dependensi\n\n## Serah terima frontend\n\nPetakan aksi ke kode, kontrak, akses dan persistensi saat frontend diimplementasikan. Catat keputusan terbuka.\n\n## Database, migrasi dan pemulihan',
  validation:'## Kualitas kode dan perintah proyek\n\n## Bukti pengujian',
  delivery:'## Target dan urutan deployment\n\n## Uji rilis dan rollback',
  operations:'## Pemantauan dan pemulihan layanan'
 }
 const put=(file,body)=>writeFileSync(join(root,file+'.md'),body,{flag:'wx'})
 put('INDEX','# '+project+'\n\n'+fence('data',{stage:'Perencanaan'})+'\n'+domains.map(d=>'- ['+title(d)+']('+d+'.md)').join('\n')+'\n\n## Keputusan terbuka\n\n## Bukti\n')
 for(const d of domains)put(d,'# '+title(d)+'\n'+(d==='experience'?'\n## Peta layar\n\n'+fence('canvas',[]):prompts[d]?'\n'+prompts[d]+'\n':''))
 console.log(root)
}

function sources(root){
 const files=[]
 function walk(dir){
  for(const e of readdirSync(dir,{withFileTypes:true})){
   if(e.isSymbolicLink()||/^(?:\.|node_modules$|secrets$|credentials$)/i.test(e.name))continue
   const file=join(dir,e.name)
   if(e.isDirectory()&&(dir!==root||Object.hasOwn(owners,e.name.toLowerCase())))walk(file)
   if(e.isFile()&&/\.md$/i.test(e.name))files.push(file)
  }
 }
 walk(root)
 return files.sort()
}
function replace(file,original,next){
 if(realpathSync(file)!==file||read(file)!==original)throw Error('Sumber berubah, ulangi setelah meninjau '+file)
 const tmp=file+'.'+randomUUID()+'.tmp'
 writeFileSync(tmp,next,{flag:'wx',mode:statSync(file).mode})
 if(read(file)!==original)throw Error('Perubahan bersamaan, salinan disimpan di '+tmp)
 renameSync(tmp,file)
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
 const model=legacy?JSON.parse(read(legacy).replace(/^\uFEFF/,'')):{}
 const files=documents?documents.filter(d=>d.root===root).map(d=>d.file):sources(root)
 const inputs=new Map(),blocks=new Map(),history=[]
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
   try{data=JSON.parse(t.content)}catch{throw Error('JSON tidak valid pada '+file+' baris '+(t.map[0]+1))}
   if(type!=='data'){
    if(blocks.has(type))throw Error('Blok ganda '+type)
    blocks.set(type,{file,range})
    if(type==='canvas'){
     if(key!=='experience'||!Array.isArray(data)||model.screens?.length)throw Error('Pilih satu sumber layar di Experience atau model lama')
     model.screens=data
    }else{
     if(key!=='validation'||model.baseline||!data||Array.isArray(data)||typeof data!=='object')throw Error('Baseline tidak valid')
     model.baseline=data
    }
    continue
   }
   if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Objek diperlukan di '+file)
   for(const [field,v] of Object.entries(data)){
    if(!owners[key].includes(field)||Object.hasOwn(model,field))throw Error('Pemilik salah atau data ganda '+field+' di '+file)
    if(['tasks','components','history'].includes(field)){
     if(!Array.isArray(v))throw Error('Daftar diperlukan untuk '+field)
    }else if(['integrations','architecture','checks','tokens',...Object.keys(contracts)].includes(field)){
     if(!v||Array.isArray(v)||typeof v!=='object')throw Error('Objek diperlukan untuk '+field)
    }else if(typeof v!=='string')throw Error('Teks diperlukan untuk '+field)
    if(field==='history')history.push(...v)
    else model[field]=v
   }
  }
 }
 if(history.length)model.history=history
 if(!model.title&&heading)model.title=heading
 model.screens??=[]
 if(!Array.isArray(model.screens))throw Error('Daftar layar tidak valid')
 function save(type,data){
  const b=blocks.get(type)
  if(!b)throw Error('Blok tidak tersedia '+type)
  const old=inputs.get(b.file),[a,z]=b.range
  const eol=old.includes('\r\n')?'\r\n':'\n'
  const payload=(JSON.stringify(data,null,2)+'\n').replaceAll('\n',eol)
  replace(b.file,old,old.slice(0,a)+payload+old.slice(z))
 }
 return {model,root,files,inputs,hasCanvas:blocks.has('canvas'),
  outsideCanvas(file){
   const text=read(file),b=blocks.get('canvas')
   if(inputs.has(file)&&inputs.get(file)!==text)throw Error('Dokumen berubah')
   return b?.file===file?text.slice(0,b.range[0])+text.slice(b.range[1]):text
  },
  saveScreens:()=>save('canvas',model.screens),
  saveBaseline(data){
   if(blocks.has('baseline'))return save('baseline',data)
   if(model.baseline)throw Error('Baseline sudah ada di model lama')
   const file=[join(root,'validation.md'),join(root,'validation','README.md')].find(x=>inputs.has(x))
   if(!file)throw Error('Dokumen Validation belum tersedia')
   const old=inputs.get(file)
   replace(file,old,old+'\n'+fence('baseline',data))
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
        const hits=(screen.actions||[]).filter(a=>a.to===link.to&&(!link.label||link.label===a.label))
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
    if(s.operations&&!Array.isArray(s.operations))throw Error('Daftar operasi diperlukan')
    for(const op of s.operations||[])if(!op||typeof op.label!=='string'||!op.label.trim()||op.to!=null)throw Error('Operasi tanpa navigasi memerlukan label dan tidak memakai to')
    for(const op of [...(s.operations||[]),...(s.actions||[])]){
     if(!m.integrations?.[s.id])continue
     if(op.kind!=null&&!['navigation','local','mock','planned','api'].includes(op.kind))throw Error('Jenis aksi tidak valid')
     for(const k of ['handler','api','data','service','contract','access','errors','dependencies','proof','result','pending'])if(op[k]!=null&&typeof op[k]!=='string')throw Error('Teks diperlukan '+k)
    }
   }
   if(blocks.has('canvas')){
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
