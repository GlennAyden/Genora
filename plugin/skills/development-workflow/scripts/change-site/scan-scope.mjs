import {posix} from 'node:path'
import {sourcePathResolver} from './scan-cases.mjs'
import {discoveryPath,discoveryReader} from './test-sources.mjs'
import {architectureProfile} from './scan-architecture.mjs'

// Partition an inventory, not the filesystem. Selections never open paths
// outside the bounded walk. A nested application owns its own files.
function boundary(path){
 const segments=path.split('/')
 const first=segments[0]
 if(segments.length<2)return
 if(/^(?:competitors?|references?|examples?|demos?|prototypes?|experiments?|samples?|fixtures?)$/i.test(first))return [first,'reference']
 if(/^(?:apps|applications|products|packages|services|tools)$/i.test(first)&&segments.length>2){
  const name=segments[1]
  return [first+'/'+name,/^(shared|common|core|ui|contracts|utils|types)$/i.test(name)?'shared':
   first==='services'?'service':first==='tools'?'tool':'application']
 }
 if(/^(?:shared|common|contracts)$/i.test(first))return [first,'shared']
 if(/^(?:(?:chrome|browser|firefox|safari)-)?extensions?$/i.test(first)||/-extension$/i.test(first))return [first,'extension']
 if(/^(desktop|android|ios|mobile|web|frontend|backend)$/i.test(first))return [first,first==='backend'?'service':'application']
 if(/^(scripts|tools|ops)$/i.test(first))return [first,'tool']
 if(/\/(?:package\.json|Cargo\.toml|go\.mod|pubspec\.yaml|pyproject\.toml|pom\.xml)$/.test(path)&&!/(^|\/)(tests?|fixtures?|__tests__)\//.test(path))return [posix.dirname(path),'application']
}
export function scanScope(files,model,products=[]){
 const roots=new Map([['.','application']])
 const paths=files.filter(discoveryPath)
 const resolve=sourcePathResolver(paths)
 const priority=new Set()
 for(const type of ['cases','screens','bindings','services','endpoints','implementations','components','entities','modules']){
  for(const row of model[type]||[])for(const v of [row.testFile,row.source]){
   const path=v&&resolve(v).path
   if(path)priority.add(path)
  }
 }
 for(const v of model.codeLayout?.sources||[]){
  const path=resolve(v.path).path
  if(path)priority.add(path)
 }
 for(const path of paths){
  const hit=boundary(path)
  if(hit)roots.set(...hit)
 }
 const requested=new Set(products.map(p=>p.replaceAll('\\','/').replace(/\/+$/,'')))
 const all=requested.has('all')
 if(all&&requested.size>1)throw Error('Select all or individual product roots.')
 const dirs=new Set()
 if(requested.size&&!all)for(const path of paths){
  let dir=posix.dirname(path)
  while(dir!=='.'){dirs.add(dir);dir=posix.dirname(dir)}
 }
 for(const name of requested)if(name!=='all'&&!roots.has(name)){
  if(!dirs.has(name))throw Error('Unknown product root. Select an inventoried relative directory.')
  roots.set(name,'application')
 }
 function owner(path){
  for(let dir=posix.dirname(path);dir!=='.';dir=posix.dirname(dir))if(roots.has(dir))return dir
  return '.'
 }
 const linked=new Set([...priority].map(owner))
 const anchored=[...linked].some(id=>!['shared','tool'].includes(roots.get(id)))
 const rows=new Map()
 for(const path of paths){
  const id=owner(path)
  if(!rows.has(id))rows.set(id,{root:id,kind:roots.get(id),paths:[]})
  rows.get(id).paths.push(path)
 }
 const app=[...rows.values()].some(b=>b.kind==='application'&&b.paths.some(p=>/\.(?:[cm]?[jt]sx?|py|kt|cs|swift|rs|dart|html|svelte|vue|go|java)$/i.test(p)))
 const selected=new Set(),boundaries=[]
 for(const row of [...rows.values()].sort((a,b)=>a.root.localeCompare(b.root,'en'))){
  const {root,kind,paths:members}=row
  const used=linked.has(root)
  const reason=all||requested.has(root)?'selected':kind==='shared'?'shared':requested.size?'outside selection':
   used?'recorded':kind==='reference'&&app?'reference material':anchored?'outside recorded products':
   kind==='tool'&&app?'support tooling':'discovered'
  const included=['recorded','selected','shared','discovered'].includes(reason)
  if(included)for(const p of members)selected.add(p)
  boundaries.push({root,kind,files:members.length,included,reason})
 }
 const selectedPaths=paths.filter(p=>selected.has(p))
 const report={mode:all?'all':requested.size?'explicit':linked.size?'recorded':'automatic',
  considered:paths.length,selected:selected.size,excluded:paths.length-selected.size,boundaries}
 return {owner,priority:[...priority].filter(p=>selected.has(p)),report,files:selectedPaths,
  resolve:sourcePathResolver(selectedPaths),include:path=>selected.has(path),
  describe(base,architecture,limits){
   const groups=boundaries.filter(b=>b.included)
   if(!base||!groups.length)return
   const read=discoveryReader(base)
   // Bound the secondary projections as well as the original inventory.
   for(const b of groups.slice(0,64)){
    const local=groups.length===1?architecture:architectureProfile(rows.get(b.root).paths,read,limits)
    if(local.roles)b.roles=local.roles
    b.capabilities=local.capabilities
    b.technologies=local.technologies
    b.roots=local.roots
   }
   if(groups.length>64)limits.add('Only the first 64 selected roots have individual technology profiles.')
   // A merged convention is unsafe when more than one application owns code.
   if(groups.filter(b=>b.kind!=='shared').length>1){
    delete architecture.codeLayout
    limits.add('Several products selected. Confirm layout per boundary.')
   }
  }}
}
