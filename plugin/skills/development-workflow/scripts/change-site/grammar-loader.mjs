import {createHash} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {Language} from 'web-tree-sitter'
import {grammarFiles} from './grammar-inventory.mjs'
const spec=JSON.parse(readFileSync(new URL('scanner-distribution.json',import.meta.url)))

export function grammarLoader(base=import.meta.url){
 const available=new Map()
 async function load(name){
  const file='tree-sitter-'+name+'.wasm'
  if(!grammarFiles.includes(file))throw Error('Unlisted parser')
  const url=new URL(file,base)
  if(!lstatSync(url).isFile())throw Error('Missing grammar')
  const raw=readFileSync(url)
  if(createHash('sha256').update(raw).digest('hex')!==spec.grammars[file])throw Error('Invalid grammar')
  return Language.load(raw)
 }
 return name=>{
  if(!available.has(name))available.set(name,load(name))
  return available.get(name)
 }
}
