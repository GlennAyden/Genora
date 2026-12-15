import {posix} from 'node:path'
import {strictJSON} from './strict-json.mjs'
import {viteConfig,htmlPage} from './scan-vite.mjs'

// Resolve a named Vite configuration only when its owning package selects
// that file explicitly. A fixture, arbitrary shell expression or neighboring
// project is never a build declaration.
const configName=/^vite(?:\.[\w-]+)?\.config\.[cm]?[jt]s$/
export const configPath=path=>configName.test(posix.basename(path))&&!/(?:^|\/)(?:tests?|__tests__|fixtures?|mocks?|testdata|spec|e2e)\//i.test(path)
export function viteRoots(paths,read,limits){
 const roots=new Map(),files=new Set(paths),scripts=new Map()
 let remaining=64
 for(const path of files){
  if(!configPath(path))continue
  if(!remaining--){limits.add('Vite configuration limit reached.');break}
  const file=posix.basename(path),dir=posix.dirname(path)
  try{
   if(!/^vite\.config\./.test(file)){
    const manifest=posix.join(dir,'package.json')
    if(!files.has(manifest))continue
    if(!scripts.has(manifest)){
     const selected=new Set()
     for(const value of Object.values(strictJSON(read(manifest)).scripts||{}).slice(0,256)){
      if(typeof value!=='string'||value.length>1024)continue
      const name=/^vite\s+build\s+(?:--config(?:\s+|=)|-c\s+)(["']?)(?:\.\/)?([\w.-]+)\1\s*$/.exec(value.trim())?.[2]
      if(name)selected.add(name)
     }
     scripts.set(manifest,selected)
    }
    if(!scripts.get(manifest).has(file))continue
   }
   const config=viteConfig(path,read(path),limits)
   const home=config?.dir.replace(/\/$/,'')||(!config?dir:'.')
   if(roots.has(home)){
    limits.add('Multiple Vite configurations in one directory. Review HTML routes.')
    roots.set(home,null)
   }else roots.set(home,config)
  }catch{limits.add('Some Vite configurations could not be read within the scan limits.')}
 }
 return roots
}
export function pageConfig(path,configs,files){
 let dir=posix.dirname(path)
 while(dir!=='.'&&!configs.has(dir)&&!files.has(posix.join(dir,'package.json')))dir=posix.dirname(dir)
 return configs.get(dir)
}
const tidy=route=>route.replace(/\/+$/,'')||'/'
export function mountedPages(html,configs,files,hosts,product,limits){
 const outputs=hosts.filter(h=>h.output).sort((a,b)=>b.output.length-a.output.length)
 const bySource=new Map(),claims=new Map()
 for(const [source,{rule,links,conditional}] of html){
  const candidate=pageConfig(source,configs,files)
  const cfg=candidate&&product(candidate.path)===product(source)?candidate:null
  const host=outputs.find(h=>h.output==='.'||source.startsWith(h.output+'/'))
  const published=host&&host.output!=='.'?source.slice(host.output.length+1):source
  const entry=htmlPage(cfg?source:published,cfg,rule)
  if(!entry)continue
  const info={source,links,conditional,...entry}
  if(entry.redirect)entry.redirect.source=source
  if(host)info.hosting=host.source
  if(cfg?.base)info.config=cfg.path
  bySource.set(source,info)
  if(!cfg?.base||!cfg.outDir)continue
  const name=source.slice(cfg.dir.length)
  const path=cfg.publicDir&&name.startsWith(cfg.publicDir+'/')?name.slice(cfg.publicDir.length+1):name
  const output=posix.join(cfg.outDir,path)
  if(output===source||!html.has(output))continue
  if(!claims.has(output))claims.set(output,[])
  claims.get(output).push(info)
 }
 // Equal URLs alone never collapse different applications. A unique build
 // input must name this exact hosted output, with a matching destination.
 for(const [output,items] of claims){
  const built=bySource.get(output)
  if(!built?.hosting)continue
  const [item]=items
  const key=p=>JSON.stringify([tidy(p.route||p.redirect.from),p.redirect?.to,p.redirect?.preserveQuery,p.redirect?.preserveHash])
  if(items.length!==1||built.config||key(item)!==key(built)){
   limits.add('Conflicting source and hosted HTML routes need review.');continue
  }
  item.outputSource=output
  item.hosting=built.hosting
  item.links=[...new Set([...item.links,...built.links])]
  bySource.delete(output)
 }
 for(const cfg of configs.values())if(cfg&&[...cfg.entries].some(file=>!html.has(cfg.dir+file)))
  limits.add('Some Vite HTML entries are outside the scanned inventory.')
 return bySource.values()
}

// Follow only concrete, local routes within a single hosting declaration.
// Parameterized rules remain rules; they never manufacture a screen.
function substitute(rule,route){
 if(rule.from===route)return rule.to
 if(!rule.from.includes(':'))return
 const parts=rule.from.split('/'),values=new Map(),actual=route.split('/')
 for(let i=0;i<parts.length;i++){
  const segment=parts[i]
  if(!segment.startsWith(':')){
   if(segment!==actual[i])return
  }else if(/[+*]$/.test(segment)){
   if(i!==parts.length-1||!actual[i])return
   values.set(segment,actual.slice(i).join('/'))
   actual.length=parts.length
  }else{
   if(!actual[i])return
   values.set(segment,actual[i])
  }
 }
 if(actual.length!==parts.length)return
 const to=rule.to.split('/').map(s=>values.get(s)??s).join('/')
 if(!to.includes(':'))return to
}
export function connectDestinations(routes,lookup){
 const pages=new Map(),tables=new Map(),jumps=new Map()
 const key=(host,path)=>host+'\0'+tidy(path)
 for(const row of routes.routeEvidence)if(row.hosting){
  const id=key(row.hosting,row.route)
  pages.set(id,pages.has(id)?null:row)
 }
 for(const r of routes.redirects)if(r.source.endsWith('vercel.json')){
  if(!tables.has(r.source))tables.set(r.source,[])
  tables.get(r.source).push(r)
 }
 for(const r of routes.redirects)if(r.hosting){
  const id=key(r.hosting,r.from)
  jumps.set(id,jumps.has(id)?null:r.to)
 }
 let budget=50000
 for(const r of routes.redirects){
  const host=r.hosting||r.source
  let path=r.to
  let uncertain=false
  if((r.hosting||tables.has(host))&&!path.includes(':')){
   const seen=new Set()
   while(true){
    if(seen.has(path)||seen.size>=8){uncertain=true;break}
    seen.add(path)
    let next
    for(const rule of tables.get(host)||[]){
     if(--budget<0){uncertain=true;break}
     next=substitute(rule,path)
     if(next)break
    }
    if(uncertain)break
    const id=key(host,path)
    if(!next&&jumps.has(id)){
     next=jumps.get(id)
     if(!next||pages.has(id)){uncertain=true;break}
    }
    if(!next)break
    path=next
   }
  }
  if(uncertain){r.screenIds=[];continue}
  const target=pages.get(key(host,path))
  if(target){
   if(path!==r.to)r.resolvedTo=path
   r.screenIds=[...new Set([target.source,target.outputSource].filter(Boolean).flatMap(source=>lookup(source,path).map(s=>s.id)))]
  }else r.screenIds=lookup(r.source,r.to).map(s=>s.id)
 }
 if(budget<0)routes.limits.push('Redirect resolution budget reached.')
}
