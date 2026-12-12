import {readFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
const {items}=JSON.parse(readFileSync(new URL('./catalog.json',import.meta.url),'utf8'))
const {values:v,positionals}=parseArgs({allowPositionals:true,options:Object.fromEntries(
 ['domain','module','group','standard','feature','id','compact','standards'].map(k=>[k,{type:['compact','standards'].includes(k)?'boolean':'string'}]))})
const lower=t=>t.toLowerCase().trim()
const same=(x,y)=>!y||lower(x||'')===lower(y)
function match(text,term){
 const q=lower(term)
 return q.length<=3?lower(text).split(/[^\p{L}\p{N}]+/u).includes(q):lower(text).includes(q)
}
const filtered=items.filter(i=>same(i.domain,v.domain)&&same(i.id,v.id)&&same(i.group,v.group)&&same(i.standard,v.standard)
 &&(!v.module||same(i.group,'Modul · '+v.module))
 &&[...positionals,v.feature].filter(Boolean).every(t=>match([i.id,i.domain,i.group,i.text].join(' '),t)))
const domains=new Set(filtered.map(i=>i.domain))
const rows=items.filter(i=>filtered.includes(i)||v.standards&&i.standard&&domains.has(i.domain))
let group=''
for(const i of rows){
 const prefix=i.domain+' / '+i.group
 if(v.compact&&prefix!==group){console.log(prefix);group=prefix}
 console.log(v.compact?i.id+' '+i.text:'- [ ] '+i.id+' '+prefix+' · '+i.text)
}
if(!rows.length){console.error('Tidak ada kecocokan. Perluas filter sebelum menyimpulkan cakupan.');process.exitCode=1}