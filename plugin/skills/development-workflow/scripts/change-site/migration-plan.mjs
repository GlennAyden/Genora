import {relative} from 'node:path'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {adaptiveDocuments} from './adaptive-documents.mjs'
import {conversions} from './import-stage.mjs'

const hash=value=>createHash('sha256').update(value).digest('hex')
export function sourceProfile(model,docs){
 const schema=model.schemaVersion??null
 const legacy=docs.some(d=>/^(system|foundation)\//i.test(d.path))
 const domains=docs.some(d=>/^(product|experience|engineering|delivery|validation|operations)(?:\/|\.md$)/i.test(d.path))
 return {schema,format:schema?'structured':legacy?'legacy package':'legacy',
  layout:domains&&legacy?'mixed':domains?'domains':legacy?'numbered':'custom',
  standards:model.standardsVersion??null,architecture:model.architectureVersion??null}
}

// Produce a compact, reproducible preview of exactly the owner edits the
// staging operation would write. No text, credentials or absolute paths.
export function migrationPlan(input,inv,changes){
 const from=sourceProfile(input.model,inv.docs)
 from.storage=input.legacy?(input.canvasBlock||input.dataBlocks.length?'mixed':'studio.json'):'markdown'
 const docs=adaptiveDocuments(input,inv)
 const edits=conversions(input,changes)
 const files=[...edits].map(([file,text])=>{
  const before=existsSync(file)?readFileSync(file):null
  const path=relative(input.root,file).replaceAll('\\','/')
  if(path.startsWith('../')||path.includes(':'))throw Error('Migration target must be inside the source tree')
  return {path,action:before?'update':'create',before:before?hash(before):null,after:hash(text)}
 }).sort((a,b)=>a.path.localeCompare(b.path,'en'))
 const fields=Object.keys(changes).sort().map(field=>{
  const before=input.model[field],after=changes[field]
  if(!Array.isArray(after))return {field,action:before===undefined?'set':'update'}
  let updated=0
  for(let i=0;i<Math.min(before?.length||0,after.length);i++)if(!isDeepStrictEqual(before[i],after[i]))updated++
  return {field,existing:before?.length||0,proposed:after.length,updated}
 })
 const integrity=inv.integrity?.blocked
 const status=integrity?'blocked':!files.length?'unchanged':'preview'
 return {status,from,to:{schema:changes.schemaVersion??from.schema,storage:from.storage},...docs,files,fields,
  sourceRevision:inv.revision,writes:0,
  safeguards:{mode:'separate copy',sourcePreserved:true,protectedPaths:'excluded',
   recovery:'Keep the original workspace active. Reopen the unchanged source to discard the staged result.'},
  steps:integrity?['Resolve index integrity before staging.']:!files.length?[]:[
   'Review file changes, document matches and pending decisions.',
   'Confirm this revision and stage into a new .room outside the source.',
   'Check preserved IDs and assets, review exclusions and reconcile the copy with its checkout.',
   'Update the copy index and check acceptance before any switch.']}
}
