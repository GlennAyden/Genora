import {basename,relative,dirname} from 'node:path'
import {regressionPlan} from './regression-plan.mjs'
import {prioritize} from './testing-model.mjs'
import {changeScope} from './change-scope.mjs'
import {plain} from './document-pages.mjs'

const clean=value=>typeof value==='string'?value.trim():''
const fileName=page=>basename(page.file,'.md')
const generic=/^(?:\d+\s*[-.]\s*)?(proposal|plan|review|brief|rencana|usulan|ulasan|ringkasan perubahan|catatan perubahan)$/i
const byFile={proposal:'proposal',brief:'proposal',requirements:'proposal',investigation:'impact',impact:'impact',design:'plan',plan:'plan',validation:'validation',summary:'review',review:'review'}
function role(name){
 const slug=name.toLowerCase().replace(/^\d+[\s.-]+/,'')
 return Object.hasOwn(byFile,slug)?byFile[slug]:sectionFor(slug,'overview')
}
function sectionFor(heading,fallback){
 const label=heading.toLowerCase().replace(/^[\d.\s)]+/,'')
 const marker=/^\[(overview|proposal|plan|impact|implementation|validation|review|history)\]/.exec(label)
 if(marker)return marker[1]
 if(/^(riwayat|revisi|history|changelog|versi\b)/.test(label))return 'history'
 if(/^(analisis dampak|dampak|impact|investigasi|cakupan terdampak)/.test(label))return 'impact'
 if(/^(rencana|plan|strategi|desain|rancangan|arsitektur|rollback|alternatif)/.test(label))return 'plan'
 if(/^(?:validasi|validation|pengujian|(?:hasil|bukti|skenario|batch) (?:uji|pengujian|validasi|tes|regresi)|test (?:results|evidence)|regresi|tes)\b/.test(label))return fallback==='plan'?'plan':'validation'
 if(/^(implementasi|implementation|realisasi|task|langkah|progres|tugas|hasil implementasi)/.test(label))return 'implementation'
 // Research evidence, user scenarios and expected outcomes inherit the document role.
 if(/^(?:bukti|skenario|batch|hasil|outcome)\b/.test(label)&&fallback!=='overview')return fallback
 if(/^(review|hasil|final decision|release decision|outcome|limitations|follow.up|keputusan akhir|keputusan rilis|keterbatasan|tindak lanjut|kesimpulan|ringkasan pr)/.test(label))return 'review'
 if(/^(proposal|masalah|latar belakang|tujuan|kebutuhan|alasan|ruang lingkup|kondisi|spesifikasi|brief)/.test(label))return 'proposal'
 if(/^(overview|ringkasan perubahan|ikhtisar)/.test(label))return 'overview'
 return fallback
}

// Match complete registry IDs only. Resolve a range as a unit, never as two
// unrelated endpoints. A missing ID, mixed type or reversed range needs review.
const references=/(?<![\p{L}\p{N}_-])(?:([A-Za-z]+-?\d+)\s*[-–—]\s*([A-Za-z]+-?\d+)|[\w]+(?:-[\w]+)+|[A-Za-z]+\d+)(?![\p{L}\p{N}_-])/gu
export function collectReferences(group,docId,text,nodes){
 for(const [value,from,to] of text.matchAll(references)){
  if(nodes.has(value)){group.refs.add(value);continue}
  if(!from)continue
  const [,prefix,start]=/^(\D+)(\d+)$/.exec(from)
  const end=Number(to.slice(prefix.length))
  const candidates=new Set()
  const format=n=>prefix+String(n).padStart(start.length,'0')
  let complete=Number.isSafeInteger(end)&&end>=Number(start)&&end-Number(start)<nodes.size&&format(end)===to
  if(complete){
   const type=nodes.get(from)?.type
   for(let n=Number(start);n<=end;n++){
    const id=format(n)
    if(nodes.has(id))candidates.add(id)
    if(!type||nodes.get(id)?.type!==type)complete=false
   }
  }else for(const id of [from,to])if(nodes.has(id))candidates.add(id)
  if(complete)for(const id of candidates)group.refs.add(id)
  else if(candidates.size){
   group.ambiguous??=[]
   if(!group.ambiguous.some(a=>a.docId===docId&&a.text===value))group.ambiguous.push({docId,text:value,candidates:[...candidates]})
  }
 }
}
function folderKey(path){
 const parts=path.split('/')
 return parts.length===2?parts[1].replace(/\.md$/i,''):parts[1]
}
const field=/^\s*(?:[-*]\s+)?(?:\*\*)?(status|scale|skala|version|versi|type|change type|jenis perubahan|priority|prioritas)\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.{1,90})$/i
function metadata(group,body){
 const lines=body.split(/\r?\n/)
 const remaining=lines.filter(row=>{
  const match=field.exec(row)
  if(!match)return true
  const key=match[1].toLowerCase()
  const aliases={skala:'scale',versi:'version','jenis perubahan':'type','change type':'type',prioritas:'priority'}
  group[aliases[key]||key]=match[2].trim()
  return false
 })
 return remaining.join('\n').trim()
}

// Group once per build. Store references into the published model instead of copies of domain records.
export function changePages(m,documents,source,{inv,sections,historyPaths=[]}){
 const groups=new Map(),byDocument=new Map(),byPath=new Map()
 const standalone=documents.manifest?documents.manifest.standalone:documents.some(p=>dirname(p.file)===source&&['01-proposal','01-brief'].includes(fileName(p)))&&
  !documents.some(p=>dirname(p.file)===source&&fileName(p)==='05-flows')
 function obtain(key){
  if(!groups.has(key))groups.set(key,{id:key,docs:[],events:[],history:[],parts:[],refs:new Set()})
  return groups.get(key)
 }
 const mapped=new Map((documents.manifest?.rows||[]).filter(r=>r.mapping?.expected).map(r=>[r.path,r.mapping.role]))
 const external=new Map()
 for(const [i,page] of documents.entries()){
  const doc=m.docs[i],path=relative(source,page.file).replaceAll('\\','/')
  let key
  if(path.startsWith('changes/'))key=folderKey(path)
  else if((page.alias||page.url).startsWith('change-')){
   if(!external.has(page.root)){
    const stem=basename(page.root)
    let candidate=stem,n=1
    while(groups.has(candidate))candidate=stem+'-'+(++n)
    external.set(page.root,candidate)
   }
   key=external.get(page.root)
  }else if(page.root===source&&(standalone||page.packageRole==='change'))key=basename(source)
  if(!key||/^changes\/(?:index|readme)\.md$/i.test(path))continue
  const g=obtain(key)
  doc.change=true
  byDocument.set(doc.id,g)
  byPath.set(path,g)
  g.docs.push(doc.id)
  g.refs.add(doc.id)
  const base=role(mapped.get(path)||fileName(page))
  if(!g.heading&&!generic.test(doc.title)&&doc.title!==fileName(page)&&base!=='review'&&base!=='plan')g.heading=doc.title
  const parts=sections(page,true)
  for(const part of parts){
   const section=sectionFor(part.label,base)
   const entry={section,planned:base==='plan'&&section==='implementation',docId:doc.id,anchor:part.id,title:part.id?part.label:doc.title,blocks:part.blocks}
   if(!part.id||section==='overview'){
    entry.blocks=part.blocks.flatMap(b=>{
     if(b.type==='ul'){
      const items=b.items.map(row=>metadata(g,row)).filter(Boolean)
      return items.length?[{...b,items}]:[]
     }
     if(b.type!=='text')return [b]
     const text=metadata(g,b.text)
     return text?[text===b.text?b:{...b,text}]:[]
    })
   }
   if(entry.blocks.length)g.parts.push(entry)
  }
  // Include explicit IDs in reader-visible Markdown only, never infer from similar names or code fences.
  for(const t of page.tokens)if(t.type==='inline'){
   collectReferences(g,doc.id,t.children?.length?plain(t.children):t.content,inv.nodes)
   for(const link of t.children||[])if(link.type==='link_open'){
    const url=link.attrGet('href')?.split(/[?#]/)[0]
    if(url){
     const target=m.docs.find(d=>d.url===url)
     if(target&&!target.change)g.refs.add(target.id)
    }
   }
  }
 }
 const events=new Map()
 for(const event of [...(m.events||[])].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))){
  const origin=inv.entries.find(e=>e.id===event.id)?.source
  const g=byPath.get(origin)||byDocument.get(event.docId)||obtain(clean(event.changeId)||event.id)
  g.events.push(event.id)
  events.set(event.id,event)
  g.refs.add(event.id)
  if(event.docId)g.refs.add(event.docId)
  if(clean(event.status)||clean(event.toStage))g.status=clean(event.status)||clean(event.toStage)
  if(clean(event.scale))g.scale=clean(event.scale)
  if(clean(event.version))g.version=clean(event.version)
  g.at=event.at
 }
 const unassigned=[]
 for(let i=0;i<(m.history||[]).length;i++){
  const group=byPath.get(historyPaths[i])
  if(group)group.history.push(i)
  else unassigned.push(i)
 }
 const items=[...groups.values()].map(g=>{
  const first=events.get(g.events[0])
  const title=g.heading||first?.name||m.docs.find(d=>d.id===g.docs[0]&&!generic.test(d.title))?.title||g.id.replace(/^CHG-\d+-/,'').replaceAll('-',' ')
  const scope=changeScope(m,inv,[...g.refs])
  const eventFiles=g.events.flatMap(id=>events.get(id).changedFiles||[])
  const affected=g.events.flatMap(id=>events.get(id).affectedIds||[])
  const roots=affected.length||eventFiles.length?affected:[...g.refs]
  const impact=prioritize(m,inv,roots,eventFiles,m.content?.testing?.caseInfo||{})
  impact.regression=regressionPlan(m,inv,impact)
  g.testImpact=impact
  scope.cases=[...new Set([...scope.cases,...impact.items.map(x=>x.caseId)])]
  scope.findings=[...new Set([...scope.findings,...impact.findingIds])]
  scope.code=[...new Set([...scope.code,...impact.paths])]
  g.directIds=[...new Set([...g.refs,...affected])]
  delete g.refs;delete g.heading
  const tasks=(m.tasks||[]).filter(t=>scope.tasks.includes(t.id)&&t.status!=='Cancelled')
  const done=tasks.filter(t=>t.status==='Done').length
  const excerpt=g.parts.find(p=>p.section==='overview')||g.parts.find(p=>p.section==='proposal')
  const summary=clean(first?.summary)||excerpt?.blocks.find(b=>b.type==='text'&&!/^(status|skala|versi|version|scale)\s*:/i.test(b.text))?.text||first?.reason
  return {...g,title,scope,summary,total:tasks.length,done}
 })
 items.sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0)||b.id.localeCompare(a.id,'en',{numeric:true}))
 return {items,unassigned}
}
