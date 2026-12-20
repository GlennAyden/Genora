import {validateGraph} from './graph-validation.mjs'
import {checksum} from './checkpoints.mjs'
import {serialize,deserialize} from 'node:v8'

// An inner manifest for derived data inside the authenticated cache. Check the
// complete envelope before decoding any section, including a lazy one.
const schema=1,format='genora-code-graph'
const fields=['project','scope','sources','engine','policy']
const sections=['catalog','relations','impact']
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const validIdentity=x=>x&&fields.every(k=>digest(x[k]))&&typeof x.parser==='string'&&x.parser.length>0&&x.parser.length<160
const validCoverage=x=>x&&Number.isSafeInteger(x.selected)&&x.selected>=0&&Number.isSafeInteger(x.inspected)&&
 x.inspected>=0&&x.inspected<=x.selected&&typeof x.partial==='boolean'&&(x.partial||x.inspected===x.selected)
const stamp=header=>checksum(JSON.stringify(header))
export function graphEnvelope(identity,revision,coverage,values){
 if(!validIdentity(identity)||!digest(revision)||!validCoverage(coverage))throw Error('Missing graph identity.')
 const parts={},inventory={},nodes=new Set()
 for(const name of sections){
  if(!values?.[name]||typeof values[name]!=='object')throw Error('Incomplete graph sections.')
  validateGraph(name,values[name],nodes,coverage)
  const bytes=serialize(values[name])
  parts[name]=bytes
  inventory[name]={bytes:bytes.length,hash:checksum(bytes)}
 }
 const header={format,schema,identity:Object.fromEntries([...fields,'parser'].map(k=>[k,identity[k]])),
  revision,coverage:{selected:coverage.selected,inspected:coverage.inspected,partial:coverage.partial},inventory}
 return {header,generation:stamp(header),parts}
}
export function inspectEnvelope(value,identity){
 const header=value?.header
 if(!header||header.format!==format)return {state:'missing format'}
 if(header.schema!==schema)return {state:'unsupported version'}
 if(!validIdentity(header.identity)||!digest(header.revision)||!validCoverage(header.coverage)||!header.inventory||
    !value.parts||!validIdentity(identity))return {state:'incomplete'}
 for(const k of [...fields,'parser'])if(identity[k]!==header.identity[k])return {state:k+' changed'}
 if(!digest(value.generation)||stamp(header)!==value.generation)return {state:'invalid manifest'}
 for(const name of sections){
  const bytes=value.parts[name],row=header.inventory[name]
  if(!row||!(bytes instanceof Uint8Array)||bytes.length!==row.bytes||checksum(bytes)!==row.hash)return {state:'invalid section'}
 }
 const opened=new Map(),nodes=new Set()
 function read(name){
  if(!sections.includes(name))throw Error('Unknown graph section.')
  if(!opened.has(name)){
   if(name!=='catalog')read('catalog')
   if(checksum(value.parts[name])!==header.inventory[name].hash)throw Error('Graph changed. Run a fresh scan.')
   try{
    const part=deserialize(value.parts[name])
    validateGraph(name,part,nodes,header.coverage)
    opened.set(name,part)
   }catch{throw Error('Invalid graph '+name+'. Run a fresh scan.')}
  }
  return opened.get(name)
 }
 return {state:'ready',header,generation:value.generation,loaded:()=>[...opened.keys()],read}
}
