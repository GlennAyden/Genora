import {strictJSON} from './strict-json.mjs'
import {discoveryPath,discoveryReader} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'

const fixture=/(?:^|\/)(?:__tests__|tests?|spec|fixtures?|e2e|__mocks__)\//i
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value)
const segment=/^[\w-][\w.-]*$/
const param=/^:([A-Za-z_]\w{0,63})[+*]?$/

// Output is a declared prefix, never a filesystem read or permission to
// expand the selected products. It may legitimately refer to a build folder.
function outputPath(dir,value){
 if(typeof value!=='string'||!value||value.length>512)return null
 if(value==='.'||value==='./')return dir.slice(0,-1)||'.'
 const relative=value.replace(/^\.\//,'').replace(/\/$/,'')
 if(!relative.split('/').every(s=>segment.test(s))||!sourceAllowed(relative,'checkpoint'))return null
 return dir+relative
}

function localPath(path,names,bind){
 if(typeof path!=='string'||path.length>512||!path.startsWith('/')||path.includes('//'))return false
 if(path==='/')return true
 for(const part of path.slice(1).replace(/\/$/,'').split('/')){
  const key=param.exec(part)?.[1]
  if(!key){
   if(!segment.test(part)||!sourceAllowed(part,'checkpoint'))return false
  }else if(bind){
   if(names.has(key))return false
   names.add(key)
  }else if(!names.has(key))return false
 }
 return true
}

function literal(rule,source){
 // A rule depending on a header, query, cookie or runtime predicate is
 // not unconditional. Do not echo configuration values in diagnostics.
 if(!record(rule)||Object.keys(rule).some(k=>!['source','destination','permanent'].includes(k)))return
 const {source:from,destination:to,permanent}=rule,names=new Set()
 if(permanent!==undefined&&typeof permanent!=='boolean')return
 if(from===to||!localPath(from,names,true)||!localPath(to,names,false))return
 return {from,to,source,confidence:'literal',...(permanent===undefined?{}:{permanent})}
}

export function hostingConfigs(root,inventory,{include=()=>true,limits=new Set()}={}){
 const paths=Array.from(inventory).filter(p=>/(?:^|\/)vercel\.json$/.test(p)&&!fixture.test(p)&&discoveryPath(p)&&include(p))
 if(!paths.length)return []
 if(paths.length>64)limits.add('Vercel project configuration limit reached.')
 const read=discoveryReader(root),configs=[]
 let remaining=4096
 for(const source of paths.slice(0,64)){
  let config
  try{
   config=strictJSON(read(source))
   if(!record(config))throw Error()
  }catch{
   limits.add('A Vercel configuration was unavailable or could not be parsed.')
   continue
  }
  const dir=source.slice(0,-'vercel.json'.length)
  const output=outputPath(dir,config.outputDirectory)
  if(output===null&&config.outputDirectory!=null)limits.add('A hosting output directory needs review.')
  const redirects=[]
  if(config.redirects!==undefined&&!Array.isArray(config.redirects))limits.add('A hosting redirect list needs review.')
  if(Array.isArray(config.redirects))for(const rule of config.redirects){
   if(!remaining){limits.add('Hosting redirect inventory reached 4096 rules.');break}
   remaining--
   const item=literal(rule,source)
   if(item)redirects.push(item)
   else limits.add('Some hosting redirects have conditions or unsupported paths. Review manually.')
  }
  configs.push({source,dir,output,redirects})
 }
 return configs
}
