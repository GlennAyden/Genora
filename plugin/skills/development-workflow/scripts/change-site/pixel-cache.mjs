import {readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const filename='live-pixels.json'

// Only the active, successful local preview can supply a trusted manifest digest.
// Keep image buffers out of the long-lived parent process and outside static exports.
export function pixelCache(out,previous,signature){
 let prior={}
 const current={}
 let hits=0,misses=0
 function load(path){
  const file=resolve(realpathSync(previous),path)
  if(realpathSync(file)!==file)throw Error('Unexpected cache path')
  return readFileSync(file)
 }
 if(previous&&signature)try{
  const data=load(filename)
  if(digest(data)===signature)prior=JSON.parse(data).entries||{}
 }catch{/* An incomplete previous preview is a cache miss. */}
 function reuse(key,save,calculate){
  const id=digest(JSON.stringify(key))
  const record=prior[id]
  if(record){
   let images
   try{
    images=Object.entries(record.files).map(([name,sha])=>{
     if(!/^assets\/[a-f0-9]{24}\.png$/.test(name))throw Error('Invalid asset')
     const bytes=load(name)
     if(digest(bytes)!==sha)throw Error('Changed asset')
     return bytes
    })
   }catch{images=null}
   if(images){
    for(const bytes of images)save(bytes)
    hits++;current[id]=record
    return record.metrics
   }
  }
  misses++
  const files={}
  const metrics=calculate(bytes=>{
   const name=save(bytes)
   files[name]=digest(bytes)
   return name
  })
  current[id]={metrics,files}
  return metrics
 }
 return {reuse,finish(){
  const bytes=JSON.stringify({entries:current,hits,misses})
  writeFileSync(join(out,filename),bytes,{flag:'wx'})
  return digest(bytes)
 }}
}
