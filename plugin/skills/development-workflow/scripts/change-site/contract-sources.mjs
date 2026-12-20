import {impactAliases} from './impact-paths.mjs'
import {sourcePathResolver} from './scan-cases.mjs'

// A room may keep a pinned checkout under a versioned subdirectory.
// Match both inventories and verify the bytes before pairing declarations.
// This projection never changes a recorded path or writes to either root.
export function contractSources(root,files,model,inv){
 const candidates=new Set(),limits=new Set()
 const resolve=sourcePathResolver(files)
 const keys=['entities','endpoints','bindings','screens','services','components','implementations']
 const declarations=keys.flatMap(k=>Array.isArray(model[k])?model[k]:[])
 if(inv?.root)for(const entry of declarations){
  const raw=entry.source?.split('#')[0].replaceAll('\\','/')
  if(!raw)continue
  const found=resolve(raw)
  if(found.basis==='suffix')candidates.add(found.path)
 }
 if(!candidates.size)return {model,mappings:[],limits:[]}
 const mappings=impactAliases(root,inv,candidates,files,limits)
 const aliases=new Map(mappings.filter(x=>x.recorded).map(({checkout,recorded})=>[recorded,checkout]))
 const translate=row=>{
  const [path,...fragment]=row.source?.replaceAll('\\','/').split('#')||[]
  if(!aliases.has(path))return row
  return {...row,source:[aliases.get(path),...fragment].join('#')}
 }
 const paired={...model}
 for(const key of keys)if(Array.isArray(model[key]))paired[key]=model[key].map(translate)
 return {model:paired,mappings,limits:[...limits]}
}
