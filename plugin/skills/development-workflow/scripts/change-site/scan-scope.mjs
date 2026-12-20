import {posix} from 'node:path'
import {sourcePathResolver} from './scan-cases.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {discoveryPath,discoveryReader,testCandidate,sourceFile} from './test-sources.mjs'
import {strictJSON} from './strict-json.mjs'
import {architectureProfile} from './scan-architecture.mjs'

// Partition an inventory, not the filesystem. Selections never open paths
// outside the bounded walk. A nested application owns its own files.
const manifest=path=>/\/(?:package\.json|Cargo\.toml|go\.mod|pubspec\.yaml|pyproject\.toml|pom\.xml)$/.test(path)&&!/(^|\/)(tests?|fixtures?|__tests__)\//.test(path)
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
 if(manifest(path))return [posix.dirname(path),'application']
}
// A root test script can point at tests colocated with support tools.
// Keep their discovery separate from whether the script runs each file.
// No shell expansion, globs, workspace commands or user-supplied paths.
const sibling=/^(tools|scripts|ops)\/[\w.-]+\.(?:test|spec)\.[cm]?[jt]sx?$/i
function rootToolTests(base,paths,limits){
 const known=new Set(paths),dirs=new Set(),declared=new Set()
 if(!known.has('package.json')||!paths.some(p=>sibling.test(p)))return
 let command
 try{
  const read=discoveryReader(base,{byteLimit:128*1024})
  command=strictJSON(read('package.json')).scripts?.test
 }catch{limits.add('The root test script could not be inspected.');return}
 if(typeof command!=='string'||command.length>16384||!/^node[ \t]+--test[ \t]+/.test(command))return
 for(const token of command.trim().split(/[ \t]+/).slice(2)){
  const match=/^(["']?)(?:\.\/)?([\w.-]+(?:\/[\w.-]+)*)\1$/.exec(token)
  if(!match||!discoveryPath(match[2])||!testCandidate(match[2]))return
  const path=match[2],dir=sibling.exec(path)?.[1]
  if(!dir||!known.has(path)||known.has(dir+'/package.json'))continue
  declared.add(path)
  dirs.add(dir)
 }
 if(!dirs.size)return
 const files=new Set(paths.filter(p=>sibling.test(p)&&dirs.has(posix.dirname(p))&&testCandidate(p)))
 return {files,declared}
}
export function scanScope(files,model,products=[],base){
 const roots=new Map([['.','application']])
 const paths=[...new Set(files.filter(discoveryPath))]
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
  // A nested application with its own manifest belongs to the nearest root.
  if(hit&&['application','service','extension'].includes(hit[1])&&manifest(path)&&posix.dirname(path)!==hit[0])
   roots.set(posix.dirname(path),'application')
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
 let scopedTests
 const scopeLimits=new Set()
 function owner(path){
  if(scopedTests?.files.has(path))return '.'
  for(let dir=posix.dirname(path);dir!=='.';dir=posix.dirname(dir))if(roots.has(dir))return dir
  return '.'
 }
 const linked=new Set([...priority].map(owner))
 const anchored=[...linked].some(id=>!['shared','tool'].includes(roots.get(id)))
 if(base&&!requested.size&&(!anchored||linked.has('.')))scopedTests=rootToolTests(base,paths,scopeLimits)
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
  // Deployment metadata alone does not establish an application. Keep selection unchanged.
  const configOnly=root==='.'&&rows.size>1&&members.every(p=>p==='vercel.json')
  boundaries.push({root,kind:configOnly?'shared':kind,files:members.length,included,reason})
 }
 const selectedPaths=paths.filter(p=>selected.has(p))
 const structure=[],languages=new Map()
 let protectedFiles=0
 for(const path of selectedPaths){
  if(!sourceFile(path))continue
  if(!sourceAllowed(path,'checkpoint')){protectedFiles++;continue}
  structure.push(path)
  const ext=posix.extname(path).toLowerCase()
  languages.set(ext,(languages.get(ext)||0)+1)
 }
 const inventory={policyExcluded:files.length-paths.length,symbolPolicyExcluded:protectedFiles,
  structuralFiles:structure.length,byExtension:Object.fromEntries([...languages].sort())}
 const report={inventory,mode:all?'all':requested.size?'explicit':linked.size?'recorded':'automatic',
  considered:paths.length,selected:selected.size,excluded:paths.length-selected.size,boundaries}
 if(scopedTests)report.toolTests={listed:scopedTests.declared.size,candidates:scopedTests.files.size}
 return {owner,structure,priority:[...priority].filter(p=>selected.has(p)),report,files:selectedPaths,
  resolve:sourcePathResolver(selectedPaths),include:path=>selected.has(path),
  describe(base,architecture,limits,workerEntries){
   for(const issue of scopeLimits)limits.add(issue)
   const groups=boundaries.filter(b=>b.included)
   if(!base||!groups.length)return
   const read=discoveryReader(base)
   // Bound the secondary projections as well as the original inventory.
   for(const b of groups.slice(0,64)){
    const local=groups.length===1?architecture:architectureProfile(rows.get(b.root).paths,read,limits,workerEntries)
    if(local.roles)b.roles=local.roles
    if(local.viteInputs)b.viteInputs=local.viteInputs
    b.capabilities=local.capabilities
    b.technologies=local.technologies
    if(local.frameworks)b.frameworks=local.frameworks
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
