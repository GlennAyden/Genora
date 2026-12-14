import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,readdirSync,existsSync} from 'node:fs'
import {join,dirname,resolve,relative} from 'node:path'
import {tmpdir} from 'node:os'
import {selectionEndpoint} from './selection-http.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'genora-alignment-')),root=join(dir,'.room')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const write=(name,data='# Sample')=>{
  const file=join(root,name)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,data)
 }
 return {dir,root,write}
}
function cli(file,...args){
 const r=spawnSync(process.execPath,[join(import.meta.dirname,file+'.mjs'),...args],{encoding:'utf8',maxBuffer:16*1024*1024})
 assert.equal(r.status,0,r.stderr)
 return r.stdout
}
const content=(...args)=>JSON.parse(cli('content',...args))
test('audit mode blocks decision controls while the interactive preview retains them',async t=>{
 const {root,write}=fixture(t)
 write('INDEX.md')
 const html=Buffer.from('<meta charset="utf-8">')
 const audit=selectionEndpoint(root,[],null,true)
 assert.deepEqual(audit.inject(html),html)
 assert.ok(selectionEndpoint(root,[],null).inject(html).includes('genora-selection'))
 let code
 await audit.handle({headers:{host:'localhost'},method:'POST'},{setHeader(){},end(){code=this.statusCode}})
 assert.equal(code,403)
})
test('dry run, legacy opt-in and subsequent sync preserve original Markdown and previous delta',t=>{
 const {root,write}=fixture(t)
 write('01-brief.md')
 const preview=content('update',root,'--dry-run')
 assert.equal(preview.requiresLegacyApproval,true)
 assert.equal(preview.plannedFiles.length,4)
 assert.throws(()=>content('update',root),/allow-legacy-index/)
 assert.deepEqual(readdirSync(root),['01-brief.md'])
 assert.equal(content('update',root,'--allow-legacy-index').filesWritten,4)
 write('01-brief.md','# Revised')
 const before=content('audit',root)
 assert.ok(before.delta.changed.length)
 assert.deepEqual(content('update',root,'--dry-run').delta,before.delta)
 assert.deepEqual(content('update',root).delta,before.delta)
 assert.equal(content('update',root).filesWritten,0)
 assert.equal(readFileSync(join(root,'01-brief.md'),'utf8'),'# Revised')
})

const studio=(root,...args)=>JSON.parse(cli('context','studio',root,...args))
test('context, audit and Studio read one set of sources and preserve legacy projections',t=>{
 const {root,write}=fixture(t)
 write('INDEX.md')
 write('system/09-api.md')
 write('notes/optional.md')
 write('notes/empty.md','')
 write('secrets/ignore.md')
 for(const file of ['01-proposal','02-plan','03-review'])write('changes/CHG-001/'+file+'.md','# Sample\n## '+file.slice(3)+'\nA note.')
 write('review.json','{')
 const index=cli('context','index',root).trim().split(/\r?\n/).map(x=>JSON.parse(x))
 const ids=content('import',root).entries.filter(e=>e.type==='documents').map(e=>e.id)
 assert.deepEqual([...new Set(index.map(x=>x.id))].sort(),ids.sort())
 assert.ok(index.some(x=>x.source==='notes/empty.md:1'&&x.tokens===0))
 assert.ok(!index.some(x=>x.source.includes('ignore.md')))
 assert.equal(index.find(d=>d.source.includes('09-api')).domain,'Engineering')
 assert.ok(Array.isArray(studio(root,'overview')))
 assert.ok(Array.isArray(studio(root,'changes')))
 const {items}=studio(root,'packages')
 assert.equal(items.length,1)
 assert.equal(items[0].docs.length,3)
 const item=studio(root,'packages',items[0].id).items[0]
 assert.equal(Object.keys(item.sections).length,8)
 assert.ok(item.scope&&item.sections.proposal&&item.sections.plan&&item.sections.review)
 const p=studio(root,'project'),a=content('audit',root)
 assert.equal(p.coverage.documents,ids.length)
 assert.equal(p.coverage.reviewFile,'unverified')
 assert.deepEqual(p.coverage,a.coverage)
 assert.deepEqual(p.projectReadiness,a.projectReadiness)
 assert.ok(a.warnings.length)
 assert.equal(existsSync(join(root,'index')),false)
})

const refs=join(import.meta.dirname,'../../references')
test('current templates project eight views without eight documents',t=>{
 const {root,write}=fixture(t)
 write('INDEX.md')
 for(const name of ['01-proposal','02-plan','03-review']){
  const body=readFileSync(join(refs,'templates/changes',name+'.md'),'utf8')
  if(name==='02-plan')assert.match(body,/^# .+\n\n~~~mermaid\nflowchart TD/)
  write('changes/CHG-123/'+name+'.md',body)
 }
 const p=studio(root,'packages','CHG-123')
 assert.equal(p.items[0].docs.length,3)
 assert.ok(Object.values(p.items[0].sections).every(Boolean))
 assert.deepEqual(p.warnings.filter(x=>x.includes('unresolved')),[])
})
test('scan previews new candidates outside the source and preserves established screen IDs',t=>{
 const {dir,root,write}=fixture(t)
 cli('tools','init',root,'Sample','--capabilities','web,api')
 const source=join(dir,'src'),folder=join(source,'app/login'),out=join(dir,'preview.json')
 mkdirSync(folder,{recursive:true})
 writeFileSync(join(folder,'page.tsx'),'')
 const canvas=()=>readFileSync(join(root,'experience.md'),'utf8')
 const before=canvas()
 cli('tools','scan',source,out)
 assert.equal(canvas(),before)
 const id=JSON.parse(readFileSync(out)).screens[0].id
 assert.match(id,/^SCR-/)
 cli('tools','scan',source,'--apply',root)
 const applied=canvas()
 assert.ok(applied.includes(id))
 assert.equal(studio(root,'overview')[0].id,id)
 assert.throws(()=>cli('tools','scan',source,'--apply',root),/kanvas kosong/)
 assert.equal(canvas(),applied)
 write('experience.md',before)
 const original=readFileSync(join(root,'INDEX.md'),'utf8')
 write('INDEX.md',original.replace('"schemaVersion"', '"targets":[{"id":"TGT-W","platform":"web"}],"schemaVersion"'))
 assert.throws(()=>cli('tools','scan',source,'--apply',root),/platform dan ID/)
 assert.equal(canvas(),before)
 write('INDEX.md','# Legacy')
 cli('tools','scan',source,'--apply',root)
 assert.ok(canvas().includes('"r'+id.slice(4)+'"'))
})

test('platform references stay opt-in and follow the published standard',()=>{
 for(const [id,name] of [['05','Layar dan aset untuk beberapa target'],['07','Kode per target']]){
  assert.ok(cli('open','standard',id,'--platform').startsWith('# '+name))
  assert.ok(!cli('open','standard',id).includes('# '+name))
 }
 assert.throws(()=>cli('open','standard','01','--platform'),/05 and 07/)
})

const plugin=resolve(refs,'../../..')
const markdown=file=>readFileSync(file,'utf8').replace(/\r\n/g,'\n')
for(const profile of ['web','api'])test('published Studio Content example · '+profile,t=>{
 const {root,write}=fixture(t)
 const examples=markdown(join(plugin,'skills/studio-content/references/Examples.md'))
 const fence=(type,data)=>'\n~~~genora-'+type+'\n'+JSON.stringify(data)+'\n~~~\n'
 write('INDEX.md','# Example\n'+fence('data',{schemaVersion:1,standardsVersion:1,architectureVersion:1,stage:'Perencanaan',id:'PRJ-example',capabilities:[...profile==='web'?['web']:[],'api','database']}))
 let count=0
 for(const [,name,body] of examples.matchAll(/### (\w+\.md)\n([\s\S]*?)(?=\n##|$)/g)){
  let text='# '+name
  for(const [,kind,raw] of body.matchAll(/~~~genora-(data|canvas)\n([\s\S]*?)\n~~~/g)){
   let obj=JSON.parse(raw)
   if(profile==='api'&&name==='experience.md'){
    if(kind==='data')continue
    obj=[]
   }
   if(profile==='api'&&name==='engineering.md'){
    delete obj.bindings
    for(const endpoint of obj.endpoints)delete endpoint.actionIds
   }
   text+=fence(kind,obj)
  }
  write(name,text)
  count++
 }
 assert.equal(count,6)
 const audit=content('audit',root)
 assert.equal(audit.coverage.documents,7)
 assert.equal(content('lookup',root,'FEAT-001').id,'FEAT-001')
 assert.ok(Array.isArray(content('impact',root,'API-001').items))
 assert.ok(content('architecture',root))
 assert.equal(studio(root,'project').revision,audit.revision)
 assert.equal(studio(root,'overview').length>0,profile==='web')
 assert.ok(!existsSync(join(root,'.genora')))
})
test('standard and guide command inventory plus release recommendations',()=>{
 for(const line of cli('open','standard','list').trim().split('\n')){
  assert.match(cli('open','standard',line.slice(0,2)),/^# /)
 }
 for(const name of readdirSync(join(refs,'Guidelines')).filter(x=>x.endsWith('.md'))){
  assert.match(cli('open','guide',name.slice(0,-3)),/^# /)
 }
 for(const [stage,kind,version] of [['open','feature','4.1.0'],['next','fix','4.1.1'],['next','feature','4.2.0'],['next','breaking','5.0.0']]){
  assert.equal(JSON.parse(cli('open','version','4.1.0',stage,kind)).recommended,version)
 }
 assert.throws(()=>cli('open','version'),/version X.Y.Z/)
})
test('workflow links, active menu names and heading anchors resolve outside sample code',async t=>{
 const {default:MarkdownIt}=await import('markdown-it')
 const parser=new MarkdownIt()
 const slug=s=>s.toLowerCase().trim().replace(/[^\p{L}\p{N} _-]/gu,'').replace(/\s+/g,'-')
 const errors=[]
 let links=0
 function walk(dir){
  for(const f of readdirSync(dir,{withFileTypes:true})){
   const file=join(dir,f.name)
   if(f.isDirectory()){if(!['node_modules','scripts','.git'].includes(f.name))walk(file);continue}
   if(!f.name.endsWith('.md'))continue
   const body=markdown(file)
   if(file.startsWith(refs)||file.includes('studio-content')||file.startsWith(join(plugin,'standards'))){
    for(const [label] of body.matchAll(/Siapkan brief|Product → Ringkasan|Kanvas → (?:Desain|Prototipe)|Engineering → Integrasi|Buka Peta layar dari Studio|Gunakan Export draft dan Import JSON|^> \*\*2\.3\*\*/gm))errors.push([relative(plugin,file),label])
   }
   for(const token of parser.parse(body,{}))for(const link of token.children||[]){
    if(!['link_open','image'].includes(link.type))continue
    const url=link.attrGet('href')||link.attrGet('src')
    if(!url||/^(?:[a-z]+:|\/\/)/i.test(url))continue
    const [name,fragment]=decodeURIComponent(url).split('#')
    const dest=name?resolve(dirname(file),name):file
    links++
    if(!existsSync(dest)||fragment&&dest.endsWith('.md')&&![...markdown(dest).matchAll(/^#+ (.+)$/gm)].some(x=>slug(x[1])===slug(fragment)))errors.push([relative(plugin,file),url])
   }
  }
 }
 walk(plugin)
 t.diagnostic(links+' relative links checked')
 assert.ok(links>100)
 assert.deepEqual(errors,[])
})

test('read-only legacy package review keeps short IDs, custom routes, discovery and project scope separate',t=>{
 const {root,write,dir}=fixture(t)
 write('INDEX.md','# Example')
 write('experience.md','~~~genora-canvas\n'+JSON.stringify([{id:'signin',name:'Sign in',route:'/enter',actions:[],views:[]}])+'\n~~~')
 write('delivery.md','~~~genora-data\n'+JSON.stringify({tasks:['T01','T02','T03'].map(id=>({id,name:id,status:'To do'}))})+'\n~~~')
 write('changes/access/01-proposal.md','# Access\n## Bukti untuk penelitian\nInterviews')
 write('changes/access/02-plan.md','# Plan\nT01–T02')
 write('changes/access/03-review.md','# Review\nPending')
 write('../docs/changes/second/01-brief.md','# Other\nT03')
 write('../app.jsx',"if(path === '/enter') return signIn()")
 write('../auth.test.mjs',"import test from 'node:test'\ntest('one',()=>{})")
 const a=content('audit',root)
 assert.equal(a.sourceScope.external.packages.length,1)
 assert.equal(a.coverage.packages,1)
 assert.equal(a.testing.discovery.state,'unavailable')
 const plan=studio(root,'packages','access').items[0]
 assert.deepEqual(plan.tasks,['T01','T02'])
 assert.equal(plan.total,2)
 const b=content('audit',root,'--change',join(dir,'docs/changes/second'),'--discover-tests')
 assert.equal(b.revision,a.revision)
 assert.equal(b.coverage.packages,2)
 assert.equal(b.testing.discovery.declarations,1)
 assert.deepEqual(b.featureCandidates[0].screens,['signin'])
 assert.equal(b.counts.features,undefined)
 const out=join(dir,'preview.json')
 cli('tools','scan',dir,out)
 assert.equal(JSON.parse(readFileSync(out)).screens[0].route,'/enter')
 assert.equal(existsSync(join(root,'.genora')),false)
})

test('legacy workflow preserves IDs and dependency edges across an authorized task update',t=>{
 const {root,write}=fixture(t)
 const tasks=[{id:'T01',name:'Access',status:'To do',depends:[]},{id:'T02',name:'Review',status:'To do',depends:['T01']}]
 const save=()=>write('delivery.md','# Delivery\n~~~gramework-data\n'+JSON.stringify({tasks})+'\n~~~')
 write('INDEX.md')
 save()
 write('changes/legacy/01-proposal.md','# Scope\nT01')
 write('changes/legacy/02-plan.md','# Plan\n## Acceptance\n| Task | Condition |\n| --- | --- |\n| T01 | Restrict access |')
 write('changes/legacy/03-review.md','# Review\n## Release decision\nDo not release until approval.')
 const before=content('lookup',root,'T01')
 assert.equal(before.status,'To do')
 assert.deepEqual(before.dependents,['T02'])
 assert.match(JSON.stringify(before.packages),/Restrict access/)
 assert.match(JSON.stringify(before.packages),/Do not release/)
 assert.equal(existsSync(join(root,'.genora')),false)
 content('update',root,'--allow-legacy-index')
 tasks[0].status='Done'
 save()
 const plan=content('update',root,'--dry-run')
 assert.ok(plan.plannedFiles.length>0)
 const after=content('lookup',root,'T01')
 assert.equal(after.status,'Done')
 assert.notEqual(before.revision,after.revision)
 assert.deepEqual(before.links,after.links)
 assert.equal(content('update',root).filesWritten,plan.plannedFiles.length)
 const snapshot=()=>['index','relations','assets','revisions'].map(name=>readFileSync(join(root,'.genora',name+'.json'),'utf8'))
 const first=snapshot()
 assert.equal(content('update',root).filesWritten,0)
 assert.deepEqual(snapshot(),first)
 assert.deepEqual(content('lookup',root,'T01'),after)
 assert.equal(studio(root,'packages','legacy').items[0].done,1)
})
