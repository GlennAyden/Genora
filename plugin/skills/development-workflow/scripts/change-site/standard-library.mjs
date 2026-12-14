import {policy} from './standard-process.mjs'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
const source=resolve(dir,'../../../../standards')
const root=existsSync(source)?source:join(dir,'standards')
const schema=JSON.parse(readFileSync(join(dir,'schema.json'),'utf8'))
const config=policy(schema)
const platformFiles={'05':'platform-views.md','07':'platform-code.md'}
export function platformGuide(topic){
 if(!topic.platformGuide)throw Error('Platform guidance is available for topics 05 and 07')
 return readFileSync(join(root,topic.key,platformFiles[topic.id]),'utf8').trim()
}
export function standards(){
 return readdirSync(root).filter(k=>/^\d\d-[a-z-]+$/.test(k)).sort().map(key=>{
  const [title,...lines]=readFileSync(join(root,key,'standard.md'),'utf8').trim().split(/\r?\n/)
  const id=key.slice(0,2)
  const values=Object.fromEntries(Object.entries(config.sections).filter(([,owner])=>id===owner).map(([k])=>[k,config[k]]))
  const detail=join(root,key,'architecture.md')
  const sections=existsSync(detail)?readFileSync(detail,'utf8').trim().split(/\r?\n## /).slice(1).map(part=>{
   const [label,...text]=part.split(/\r?\n/)
   return {label,text:text.join('\n').trim().replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')}
  }):undefined
  const platformGuide=platformFiles[id]&&existsSync(join(root,key,platformFiles[id]))?'assets/standard-'+id+'-platform.json':undefined
  return {id,key,values,sections,platformGuide,title:title.replace(/^# /,''),body:lines.join('\n').trim()}
 })
}
export function showStandard(id,platform=false){
 const list=standards()
 if(platform&&id==='list')throw Error('Specify 05 or 07 for --platform')
 if(id==='list'){for(const x of list)console.log(x.key+' · '+x.title);return}
 const s=list.find(x=>[x.id,x.key,x.key.slice(3)].includes(id))
 if(!s)throw Error('Pilih nomor atau topik dari standard list')
 if(platform){console.log(platformGuide(s));return}
 console.log('# '+s.title+'\n\n'+s.body)
 for(const section of s.sections||[])console.log('\n## '+section.label+'\n'+section.text)
 for(const [key,value] of Object.entries(s.values))console.log(key+' '+JSON.stringify(value))

}
