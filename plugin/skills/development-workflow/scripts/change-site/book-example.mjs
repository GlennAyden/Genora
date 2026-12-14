// Assemble the documented example without copying any user's source or inventing test runs.
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync,existsSync,renameSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {projectDestination} from './project-destination.mjs'
import {init,project} from './project.mjs'
import {domains} from './document-sources.mjs'
const [file,path,...flags]=process.argv.slice(2)
if(!path||path.startsWith('-')||flags.length&&!(flags.length===2&&flags[0]==='--profile'&&['web','api'].includes(flags[1])))
 throw Error('Use node open.mjs example "<new-folder>" [--profile web|api]')
const web=flags[1]!=='api',dest=projectDestination(path)
if(existsSync(dest))throw Error('EEXIST: '+dest)
const example=readFileSync(file,'utf8').replace(/\r\n/g,'\n').split('## Variasi tanpa UI')[0]
const blocks=new Map()
for(const [,name,body] of example.matchAll(/^### (\w+)\.md\n([\s\S]*?)(?=^### |(?![\s\S]))/gm)){
 if(!domains.includes(name))continue
 const parts=[]
 for(const [,type,value] of body.matchAll(/~~~genora-(data|canvas)\n([\s\S]*?)\n~~~/g)){
  const obj=JSON.parse(value)
  if(!web&&name==='engineering'){
   delete obj.bindings
   for(const endpoint of obj.endpoints)delete endpoint.actionIds
  }
  parts.push('~~~genora-'+type+'\n'+JSON.stringify(obj,null,2)+'\n~~~')
 }
 if(parts.length)blocks.set(name,parts)
}
if(!domains.every(d=>blocks.has(d)))throw Error('Incomplete example. Check Studio Content references/Examples.md.')
const stage=mkdtempSync(join(dirname(dest),'.genora-example-'))
const room=join(stage,'.room')
const write=(name,body)=>writeFileSync(join(room,name),body+'\n',{flag:'wx'})
try{
 init(room,'Peminjaman buku · Simulasi',web?['web','api','database']:['api','database'],()=>{})
 for(const [name,parts] of blocks){
  if(!web&&name==='experience')continue
  const path=join(room,name+'.md')
  const header=readFileSync(path,'utf8').split('\n')[0]
  writeFileSync(path,[header,'Simulasi peminjaman buku. Lihat [perubahan](changes/CHG-001/01-proposal.md).',...parts].join('\n\n')+'\n')
 }
 if(web){
  const code=join(stage,'src/features/catalog')
  mkdirSync(code,{recursive:true})
  writeFileSync(join(code,'catalog.tsx'),'// Example only. No network request.\nexport function borrow(bookId: string) { return { bookId } }\n',{flag:'wx'})
 }
 mkdirSync(join(room,'changes/CHG-001'))
 const flow=lines=>'~~~mermaid\nflowchart TD\n'+lines+'\n~~~'
 write('changes/CHG-001/01-proposal.md','# Bukti peminjaman · Simulasi\n\n'+
  (web?'## Peta layar\n\n'+flow(' A[Katalog] --> B[Bukti pinjaman]')+'\n\n':'')+
  '## Proses backend\n\n'+flow(' A[ID buku] --> B{Tersedia?}\n B -->|Ya| C[Nomor pinjaman]\n B -->|Tidak| D[Konflik]')+
  '\n\n## Masalah dan tujuan\n\n[FEAT-001](../../product.md) memerlukan bukti bagi anggota. Periksa REQ-001 dan AC-001.\n\n## Analisis dampak\n\nAPI-001 dan DB-001. [Rencana](02-plan.md)')
 write('changes/CHG-001/02-plan.md','# Rencana pengerjaan\n\n'+flow(' A[TASK-001] --> B[TC-001]\n B --> C[Review]')+
  '\n\n## Rancangan solusi\n\nHubungkan [TASK-001](../../delivery.md) ke [API-001](../../engineering.md). Periksa AC-001 melalui TC-001.\n\n[Review](03-review.md)')
 write('changes/CHG-001/03-review.md','# Review perubahan\n\n## Implementasi\n\nSimulasi. Implementasi belum selesai.\n\n## Hasil pengujian\n\n[TC-001](../../validation.md) belum dijalankan.\n\n## Keputusan akhir\n\nBelum diputuskan.')
 project(room).render()
 if(existsSync(dest))throw Error('EEXIST: '+dest)
 renameSync(stage,dest)
 const target=join(dest,'.room')
 console.log(target)
 console.error('Simulation only. Open Features → FEAT-001 and Changes → CHG-001.\nnode open.mjs "'+target+'" --read-only --port 0')
}finally{if(existsSync(stage))rmSync(stage,{recursive:true,force:true,maxRetries:3})}
