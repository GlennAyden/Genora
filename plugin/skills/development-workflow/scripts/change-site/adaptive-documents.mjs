import {frontMatter} from './content-language.mjs'

// Explicit filenames win. Aliases and headings are whole labels, never a
// number alone or a word found in prose. Two different content anchors are
// required to fill an otherwise unknown slot. No source text is exported.
const aliases={
 brief:'project brief|ringkasan proyek|ringkasan perubahan|change brief',
 research:'user research|research summary|ringkasan riset|riset pengguna|riset',
 scope:'project scope|ruang lingkup|ruang lingkup proyek',
 requirements:'product requirements|functional requirements|kebutuhan|spesifikasi kebutuhan|kebutuhan produk',
 flows:'user flow|user flows|sitemap|sitemap and user flow|sitemap dan user flow|sitemap dan alur|alur pengguna|peta layar',
 architecture:'system architecture|technical architecture|arsitektur|arsitektur sistem|rancangan teknis',
 access:'security|hak akses|izin dan keamanan|hak akses dan keamanan|hak akses dan kebutuhan keamanan|access control|access and security|keamanan',
 data:'database|data model|data dictionary|model data|kamus data|basis data',
 api:'api contract|api contracts|api dan integrasi|kontrak api|kontrak api dan integrasi|api and integrations',
 ui:'ux|ux ui|ux dan ui|ui ux|spesifikasi ux dan ui|user interface|antarmuka pengguna',
 content:'content strategy|konten|konten dan aset|strategi konten',
 validation:'testing|test plan|test results|validasi|pengujian|rencana pengujian|hasil validasi',
 roadmap:'backlog|peta jalan|rencana pengembangan',
 operations:'operasi|operasional|operasi dan pemeliharaan',
 proposal:'usulan|usulan perubahan|proposal perubahan|change proposal',
 plan:'implementation plan|work plan|rencana pengerjaan|rencana implementasi|rencana kerja',
 review:'change review|ulasan perubahan|tinjauan perubahan|evaluasi perubahan',
 investigation:'impact|analisis dampak|impact analysis|investigasi',
 design:'solution design|rancangan solusi|desain solusi',
 summary:'ringkasan hasil|ringkasan hasil dan tindak lanjut|hasil dan tindak lanjut|change summary'
}
const signatures={
 access:['roles|peran pengguna|peran','permissions|matriks izin|matriks hak akses|hak akses'],
 validation:['test cases|kasus uji|skenario uji','test results|hasil uji|hasil pengujian|regression tests|tes regresi'],
 api:['endpoints|endpoint|daftar endpoint','request body|response schema|skema respons|kontrak respons'],
 data:['entities|entitas|daftar tabel','relationships|relasi tabel|relasi data|kamus data'],
 flows:['screen map|peta layar|sitemap','user flow|user flows|alur pengguna|alur navigasi'],
 architecture:['system context|konteks sistem','component diagram|diagram komponen|batas modul'],
 requirements:['functional requirements|kebutuhan fungsional','acceptance criteria|kriteria penerimaan|kebutuhan nonfungsional'],
 investigation:['affected modules|modul terdampak','dampak perubahan|impact analysis|dampak teknis'],
 plan:['implementation steps|langkah implementasi','task breakdown|daftar tugas|urutan pengerjaan']
}
const roles=new Map()
for(const [role,list] of Object.entries(aliases))for(const name of [role,...list.split('|')])roles.set(name,role)
const clean=s=>s.toLowerCase().replace(/^\s*\d+[\s._-]+/,'').replace(/[_\s./&-]+/g,' ').trim()
const fileRole=s=>roles.get(clean(s.replace(/\.md$/i,'')))
const canonical=role=>roles.get(role)||role
const numbered=s=>s.split(' ').map((role,i)=>String(i+1).padStart(2,'0')+'-'+role+'.md')
const foundation=numbered('brief research scope requirements flows architecture access data api ui content validation roadmap operations')
const older=numbered('brief research scope requirements flows ui content architecture data security api testing')
const plans=numbered('proposal plan review')
export const briefs=numbered('brief requirements investigation design plan validation summary')
const format=template=>template===older?'foundation-12':template===foundation?'foundation-14':template===plans?'change-3':'change-7'
function classify(prefix,files,hints){
 const hits=names=>names.filter(x=>files.has(x)).length
 const seen=new Set(hints.flatMap(h=>h.roles))
 const system=/^(?:system|foundation)\/$/i.test(prefix)
 const change=/^changes\//i.test(prefix)
 if(!change&&(system||files.has('05-flows.md')||hits(foundation)>=4||hits(older)>=4||
   ['flows','architecture','research','scope','access','data','api','ui'].filter(s=>seen.has(s)).length>=3)){
  if(!files.has('05-flows.md')&&hits(foundation)<4&&hits(older)<4&&seen.size<3)return
  return hits(older)>hits(foundation)?older:foundation
 }
 if(files.has('01-proposal.md')||hits(plans)>=2||seen.has('proposal')&&seen.has('plan'))return plans
 if(files.has('01-brief.md')||hits(briefs)>=3||seen.has('brief')&&seen.has('requirements')&&seen.has('plan'))return briefs
}
function suggest(name,head){
 const known=fileRole(name)
 const matter=frontMatter(head)
 const body=head.slice(matter.length).replace(/^(?: {0,3})(?:~~~|\x60\x60\x60)[^\n]*\n[\s\S]*?(?:^ {0,3}(?:~~~|\x60\x60\x60)[^\n]*$|(?![\s\S]))/gm,'')
  .replace(/<!--[\s\S]*?(?:-->|$)/g,'')
 const title=roles.get(clean(body.match(/^#\s+([^\r\n]+)/m)?.[1]||''))
 if(known||title)return {basis:known?'alias':'heading',roles:[...new Set([known,title].filter(Boolean))]}
 const subs=new Set([...body.matchAll(/^#{2,4}[ \t]+([^\r\n]+)/gm)].map(m=>clean(m[1])))
 const found=Object.entries(signatures).filter(([,parts])=>parts.every(group=>group.split('|').some(label=>subs.has(label))))
 return {basis:'content',roles:found.map(([role])=>role)}
}
export function mapPackage(prefix,rows,head){
 const hints=rows.map(r=>suggest(r.name,head(r)))
 const template=classify(prefix,new Set(rows.map(r=>r.name)),hints)
 const packages=template?{path:prefix||'.',format:format(template),missing:[],ambiguous:[]}:null
 for(const [idx,row] of rows.entries()){
  const hint=hints[idx]
  row.mapping={basis:'unmapped',confidence:'unknown',role:null}
  if(hint.roles.length===1)row.mapping={basis:hint.basis,confidence:hint.basis==='alias'?'high':'medium',role:hint.roles[0]}
  if(hint.roles.length>1)row.mapping={basis:'ambiguous',confidence:'unknown',role:null,candidates:hint.roles}
 }
 for(const expected of template||[]){
  const role=canonical(expected.slice(3,-3))
  const exact=rows.filter(r=>r.name===expected)
  const options=exact.length?exact:rows.filter(r=>r.mapping.role===role)
  if(options.length===1){
   const item=options[0]
   item.mapping=exact.length?{role,expected,basis:'exact',confidence:'high'}:{...item.mapping,expected}
  }else{
   const conflicts=options.length?options:rows.filter(r=>r.mapping.candidates?.includes(role))
   if(conflicts.length){
    packages.ambiguous.push({expected,paths:conflicts.map(r=>r.path)})
    for(const r of conflicts)Object.assign(r.mapping,{basis:'ambiguous',confidence:'unknown'})
   }else packages.missing.push(expected)
  }
 }
 return packages
}
export function adaptiveDocuments(input,inv){
 const manifest=input.manifest||{}
 const byPath=new Map((manifest.rows||[]).map(row=>[row.path,row]))
 return {packages:manifest.packages||[],documents:inv.docs.map(({id,path})=>{
  const row=byPath.get(path)
  return {id,path,domain:row?.domain,...(row?.mapping||{role:null,basis:'unmapped',confidence:'unknown'})}
 })}
}
