import {editable} from './project.mjs'
import {statSync,realpathSync,readFileSync,writeFileSync,renameSync,unlinkSync,lstatSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {local} from './studio.mjs'
const [path,key,...args]=process.argv.slice(2)
const file=realpathSync(path),input=statSync(file).isDirectory()?editable(file):null,root=input?.root||dirname(file)
const m=input?.model??JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const targets=m.screens.filter(a=>a.options?.length)
if(!targets.length||!['A','B','C'].includes(key))throw Error('Perlu opsi A/B/C')
const remove=new Set(),keep=new Set()
for(const a of targets){
 const options=a.options
 if(options.length!==3||!['A','B','C'].every(id=>options.some(o=>o.id===id)))throw Error('Perlu tiga arah A/B/C pada '+a.id)
 for(const o of options){
 const v=o.views||[{device:'Desktop',state:'Default',design:o.image}]
 if(!v.length)throw Error('Alternatif kosong')
 for(const src of [o.image,...v.map(x=>x.design)].filter(Boolean)){
 const real=local(root,src)
 if(o.id!==key){
 if(o.managed!==true||!src.startsWith('alternatives/'+o.id+'/')||!/^alternatives\/[ABC]\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g)$/.test(src)||real!==resolve(root,src)||lstatSync(real).nlink!==1)throw Error('Aset di luar area terkelola '+src)
 remove.add(real)
 }else keep.add(real)
 }
 if(o.id===key){
 for(const t of v){
 if(!t.design)throw Error('Aset kosong')
 const views=a.views??=[]
 let item=views.find(x=>x.device===t.device&&x.state===t.state)
 if(!item){item={device:t.device,state:t.state};views.push(item)}
 item.design=t.design
 }
 a.decision='Dipilih '+key+' · '+o.name
 }
 }
 delete a.options
}
function check(x){
 if(typeof x==='string'&&remove.has(resolve(root,x)))throw Error('Aset masih dirujuk '+x)
 if(x&&typeof x==='object')Object.values(x).forEach(check)
}
check(m)
if(input){
 input.render()
 for(const file of input.files){
  const outside=input.outsideCanvas(file).replaceAll('\\','/').toLowerCase()
  for(const f of remove){
   const ref=f.replaceAll('\\','/').split('/').slice(-3).join('/').toLowerCase()
   if(outside.includes(ref))throw Error('Periksa referensi aset di '+file)
  }
 }
}
for(const f of remove)if(keep.has(f))throw Error('Aset bersama')
console.log('Pilihan',key,'Layar',targets.length,'Berkas yang dilepas',Array.from(remove))
if(args.includes('--confirm')){
 if(input)input.saveScreens()
 else{
 const temp=file+'.select.tmp'
 writeFileSync(temp,JSON.stringify(m,null,2)+'\n',{flag:'wx'})
 renameSync(temp,file)
 }
 for(const f of remove)unlinkSync(f)
}