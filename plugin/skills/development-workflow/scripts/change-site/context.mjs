import {readFileSync,realpathSync,existsSync,createReadStream} from 'node:fs'
import {join,dirname,relative,resolve} from 'node:path'
import {parseArgs} from 'node:util'

import {fileURLToPath} from 'node:url'
import {domains,read,local,tokens,hash,load,store,index,partition} from './context-lib.mjs'
const {values:v,positionals:[cmd,path,...args]}=parseArgs({allowPositionals:true,options:{
 ...Object.fromEntries(['task','section','domain','screen','state','device','from','to','semantic'].map(k=>[k,{type:'string'}])),
 include:{type:'string',multiple:true,default:[]},delta:{type:'boolean'},remember:{type:'boolean'},full:{type:'boolean'}
}})
const root=realpathSync(path||'.'), task=v.task||'default',key='task-'+hash(task)
const cache=load(root,key)||{task,files:[]}
const date=new Date().toISOString()
const output=x=>console.log(typeof x==='string'?x:JSON.stringify(x))
const record=o=>store(root,key,{...cache,...o,date})
const words=x=>x.toLowerCase().match(/[\p{L}\d_-]+/gu)||[]
const compact=x=>JSON.stringify(x)
const changed=(f,old)=>!old||f.sha!==old.sha
const manual=dirname(fileURLToPath(import.meta.url))
const route=[
 [/login|auth|payment|pembayaran|subscription|izin|akses|billing|security|privasi|migrasi/,domains],
 [/bug|error|insiden/,['Engineering','Operations','Validation']],
 [/api|data|backend|integrasi/,['Product','Engineering','Validation']],
 [/deploy|rilis|operasi/,['Delivery','Operations','Validation']],
 [/ui|frontend|tampilan|sidebar|desain|halaman|layout|warna/,['Product','Experience','Engineering','Validation']]
]
function select(){
 const query=args.join(' ').toLowerCase(),terms=words(query)
 let chosen=v.domain?v.domain.split(',').map(x=>domains.find(d=>d.toLowerCase()===x.trim().toLowerCase())):route.filter(([r])=>r.test(query)).flatMap(x=>x[1])
 if(chosen.includes(undefined))throw Error('Domain tidak dikenal')
 if(!chosen.length||v.full)chosen=domains
 const files=index(root),all=new Map(files.map(f=>[f.name,f]))
 const pending=[],unknown=new Set(),picked=new Set(),prior=new Map(cache.files.map(f=>[f.name,f]))
 function pick(f,p){if(!picked.has(p)){picked.add(p);pending.push([f,p])}}
 for(const name of v.include){
 if(!all.has(name)){
 const abs=local(root,name)
 if(!/\.(md|[cm]?[jt]sx?|py|sql|java|go|rs|cs|php|svelte|vue|css|html)$/i.test(name))throw Error('Pilih kode atau Markdown')
 const body=read(abs),f={name,body,domain:'Kode',sha:hash(body),parts:[{title:'Kode',line:1,text:body,sha:hash(body)}]}
 files.push(f);all.set(name,f)
 }
 const f=all.get(name);for(const p of f.parts)pick(f,p)
 }
 const matches=x=>terms.some(t=>words(x).includes(t))
 const guard=/\b(REQ[-_]|AC[-_]|kontrak|kriteria|izin|akses|keamanan|risiko|acceptance|constraint|batasan|security|privacy|otorisasi|api|schema|validasi|dependencies|prasyarat|rollback|bukti|evidence|gagal|failed)/i
 for(const f of files){
 if(f.domain!=='Lainnya'&&!chosen.includes(f.domain)&&!matches(f.body)&&!guard.test(f.body))continue
 const relevant=f.parts.filter(p=>matches(p.text)||guard.test(p.text))
 for(const p of f.parts)if(v.full||!terms.length||!relevant.length||relevant.includes(p)||/^(INDEX|AGENTS)\.md$/i.test(f.name))pick(f,p)
 }
 const refs=new Map()
 for(const f of files)for(const p of f.parts)for(const id of p.text.match(/\b(?:REQ|AC|TASK|ADR|SCREEN)[-_][\w-]+/gi)||[]){
 const k=id.toLowerCase();if(!refs.has(k))refs.set(k,[]);refs.get(k).push([f,p])
 }
 for(let n=0;n<pending.length;n++){
 const [f,p]=pending[n]
 for(const id of p.text.match(/\b(?:REQ|AC|TASK|ADR|SCREEN)[-_][\w-]+/gi)||[])for(const item of refs.get(id.toLowerCase())||[])pick(...item)
 for(const match of p.text.matchAll(/\]\(<?([^#<>\n)]+\.md)(?:#[^)>]*)?>?\)/gi)){
 let target
 try{target=relative(root,resolve(root,dirname(f.name),decodeURIComponent(match[1]))).replaceAll('\\','/')}catch{unknown.add('Tautan tidak valid');continue}
 const dep=all.get(target)
 if(dep)for(const part of dep.parts)pick(dep,part)
 else unknown.add(match[1])
 }
 }
 const rows=[],stats=[],missing=[...prior.keys()].filter(k=>!all.has(k))
 const signature=hash(JSON.stringify([query,chosen,v.include,!!v.full]))
 const delta=v.delta&&cache.signature===signature
 for(const f of files){
 const prev=prior.get(f.name),parts=f.parts.filter(p=>picked.has(p))
 const prevKeys=new Set(prev?.parts||[])
 const ids=parts.map(p=>p.sha)
 const emit=parts.filter(p=>!delta||!prevKeys.has(p.sha))
 const removed=delta&&[...prevKeys].some(k=>!ids.includes(k))
 if(removed)rows.push('CEK ULANG · bagian berubah atau hilang di '+f.name)
 const block=(removed?parts:emit).map(p=>p.text).join('\n')
 if(block)rows.push('## '+f.name+'\n'+block)
 stats.push({name:f.name,sha:f.sha,parts:ids,total:tokens(f.body),selected:tokens(block),changed:changed(f,prev),used:!!block,reused:!!delta&&!!parts.length&&!block})
 }
 if(missing.length)rows.push('Berkas hilang dari indeks: '+missing.join(', '))
 if(unknown.size)rows.push('Rujukan belum diperiksa: '+[...unknown].join(', '))
 if(!rows.length)rows.push(delta?'Tidak ada perubahan pada pilihan.':'Tidak ada sumber cocok. Periksa folder dan cakupan.')
 const text=rows.join('\n'),selected=tokens(text),total=stats.reduce((n,f)=>n+f.total,0)
 if(v.remember)record({signature,files:stats,selected,total,unresolved:unknown.size+missing.length,delta:!!delta,scope:[...new Set(chosen)]})
 output(text)
 console.error('o200k_base · '+selected+' token keluaran / '+total+' token sumber · '+stats.filter(f=>f.used).length+' berkas terpilih · '+unknown.size+' rujukan belum diperiksa')
}
async function* records(file){
 let tail=''
 for await(const chunk of createReadStream(file,{encoding:'utf8'})){
 const lines=(tail+chunk).split('\n')
 tail=lines.pop()
 yield* lines
 }
 if(tail)yield tail
}
async function usage(){
 const from=Number(v.from),to=Number(v.to)
 if(!v.task||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||!args[0])throw Error('Butuh task, log eksplisit dan rentang ordinal')
 let first,last,quota,reset,initial,startOrdinal,prev=-1
 for await(const line of records(args[0])){
 if(!/"type"\s*:\s*"token_count"/.test(line))continue
 const no=Number(line.match(/"ordinal"\s*:\s*(\d+)/)?.[1])
 if(!Number.isSafeInteger(no)||no<from||no>to)continue
 let e
 try{e=JSON.parse(line)}catch{throw Error('Catatan token tidak valid pada ordinal '+no)}
 const p=e.payload,u=p?.info?.total_token_usage
 if(!Number.isInteger(e.ordinal)||e.ordinal<from||e.ordinal>to||p?.type!=='token_count'||!u)continue
 if(e.ordinal<=prev)throw Error('Urutan tidak valid')
 prev=e.ordinal
 for(const k of ['input_tokens','cached_input_tokens','output_tokens'])if(!Number.isSafeInteger(u[k])||u[k]<0||last&&u[k]<last[k])throw Error('Penghitung tidak valid atau reset')
 startOrdinal??=e.ordinal;first??=u;last=u
 for(const q of [p.rate_limits?.primary,p.rate_limits?.secondary])if(q?.window_minutes===10080&&Number.isFinite(q.used_percent)){
 if(reset!==q.resets_at){reset=q.resets_at;initial=q.used_percent}
 quota={start:initial,end:q.used_percent,reset}
 }
 }
 if(!first||first===last)throw Error('Perlu dua snapshot dalam rentang')
 if(prev!==to||startOrdinal!==from)throw Error('Batas harus tepat di ordinal token_count')
 const actual={from,to,input:last.input_tokens-first.input_tokens,cached:last.cached_input_tokens-first.cached_input_tokens,output:last.output_tokens-first.output_tokens,quota}
 if(actual.cached>actual.input)throw Error('Cache melampaui input')
 record({actual});output(actual)
}
if(cmd==='usage')await usage()
else if(cmd==='route')select()
else if(cmd==='index'||cmd==='search'){
 const q=words(args.join(' ')),rows=[]
 let vec
 if(v.semantic)vec=JSON.parse(read(local(root,v.semantic)))
 for(const f of index(root))for(const p of f.parts){
 const k=f.name+':'+p.line,terms=new Set(words(f.name+' '+p.text))
 let score=q.filter(t=>terms.has(t)).length
 const a=vec?.query,b=vec?.sections?.[p.sha]
 if(a&&b&&a.length===b.length&&a.length)score+=a.reduce((n,t,i)=>n+t*b[i],0)/(Math.hypot(...a)*Math.hypot(...b)||1)
 if(cmd==='index'||score>0)rows.push({source:k,title:p.title,tokens:tokens(p.text),hash:p.sha,score})
 }
 for(const row of rows.sort((a,b)=>b.score-a.score))output(row)
}
else if(['read','handoff'].includes(cmd)){
 const text=read(local(root,args[0]))
 const parts=partition(text),target=v.section?.toLowerCase()
 if(cmd==='read'&&!target)output(text)
 else{
 let found=parts.filter(p=>target?p.title.toLowerCase()===target:/status|keputusan|bukti|validasi|berikut|next|blocker|risiko|task|test|tugas|hasil|kendala/i.test(p.title))
 if(target&&found.length!==1)throw Error('Judul tidak ditemukan atau ambigu. Gunakan index.')
 if(!found.length)found=parts
 const selected=new Set(found)
 for(const hit of found){
 const level=hit.text.match(/^#+/)?.[0].length||1
 for(let i=parts.indexOf(hit)+1;i<parts.length&&(parts[i].text.match(/^#+/)?.[0].length||1)>level;i++)selected.add(parts[i])
 }
 output(parts.filter(p=>selected.has(p)).map(p=>p.text).join('\n'))
 }
}
else if(cmd==='studio'){
 const {project}=await import('./project.mjs')
 const m=project(root).render()
 let rows=m.screens
 if(v.screen)rows=rows.filter(x=>x.id===v.screen)
 if(!rows.length&&(v.screen||args[0]!=='handoff')&&args[0]!=='changes'&&args[0]!=='overview')throw Error('Layar tidak ditemukan')
 if(args[0]==='flow'){
 const seen=new Set(rows.map(x=>x.id))
 for(let i=0;i<rows.length;i++)for(const a of rows[i].actions||[])if(!seen.has(a.to)){const next=m.screens.find(x=>x.id===a.to);if(!next)throw Error('Target hilang');seen.add(a.to);rows.push(next)}
 }
 if(args[0]==='handoff'){
  const {handoff}=await import('./handoff.mjs')
  const info=handoff(m,rows)
  if(args[1]){
   if(!Object.hasOwn(info.readiness,args[1]))throw Error('Pilih persistence, quality, release atau recovery')
   output(info.readiness[args[1]])
  }else output(info)
 }
 else if(args[0]==='changes')output(m.history||[])
 else if(args[0]==='overview'||args[0]==='flow')output(rows.map(({id,name,route,parent,roles,actions,status})=>({id,name,route,parent,roles,actions,status})))
 else for(const x of rows){
 const views=(x.views||[]).filter(t=>(!v.state||v.state===t.state)&&(!v.device||v.device===t.device))
 if(!views.length&&(v.state||v.device))throw Error('Kondisi tidak tersedia')
 output({...x,views})
 }
}
else if(cmd==='log'){
 const lines=read(local(root,args[0])).split(/\r?\n/),errors=new Map()
 lines.forEach((x,i)=>{if(/error|fail|exception|fatal|panic|assert|✗|×|gagal|traceback/i.test(x)){
 if(!errors.has(x))errors.set(x,[]);errors.get(x).push(i+1)
 }})
 output({lines:lines.length,patterns:errors.size,notice:'Indeks indikatif. Periksa status proses dan bukti lengkap.'})
 for(const [text,lines] of errors)output({lines,text:text.slice(0,280)})
 if(v.from||v.to)output(lines.slice(Number(v.from||1)-1,Number(v.to||lines.length)).join('\n'))
}
else throw Error('index | route | read | search | handoff | studio | log | usage')