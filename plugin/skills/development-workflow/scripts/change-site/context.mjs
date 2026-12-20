import {asEvidence} from './local-privacy.mjs'
import {measured,measurements,historyLimit} from './context-history.mjs'
import {strictJSON} from './strict-json.mjs'
import {realpathSync,createReadStream} from 'node:fs'
import {compactSummary,compactIndex} from './compact-context.mjs'
import {sectionDelta,dependencyState,dependencyNotice} from './context-delta.mjs'
import {veto} from './context-targets.mjs'
import {routeContext,words} from './context-route.mjs'
import {randomUUID} from 'node:crypto'
import {weeklyQuota} from './usage-model.mjs'
import {parseArgs} from 'node:util'

import {domains,read,local,tokens,hash,load,store,index,partition} from './context-lib.mjs'
const {values:v,positionals:[cmd,path,...args]}=parseArgs({allowPositionals:true,options:{
 ...Object.fromEntries(['focus','file','task','section','domain','screen','state','device','from','to','semantic','revision','baseline','direction','mode','depth','kind','budget','cursor','location','language','entity','in-product'].map(k=>[k,{type:'string'}])),
 peer:{type:'string'},'no-index':{type:'boolean'},impact:{type:'boolean'},product:{type:'string',multiple:true},offset:{type:'string'},'for-ai':{type:'boolean'},compact:{type:'boolean'},preview:{type:'boolean'},include:{type:'string',multiple:true,default:[]},delta:{type:'boolean'},remember:{type:'boolean'},full:{type:'boolean'}
}})
if(v.focus!==undefined&&(cmd!=='handoff'||!v.focus.trim()||v.section))throw Error('Use handoff --focus <ID> without --section.')
if(v.preview&&(cmd!=='route'||v.remember))throw Error('Use --preview on route without --remember.')
if(v.compact&&!(['index','search'].includes(cmd)||cmd==='studio'&&['project','packages','resume'].includes(args[0])))throw Error('Use --compact with index, search or studio project, packages, resume.')
if(v.file&&!['index','search'].includes(cmd))throw Error('Use --file with index or search.')
const root=realpathSync(path||'.'), task=v.task||(cmd==='studio'&&args[0]==='resume'&&args[1])||'default',key='task-'+hash(task)
const cache=load(root,key)||{task,files:[]}
const date=new Date().toISOString()
const output=x=>{
 if(v['for-ai'])return console.log(JSON.stringify(asEvidence(cmd,['handoff','read','log'].includes(cmd)?args[0]:'project',x)))
 console.log(typeof x==='string'?x:JSON.stringify(x))
}
const record=o=>store(root,key,{...cache,...o,date},cache)
function remember(kind,selected,data={}){
 const row={kind,selected,at:date,total:data.total??null}
 record({...data,contextId:randomUUID(),measurements:measured(cache,row)})
}
const changed=(f,old)=>!old||f.sha!==old.sha
const route=[
 [/login|auth|payment|pembayaran|subscription|izin|akses|billing|security|privasi|migrasi/,domains],
 [/bug|error|insiden/,['Engineering','Operations','Validation']],
 [/api|data|backend|integrasi/,['Product','Engineering','Validation']],
 [/deploy|rilis|operasi/,['Delivery','Operations','Validation']],
 [/ui|frontend|tampilan|sidebar|desain|halaman|layout|warna/,['Product','Experience','Engineering','Validation']]
]
async function select(){
 const query=args.join(' ').trim()
 let chosen=v.domain?v.domain.split(',').map(x=>domains.find(d=>d.toLowerCase()===x.trim().toLowerCase())):route.filter(([r])=>r.test(query.toLowerCase())).flatMap(x=>x[1])
 if(chosen.includes(undefined))throw Error('Domain tidak dikenal')
 if(!chosen.length||v.full)chosen=domains
 const files=index(root),all=new Map(files.map(f=>[f.name,f]))
 const prior=new Map(cache.files.map(f=>[f.name,f]))
 for(const name of v.include){
 if(!all.has(name)){
 const abs=local(root,name)
 if(!/\.(md|[cm]?[jt]sx?|py|sql|java|go|rs|cs|php|svelte|vue|css|html)$/i.test(name))throw Error('Pilih kode atau Markdown')
 const body=read(abs),f={name,body,domain:'Kode',sha:hash(body),parts:[{title:'Kode',line:1,text:body,sha:hash(body)}]}
 files.push(f);all.set(name,f)
 }
 }
 const {selected:selection,unknown,exact,whole,targets}=routeContext(files,{query,chosen,explicit:!!v.domain,include:v.include,full:v.full})
 const rows=[],stats=[],missing=[...prior.keys()].filter(k=>!all.has(k))
 const resolved=targets.length&&![...unknown].some(x=>x.startsWith('ID '))&&exact&&!v.domain&&!v.include.length&&!whole
 const signature=hash(JSON.stringify(['sections-v2',resolved?[...targets].sort():[query,chosen],!!v.domain,v.include,!!v.full]))
 const delta=!!v.delta&&cache.signature===signature
 const dependencies=v.delta||v.remember?await dependencyState(root,selection,files):undefined
 const reason=v.delta&&!delta?(cache.signature?'Pilihan atau format cache berubah. Baca ulang konteks terpilih.':'Belum ada pembanding untuk tugas ini. Baca pilihan awal.'):undefined
 const outside=[]
 let changes=0
 for(const f of files){
  const prev=prior.get(f.name),parts=selection.get(f.name)
  const {state,emit,removed,moved,reason:repeat}=sectionDelta(parts,prev,delta)
  if(repeat&&(parts.length||prev?.parts?.length))rows.push('CEK ULANG · '+f.name+' · '+repeat)
  if(removed.length)rows.push('CEK ULANG · bagian hilang dari pilihan '+f.name+' · baris lama '+removed.join(', '))
  if(moved.length)rows.push('Urutan berubah · '+f.name+' · '+moved.map(([a,b])=>a+' → '+b).join(', '))
  if(delta&&changed(f,prev)&&!emit.length&&!removed.length)outside.push(f.name)
  changes+=emit.length+removed.length
  const block=emit.map(p=>delta&&p.item?p.kind+' · '+JSON.stringify(p.item):p.text).join('\n')
  if(block)rows.push('## '+f.name+'\n'+block)
  stats.push({name:f.name,sha:f.sha,...state,total:tokens(f.body),selected:tokens(block),changed:changed(f,prev),used:!!block,reused:delta&&!!parts.length&&!block})
 }
 if(reason)rows.push(reason)
 if(delta){
  if(!changes&&!missing.length)rows.push('Tidak ada perubahan pada pilihan.')
  if(outside.length)rows.push('Perubahan di luar bagian terpilih · '+outside.join(', '))
  rows.push(dependencyNotice(cache.dependencies,dependencies))
 }
 if(missing.length)rows.push('Berkas hilang dari indeks: '+missing.join(', '))
 if(unknown.size)rows.push('Rujukan belum diperiksa: '+[...unknown].join(', '))
 if(!changes&&!delta&&!unknown.size)rows.push('Tidak ada sumber cocok. Periksa folder dan cakupan.')
 if(exact)rows.sort((a,b)=>Number(b.includes('"id":'+JSON.stringify(exact)))-Number(a.includes('"id":'+JSON.stringify(exact))))
 const text=rows.join('\n'),selected=tokens(text),total=stats.reduce((n,f)=>n+f.total,0)
 if(v.preview)return output({task,selected,total,delta,reason,outside,coverage:dependencies?.coverage,files:stats.filter(f=>f.used||f.reused).map(({name,selected,total,reused})=>({name,selected,total,reused})),
  unresolved:[...unknown,...missing],expand:'Repeat without --preview to read the selection. Use --full for all indexed sources.'})
 if(v.remember)remember(delta?'delta':cache.signature?'reread':'initial',selected,{contextAt:date,signature,dependencies,files:stats,selected,total,unresolved:unknown.size+missing.length,delta:!!delta,scope:[...new Set(chosen)]})
 output(text)
 if(!whole)console.error('Pilihan terarah · '+(exact?'content lookup "<folder>" '+exact+' untuk relasi · ':'')+'--include <file.md> untuk sumber utuh · --full untuk seluruh cakupan dan risiko lintas dokumen')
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
 let first,last,startOrdinal,prev=-1
 const weekly=[]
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
 const q=[p.rate_limits?.primary,p.rate_limits?.secondary].find(x=>x?.window_minutes===10080)
 if(q)weekly.push({ordinal:e.ordinal,reset:q.resets_at,value:q.used_percent})
 }
 if(!first||first===last)throw Error('Perlu dua snapshot dalam rentang')
 if(prev!==to||startOrdinal!==from)throw Error('Batas harus tepat di ordinal token_count')
 const quota=weeklyQuota(weekly,from,to)
 const actual={from,to,importedAt:date,contextId:cache.contextId||null,input:last.input_tokens-first.input_tokens,cached:last.cached_input_tokens-first.cached_input_tokens,output:last.output_tokens-first.output_tokens,quota}
 if(actual.cached>actual.input)throw Error('Cache melampaui input')
 record({actual});output(actual)
}
if(cmd!=='code'&&(v.baseline!==undefined||v.peer!==undefined||v.cursor!==undefined||v.location||v.language||v.entity||v['in-product']||v['no-index']||v.budget||v.impact||v.product||v.offset||v.direction||v.mode||v.depth||v.kind))throw Error('Use product or offset with context code.')
if(cmd==='code'){
 const {codeCommand}=await import('./code-command.mjs')
 output(codeCommand(root,args.join(' '),v))
}else if(cmd==='usage')await usage()
else if(cmd==='route')await select()
else if(cmd==='history')output({task,limit:historyLimit,measurements:measurements(cache)})
else if(cmd==='index'||cmd==='search'){
 const q=words(args.join(' ')),rows=[]
 let vec
 if(v.semantic)vec=strictJSON(read(local(root,v.semantic)),v.semantic)
 const files=index(root).filter(f=>!v.file||f.name===v.file)
 if(v.file&&!files.length)throw Error('Unknown indexed file: '+v.file)
 for(const f of files)for(const p of f.parts){
 const k=f.name+':'+p.line,terms=new Set(words(f.name+' '+p.text))
 let score=q.filter(t=>terms.has(t)).length
 const a=vec?.query,b=vec?.sections?.[p.sha]
 if(a&&b&&a.length===b.length&&a.length)score+=a.reduce((n,t,i)=>n+t*b[i],0)/(Math.hypot(...a)*Math.hypot(...b)||1)
 if(cmd==='index'||score>0)rows.push({source:k,id:f.id,domain:f.domain,title:p.title,tokens:tokens(p.text),hash:p.sha,score})
 }
 rows.sort((a,b)=>b.score-a.score)
 if(v.compact)output(compactIndex(rows,cmd))
 else for(const row of rows)output(row)
}
else if(['read','handoff'].includes(cmd)){
 const text=read(local(root,args[0]))
 const parts=partition(text),target=v.section?.toLowerCase()
 if(cmd==='read'&&!target)output(text)
 else{
 let found=parts.filter(p=>target?p.title.toLowerCase()===target:/status|keputusan|bukti|validasi|berikut|next|blocker|risiko|task|test|tugas|hasil|kendala|decision|approval|persetujuan|kriteria|acceptance|implementasi|rancangan solusi|solution design|implementation|batasan|constraint|risk|release|rilis|evidence|validation|requirement/i.test(p.title)
  ||veto.test(p.text))
 if(v.focus){
  const id=v.focus.trim().toLowerCase()
  const hits=parts.filter(p=>p.text.toLowerCase().match(/[\p{L}\d_-]+(?:\.[\p{L}\d_-]+)*/gu)?.includes(id))
  if(!hits.length)throw Error('ID tidak ditemukan · '+v.focus+' · '+args[0]+'. Gunakan index atau read.')
  found=parts.filter(p=>hits.includes(p)||veto.test(p.text)||/keputusan akhir|release decision|persetujuan rilis/i.test(p.title))
 }
 const partial=!target&&found.length&&found.length<parts.length
 if(target&&found.length!==1)throw Error('Judul tidak ditemukan atau ambigu. Gunakan index.')
 if(!found.length)found=parts
 const selected=new Set(found)
 for(const hit of found){
 const level=hit.text.match(/^#+/)?.[0].length||1
 for(let i=parts.indexOf(hit)+1;i<parts.length&&(parts[i].text.match(/^#+/)?.[0].length||1)>level;i++)selected.add(parts[i])
 }
 const missing=partial?parts.filter(p=>!selected.has(p)):[]
 const notice=missing.length?'Handoff parsial · --section atau read · '+args[0]+' · '+(v.focus?missing.length+' bagian di luar fokus':missing.map(p=>p.title+' @'+p.line).join(', ')):''
 if(notice)console.error(notice)
 output([...parts.filter(p=>selected.has(p)).map(p=>v.focus?args[0]+':'+p.line+'\n'+p.text:p.text),...notice?[notice]:[]].join('\n'))
 }
}
else if(cmd==='studio'){
 const {project}=await import('./project.mjs')
 const input=project(root),m=input.render()
 const {inventory}=await import('./inventory.mjs')
 const {derive}=await import('./derive.mjs')
 const inv=inventory(input,m)
 const summary=['project','packages','resume'].includes(args[0])
 const {changes,delta}=summary?(await import('./content-index.mjs')).inspectDelta(root,inv):{changes:[]}
 derive(m,inv,changes)
 if(summary){
  if(v.screen||args.length>(args[0]==='project'?1:2))throw Error('studio <folder> project | packages [change ID] | resume ID [--revision ID]')
  const {projectSummary}=await import('./project-summary.mjs')
  if(args[0]==='resume'&&!args[1])throw Error('resume <task, package or event ID> [--revision ID]')
  const referenceIssues=v.compact?new Map():undefined
  const result=projectSummary(input,m,inv,args[0],args[1],delta,{previousRevision:v.revision,referenceIssues})
  const summaryData=v.compact?compactSummary(result,args[0],referenceIssues,inv.integrity):result
  if(v.remember&&args[0]==='resume')remember('resume',tokens(JSON.stringify(summaryData)))
  output(summaryData)
 }else{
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
  const approved=rows.filter(x=>x.designStatus==='Approved')
  if(approved.length)info.designs=approved.map(x=>{
   const match=y=>y.screenIds?.includes(x.id)||y.featureIds?.some(k=>x.featureIds?.includes(k))
   return {id:x.id,name:x.name,platformId:x.platformId,route:x.route,featureIds:x.featureIds,componentIds:x.componentIds,approval:x.approval,
     prototypeState:x.prototypeState,prototypeReason:x.prototypeReason,codePrototype:x.codePrototype,
    views:x.views?.filter(t=>t.design).map(({id,device,state,orientation,theme,design,designRevision})=>({id,device,state,orientation,theme,design,designRevision})),
    source:x.source,implementations:m.implementations?.filter(match).map(({id,source})=>({id,source})),
    tasks:m.tasks?.filter(t=>match(t)&&(!t.platformId||t.platformId===x.platformId)).map(({id,name,status})=>({id,name,status}))}
  })
  if(m.schemaVersion)Object.assign(info,{endpoints:(m.endpoints||[]).filter(e=>!v.screen||e.actionIds?.some(id=>rows[0]?.actions?.some(a=>a.id===id))||e.featureIds?.some(id=>rows[0]?.featureIds?.includes(id))),bindings:(m.bindings||[]).filter(b=>!v.screen||b.screenId===v.screen)})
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
else throw Error('index | route | read | search | handoff | studio | log | history | usage')
