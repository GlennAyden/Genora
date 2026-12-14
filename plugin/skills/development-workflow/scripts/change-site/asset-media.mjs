import {lstatSync,readFileSync,realpathSync} from 'node:fs'
import {resolve,extname} from 'node:path'

// Only explicitly opted-in resources can add bytes to the static site.
// Scanning a directory, a shared hash or a registry link never authorizes export.
export function prepareMedia(m,root,save,hash){
 const allowed=new Set((m.resources?.entries||[]).filter(x=>x.preview===true).map(x=>x.path))
 const base=realpathSync(root)
 let remaining=128*1024*1024
 for(const asset of m.content.assets){
  delete asset.media
  delete asset.previewNote
  const {path}=asset
  if(!allowed.has(path)||asset.missing)continue
  const ext=extname(path).slice(1).toLowerCase()
  asset.previewNote='Unavailable for static preview'
  if(!/^assets\//.test(path)||path.split('/').some(s=>!s||/^(?:\.|credentials$|secrets$|node_modules$)|[\\:]/i.test(s)))continue
  if(!/^(?:png|jpe?g|webp|gif|avif|ico|svg|woff2?|ttf|otf|mp4|webm|mp3|ogg|flac|wav|m4a|aac)$/.test(ext))continue
  try{
   const file=resolve(base,path),stat=lstatSync(file)
   if(!stat.isFile()||stat.nlink!==1||realpathSync(file)!==file)continue
   if(stat.size>Math.min(remaining,ext==='svg'?262144:32*1024*1024)){
    asset.previewNote='Preview size limit reached'
    continue
   }
   const data=readFileSync(file)
   if(hash(data)!==asset.hash){asset.previewNote='Source changed since indexing';continue}
   // SVG stays in image context only. Never create a navigable SVG document.
   asset.media=ext==='svg'?'data:image/svg+xml;base64,'+data.toString('base64'):save(data,ext)
   remaining-=data.length
   delete asset.previewNote
  }catch{asset.previewNote='Cannot read this preview'}
 }
}
