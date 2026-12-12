import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs'
import {join,relative,dirname,isAbsolute,resolve,basename} from 'node:path'
import {build} from 'esbuild'
import {publishGuides} from './guide.mjs'
import {PNG} from 'pngjs'
import pixelmatch from 'pixelmatch'
import {createHash} from 'node:crypto'
export const hash=b=>createHash('sha256').update(b).digest('hex')
export function local(root,file){
 const path=realpathSync(resolve(root,file)),r=relative(root,path)
 if(r.startsWith('..')||isAbsolute(r))throw Error('Di luar sumber: '+file)
 return path
}
export async function studio(file,out,docs,dir,review,usage,m,source){
 const root=file?dirname(realpathSync(file)):source||dir
 m.title||=review.title
 m.review=review;m.usage=usage;m.guides=publishGuides(out)
 if(!Array.isArray(m.screens))throw Error('Daftar layar tidak valid')
 const ids=new Set()
 for(const a of m.screens){
  if(!/^[\w-]+$/.test(a.id||'')||ids.has(a.id)||!a.name)throw Error('ID layar tidak sah atau duplikat '+a.id)
  ids.add(a.id)
 }
 function save(data,ext='png'){
  const url='assets/'+hash(data).slice(0,24)+'.'+ext
  if(!existsSync(join(out,url)))writeFileSync(join(out,url),data,{flag:'wx'})
  return url
 }
 function picture(src){
  if(!src)return
  const ext=/\.(png|webp|jpg|jpeg)$/i.exec(src)?.[1]
  if(!ext)throw Error('Format gambar '+src)
  return save(readFileSync(local(root,src)),ext)
 }
 for(const a of m.screens){
  for(const target of [a.parent,...(a.actions||[]).map(x=>x.to)].filter(x=>x!==undefined))
   if(!ids.has(target))throw Error('Target tidak ada '+target)
  for(const x of a.actions||[])if(!x.to||!x.label)throw Error('Aksi tidak lengkap')
  if(a.status==='Done'&&!a.evidence)throw Error('Bukti diperlukan untuk '+a.id)
  for(const v of a.views||[]){
   delete v.crop;delete v.region;delete v.exact;delete v.diff;delete v.delta;delete v.warning;delete v.size
   if(v.design?.endsWith('.png')&&v.actual?.endsWith('.png')){
    const [p,q]=[v.design,v.actual].map(f=>PNG.sync.read(readFileSync(local(root,f))))
    const {width,height}=p
    if(width===q.width&&height===q.height){
      const diff=new PNG({width,height})
      v.exact=0
      let l=width,t=height,r=0,b=0
      for(let i=0;i<p.data.length;i+=4)if(p.data.readUInt32LE(i)!==q.data.readUInt32LE(i)){
        v.exact++;const x=i/4%width,y=Math.floor(i/4/width)
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
      }
      if(v.exact){
        const x=Math.max(0,l-16),y=Math.max(0,t-16),w=Math.min(width,r+17)-x,h=Math.min(height,b+17)-y
        v.region={x,y,w,h}
        if(w*h<width*height*.85){
          const crop=new PNG({width:w,height:h})
          PNG.bitblt(q,crop,x,y,w,h,0,0)
          v.crop=save(PNG.sync.write(crop))
        }
      }
      v.delta=pixelmatch(p.data,q.data,diff.data,width,height,{threshold:.1})
      v.diff=save(PNG.sync.write(diff));v.size=width+' × '+height
    }else v.warning='Dimensi PNG berbeda'
   }
   for(const key of ['design','actual','before'])v[key]=picture(v[key])
  }
  for(const v of a.options||[]){v.image=picture(v.image);for(const t of v.views||[])t.design=picture(t.design)}
 }
 for(const x of m.components||[])x.image=picture(x.image)
 m.docs=docs.map(({title,url,label,body,file})=>({title,url,label,change:relative(source,file).replaceAll('\\','/').startsWith('changes/')||url.startsWith('change-'),file:basename(file),hash:hash(body)}))
 m.drift=Object.entries(m.baseline||{}).filter(([key,val])=>hash(readFileSync(local(root,key)))!==val).map(([key])=>key)
 if(!existsSync(join(out,'assets/studio.js')))await build({entryPoints:[join(dir,'studio.jsx')],bundle:true,minify:true,format:'esm',splitting:true,outdir:join(out,'assets'),chunkNames:'canvas-[hash]',define:{'process.env.NODE_ENV':'"production"'}})
 writeFileSync(join(out,'studio.html'),`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genora · Studio</title><link rel="stylesheet" href="assets/studio.css"><link rel="stylesheet" href="assets/theme.css"><script src="assets/theme.js"></script><div id="root"></div><script id="data" type="application/json">${JSON.stringify(m).replaceAll('<','\\u003c')}</script><script type="module" src="assets/studio.js"></script></html>`)
}
