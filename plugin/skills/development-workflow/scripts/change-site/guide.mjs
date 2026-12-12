import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
export const folder=existsSync(join(dir,'../../references/Guidelines/backend.md'))?resolve(dir,'../../references/Guidelines'):join(dir,'Guidelines')
const topics={
 product:['Product','P01 P02 P03'], 'ui-ux':['Experience','X04 X05 X06'],
 frontend:['Engineering','E08 X05 X06'],backend:['Engineering','E07 E09'],
 database:['Engineering','E10'],integration:['Engineering','E11 E08 E09 E10'],
 security:['Engineering','E12'],'code-quality':['Engineering','E13'],
 testing:['Validation','V18 V19 V20'],deployment:['Delivery','D14 D15 D16 D17'],
 operations:['Operations','O21 O22 O23']
}
export function guide(id){
 if(!Object.hasOwn(topics,id))throw Error('Topik tidak dikenal. Gunakan guide list.')
 const [domain,groups]=topics[id]
 const [title,...parts]=readFileSync(join(folder,id+'.md'),'utf8').trim().split(/^## /m)
 const sections=parts.map(p=>{const [heading,...lines]=p.trim().split(/\r?\n/);return {heading,body:lines.join('\n').trim()}})
 return {id,domain,groups,title:title.replace(/^# /,'').trim(),sections}
}
export function publishGuides(output){
 return Object.keys(topics).map(id=>{
  const {sections,...entry}=guide(id)
  writeFileSync(join(output,'assets','guide-'+id+'.json'),JSON.stringify(sections))
  return entry
 })
}
export function show([id='list',...words]){
 if(id==='list'){
  for(const [name,[domain,groups]] of Object.entries(topics))console.log(name+' · '+domain+' · '+groups)
  return
 }
 const item=guide(id),query=words.join(' ').trim().toLowerCase()
 const selected=item.sections.filter(s=>!query||s.heading.toLowerCase()===query)
 if(!selected.length)throw Error('Pilih bagian '+item.sections.map(s=>s.heading).join(', '))
 console.log('# '+item.title+' · '+item.groups)
 for(const s of selected)console.log('\n## '+s.heading+'\n'+s.body)
}
