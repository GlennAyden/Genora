// Build the inventory from shipped package directories, never from project Markdown.
import {dirname,join,relative,resolve} from 'node:path'
import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs'
import {privacyIssues} from './privacy-text.mjs'
import {readJSON,sha} from './runtime-check.mjs'

export const noticeName='THIRD-PARTY-NOTICES.txt'
const legal=/^(?:(?:un)?licen[sc]e(?:-(?:mpl|mit|apache(?:-2\.0)?|bsd))?|copying|notice|third[-_ ]?party[-_ ]?notices?)(?:\.(?:md|txt))?$/i
const keyPattern=/^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+\/)*node_modules\/(?:@[\w.-]+\/)?[\w.-]+$/
function legalFile(file){
 const info=lstatSync(file)
 if(!info.isFile()||info.size>2**21||info.nlink>1)throw Error('Expected a regular attribution file')
 const text=readFileSync(file,'utf8')
 // Published copyright notices can contain author email addresses. Never emit
 // credentials, project paths, or other sensitive markers from an altered package.
 if(/\0|[a-z]:[\\/]Users[\\/]|\/(?:home|Users)\//i.test(text)||
    privacyIssues(text).some(i=>i.category!=='Email address'))throw Error('Review sensitive package attribution')
 return text
}


// Only refer to another license if the publisher's companion package is
// itself shipped with the expected copyright notice and matching metadata.
function sharedLicense(item,entries){
 const {pkg,dir}=item
 if(item.license!=='MIT')return
 if(pkg.name.startsWith('@esbuild/')){
  const source=entries.get('esbuild@'+pkg.version)
  const repo='git+https://github.com/evanw/esbuild.git'
  if(pkg.repository?.url===repo&&source?.pkg.repository?.url===repo&&source.license==='MIT'&&
     source.licenseText?.includes('Copyright (c) 2020 Evan Wallace'))return source.id
 }
 if(item.id==='react-compiler-runtime@1.0.0'&&pkg.repository?.directory==='compiler/packages/react-compiler-runtime'){
  const source=entries.get('react@19.3.1'),copyright='Copyright (c) Meta Platforms, Inc. and affiliates.'
  if(source?.license!=='MIT'||!source.licenseText?.includes(copyright))return
  const file=join(dir,'src','index.ts')
  if(!lstatSync(file,{throwIfNoEntry:false})?.isFile()||relative(file,realpathSync(file)))return
  const heading=readFileSync(file,'utf8').slice(0,512)
  if(heading.includes(copyright)&&heading.includes('MIT license found in the')&&
     heading.includes('LICENSE file in the root directory'))return source.id
 }
}
export function notices(base,lock,keys){
 const root=realpathSync(base),entries=new Map(),gaps=[]
 for(const key of [...new Set(keys)].sort()){
  const spec=lock.packages[key],name=key.split('node_modules/').at(-1)
  if(!spec||!keyPattern.test(key)||key.split('/').some(p=>p==='.'||p==='..'))throw Error('Unrecognized dependency in distribution')
  const dir=join(root,key)
  if(relative(dir,realpathSync(dir)))throw Error('Linked dependency outside the package tree')
  const file=join(dir,'package.json')
  if(!lstatSync(file).isFile())throw Error('Missing attribution metadata')
  const pkg=readJSON(file)
  if(pkg.name!==name||pkg.version!==spec.version||!/^[\w.+-]+$/.test(spec.version))throw Error('Dependency attribution differs from lockfile')
  const id=name+'@'+spec.version
  const declared=spec.license||pkg.license
  let license=typeof declared==='string'&&/^[\w.()+ -]{1,160}$/.test(declared)?declared:null
  const files=readdirSync(dir).filter(f=>legal.test(f)).sort()
  const texts=files.map(f=>[f,legalFile(join(dir,f))]).filter(([,body])=>body.trim())
  const licenseText=texts.find(([f])=>/^(?:copying|(?:un)?licen[sc]e)/i.test(f))?.[1]
  if(!declared&&id==='khroma@2.1.0'&&licenseText?.startsWith('The MIT License (MIT)')&&
     licenseText.includes('Permission is hereby granted'))license='MIT (package license file)'
  const old=entries.get(id)
  if(old&&(old.license!==license||JSON.stringify(old.texts)!==JSON.stringify(texts)))throw Error('Inconsistent duplicate package notices')
  entries.set(id,{id,pkg,dir,texts,license,licenseText})
 }
 const sections=[...entries.keys()].sort().map(id=>{
  const item=entries.get(id),{license,texts,licenseText}=item
  const sibling=!licenseText&&sharedLicense(item,entries)
  if(!license||!licenseText&&!sibling)gaps.push(id)
  const section=[id+' · '+(license||'License undeclared'),...texts.map(([f,body])=>f+'\n'+body)]
  if(sibling)section.push('Shared repository license. See '+sibling+' in these notices.')
  return section.join('\n\n')
 })
 const issues=[...new Set(gaps)].sort()
 const text=['Third-party notices',...(issues.length?['Review missing license declaration or text for '+issues.join(', ')]:[]),
  ...sections].join('\n\n')+'\n'
 return {text,summary:{packages:entries.size,gaps:issues,sha256:sha(text)}}
}

// esbuild input names resolve against its working directory. Only include
// modules contributing bytes to a shipped output, including split JS and CSS.
export function bundleNotices(frontend,metafiles){
 const lock=readJSON(join(frontend,'package-lock.json'))
 const keys=new Set()
 let usesScanner=false
 let base=realpathSync(frontend)
 while(!lstatSync(join(base,'node_modules'),{throwIfNoEntry:false})?.isDirectory()){
  if(dirname(base)===base)throw Error('Missing installed dependencies for attribution')
  base=dirname(base)
 }
 for(const meta of metafiles){
  if(!meta)continue
  for(const output of Object.values(meta.outputs)){
   for(const [input,info] of Object.entries(output.inputs)){
    if(!info.bytesInOutput||input.startsWith('<'))continue
    const file=resolve(input)
    if(file===resolve(frontend,'code-search.mjs'))usesScanner=true
    const path=relative(base,file).replaceAll('\\','/')
    if(!path.startsWith('node_modules/')){
     if(path.includes('/node_modules/'))throw Error('Unexpected module location in bundle')
     continue
    }
    const end=path.lastIndexOf('node_modules/')
    const name=path.slice(end).match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]
    keys.add(path.slice(0,end)+name)
   }
  }
 }
 const result=notices(base,lock,keys)
 if(usesScanner){
  const meta=readJSON(join(frontend,'scanner-distribution.json'))
  const name='SCANNER-NOTICES.md',direct=join(frontend,name)
  const file=lstatSync(direct,{throwIfNoEntry:false})?direct:resolve(frontend,'../../../..',name)
  const info=lstatSync(file,{throwIfNoEntry:false})
  if(!info?.isFile()||info.size>2**21||info.nlink!==1)throw Error('Missing scanner attribution')
  const bytes=readFileSync(file)
  if(sha(bytes)!==meta.notice)throw Error('Scanner attribution mismatch')
  result.text+='\n'+bytes.toString('utf8')
  result.summary.sha256=sha(result.text)
  result.summary.scanner=true
 }
 return result
}
