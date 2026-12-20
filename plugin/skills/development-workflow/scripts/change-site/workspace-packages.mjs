import {posix} from 'node:path'
import {discoveryReader} from './test-sources.mjs'
import {strictJSON} from './strict-json.mjs'

const valid=/^(?:@[a-z\d_-][a-z\d._-]*\/)?[a-z\d_-][a-z\d._-]*$/i
const exact=/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/
const issue=(reason,reasonCode,status='unsupported')=>({status,reason,reasonCode})
const ancestors=function*(file){
 for(let dir=posix.dirname(file);;dir=posix.dirname(dir)){
  yield dir
  if(dir==='.')break
 }
}
function member(anchor,dir,patterns){
 const rel=posix.relative(anchor,dir)
 return rel&&!rel.startsWith('..')&&patterns.some(pattern=>{
  if(typeof pattern!=='string')return false
  const parts=pattern.replace(/^\.\//,'').replace(/\/$/,'').split('/')
  const actual=rel.split('/')
  return parts.length===actual.length&&parts.every((x,i)=>x==='*'||x===actual[i])
 })
}
// Resolve only declared local packages. No npm resolution, lifecycle scripts,
// lockfile fetches or reads outside the caller's inventory.
export function workspacePackages(root,known,included,limits){
 let declarations
 function load(){
  const files=[...known].filter(p=>posix.basename(p)==='package.json'&&included(p)).sort()
  const rows=new Map()
  if(!files.length)return rows
  if(files.length>256){limits.add('Local package manifest limit reached.');return rows}
  const read=discoveryReader(root,{byteLimit:2*1024*1024})
  for(const file of files){
   try{
    const m=strictJSON(read(file))
    if(!m||typeof m!=='object'||Array.isArray(m))throw Error()
    rows.set(posix.dirname(file),m)
   }catch{limits.add('Incomplete package inventory. Local packages remain unresolved.');return new Map()}
  }
  return rows
 }
 return (from,name)=>{
  if(!root||!valid.test(name)||name.length>214)return
  declarations??=load()
  const dirs=[...ancestors(from)],local=dirs.find(d=>declarations.has(d))
  if(!local||dirs.some(d=>known.has(posix.join(d,'package.json'))&&!included(posix.join(d,'package.json'))))return
  const pkg=declarations.get(local)
  const spec=[pkg.dependencies,pkg.optionalDependencies,pkg.devDependencies,pkg.peerDependencies]
    .find(v=>v&&Object.hasOwn(v,name))?.[name]
  if(typeof spec!=='string')return
  const alias=spec.match(/^npm:(.+)@([^@]+)$/)
  const target=alias?.[1]||name
  if(!valid.test(target))return
  const path=spec.match(/^(?:file|link):([a-z\d_./-]+)$/i)
  let candidates=[]
  if(path){
   const dir=posix.join(local,path[1]).replace(/\/$/,'')
   if(declarations.has(dir))candidates=[dir]
  }else{
   const anchor=dirs.find(d=>declarations.get(d)?.workspaces)
   const ws=declarations.get(anchor)?.workspaces
   const patterns=Array.isArray(ws)?ws:ws?.packages
   if(Array.isArray(patterns)&&patterns.length<=256&&(anchor===local||member(anchor,local,patterns)))
    candidates=[...declarations.keys()].filter(d=>member(anchor,d,patterns)&&declarations.get(d).name===target)
  }
  if(!candidates.length)return path||spec.startsWith('workspace:')?
   issue('Declared local package unavailable in scope','not-in-inventory','missing'):undefined
  const range=(alias?.[2]||spec).replace(/^workspace:/,'')
  const compatible=candidates.filter(d=>path||['*','^','~'].includes(range)&&spec.startsWith('workspace:')||
    exact.test(range)&&declarations.get(d).version===range)
  if(!compatible.length)return issue(exact.test(range)?'Local package version differs':'Unsupported local version range',
   exact.test(range)?'package-version':'package-range')
  if(compatible.length!==1)return issue('Multiple local package declarations match','multiple-targets','ambiguous')
  const dir=compatible[0],row=declarations.get(dir)
  const value=typeof row.exports==='object'&&row.exports!==null?row.exports['.']:row.exports
  const entry=row.exports!==undefined?value:row.main??'index'
  if(typeof entry!=='string'||!/^[\w./-]{1,300}$/.test(entry)||entry.startsWith('/')||entry.split('/').includes('..'))
   return issue('Conditional or unsupported package entry','package-entry')
  const version=typeof row.version==='string'&&exact.test(row.version)?row.version:undefined
  return {target:posix.join(dir,entry),meta:{manifest:posix.join(dir,'package.json'),consumer:posix.join(local,'package.json'),
   name:typeof row.name==='string'&&valid.test(row.name)?row.name:target,version,alias:name!==target?name:undefined,optional:!!pkg.optionalDependencies?.[name]}}
 }
}
