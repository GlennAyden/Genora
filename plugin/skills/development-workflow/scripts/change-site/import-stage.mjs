import {readFileSync,writeFileSync,readdirSync,lstatSync,mkdirSync,mkdtempSync,renameSync,rmSync,realpathSync} from 'node:fs'
import {dirname,join,relative,basename} from 'node:path'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {project,fence,owners} from './project.mjs'
import {projectDestination} from './project-destination.mjs'
import {within,sourceAllowed} from './source-policy.mjs'
import {inventory} from './inventory.mjs'
import {strictJSON} from './strict-json.mjs'

// Edit only field owners in a new tree. Preserve narrative, unknown keys,
// assets, domain boundaries and the original order of multiple data blocks.
export function conversions(input,changes){
 const updates=new Map(),edits=new Map(),pending=new Set(Object.keys(changes))
 function replace(block,data){
  const {file,range}=block
  const rows=edits.get(file)||[]
  rows.push({range,data})
  edits.set(file,rows)
 }
 if(input.canvasBlock&&pending.delete('screens'))replace(input.canvasBlock,changes.screens)
 for(const block of input.dataBlocks){
  if(!block.fields.some(f=>pending.has(f)))continue
  const data=JSON.parse(input.inputs.get(block.file).slice(...block.range))
  for(const f of block.fields)if(pending.delete(f))data[f]=changes[f]
  replace(block,data)
 }
 for(const [file,rows] of edits){
  let text=input.inputs.get(file)
  const eol=text.includes('\r\n')?'\r\n':'\n'
  for(const {range:[a,b],data} of rows.sort((a,b)=>b.range[0]-a.range[0]))
   text=text.slice(0,a)+JSON.stringify(data,null,2).replaceAll('\n',eol)+eol+text.slice(b)
  updates.set(file,text)
 }
 if(input.legacy&&pending.size){
  const old=strictJSON(readFileSync(input.legacy,'utf8').replace(/^\uFEFF/,''),input.legacy)
  for(const field of pending)old[field]=changes[field]
  updates.set(input.legacy,JSON.stringify(old,null,2)+'\n')
 }else{
  const additions=new Map()
  for(const field of pending){
   const domain=field==='screens'?'experience':Object.keys(owners).find(k=>owners[k].includes(field))
   if(!domain)throw Error('No field owner for '+field)
   const file=input.files.find(f=>[domain+'.md',domain+'/readme.md'].includes(relative(input.root,f).replaceAll('\\','/').toLowerCase()))||join(input.root,domain==='index'?'INDEX.md':domain+'.md')
   const key=field==='screens'?'canvas':domain
   if(!additions.has(key))additions.set(key,{file,domain,data:{}})
   additions.get(key).data[field]=changes[field]
  }
  for(const [key,{file,domain,data}] of additions){
   const text=updates.get(file)??input.inputs.get(file)??'# '+domain+'\n'
   const extra=key==='canvas'?fence('canvas',data.screens):fence('data',data)
   updates.set(file,text+('\n\n'+extra).replaceAll('\n',text.includes('\r\n')?'\r\n':'\n'))
  }
 }
 return updates
}
export function confirmationToken({confirm,...preview},changes){
 return createHash('sha256').update(JSON.stringify([preview,changes])).digest('hex')
}

export function stageImport(input,inv,plan,destination,confirm){
 if(!confirm||confirm!==plan.preview.confirm||confirm!==confirmationToken(plan.preview,plan.changes))throw Error('Preview the current import and confirm its exact token.')
 const target=projectDestination(destination),parent=realpathSync(dirname(target))
 if(basename(target)!=='.room'||within(input.root,parent)||lstatSync(target,{throwIfNoEntry:false}))throw Error('Choose a separate, unused .room in an existing directory.')
 if(inv.integrity?.blocked)throw Error('Resolve index integrity before conversion.')
 inv.verifySource()
 const edits=conversions(input,plan.changes)
 const temp=mkdtempSync(join(parent,'.genora-import-')),out=join(temp,'.room')
 let copied=0,excluded=0
 function copy(dir,dest){
  mkdirSync(dest)
  for(const name of readdirSync(dir)){
   const src=join(dir,name),to=join(dest,name),stat=lstatSync(src)
   const rel=relative(input.root,src)
   if(!sourceAllowed(rel,'checkpoint')){excluded++;continue}
   if(stat.isSymbolicLink()||stat.isFile()&&stat.nlink!==1||!within(input.root,realpathSync(src)))throw Error('Unsupported project link')
   if(stat.isDirectory())copy(src,to)
   else if(stat.isFile()){
    writeFileSync(to,edits.get(src)??readFileSync(src),{flag:'wx'})
    edits.delete(src)
    copied++
   }else throw Error('Unsupported project file')
  }
 }
 try{
  copy(input.root,out)
  for(const [file,text] of edits){
   const rel=relative(input.root,file)
   if(!sourceAllowed(rel,'checkpoint')||lstatSync(file,{throwIfNoEntry:false}))throw Error('Unsafe or changed owner')
   writeFileSync(join(out,rel),text,{flag:'wx'})
  }
  const staged=project(out),model=staged.render()
  const check=inventory(staged,model)
  const byId=new Map(check.docs.map(d=>[d.id,d.path]))
  const byPath=new Map(check.assets.map(a=>[a.path,a.hash]))
  if(!isDeepStrictEqual(staged.model,{...input.model,...plan.changes})||
    inv.docs.some(d=>byId.get(d.id)!==d.path)||
    inv.assets.some(a=>a.hash&&byPath.get(a.path)!==a.hash))
   throw Error('Conversion would lose records, documentation or assets.')
  for(const edit of plan.preview.migration?.files||[]){
   if(!sourceAllowed(edit.path,'checkpoint'))throw Error('Invalid staged path')
   const bytes=readFileSync(join(out,edit.path))
   if(createHash('sha256').update(bytes).digest('hex')!==edit.after)throw Error('Staged files differ from preview')
  }
  inv.verifySource()
  if(lstatSync(target,{throwIfNoEntry:false}))throw Error('Destination changed')
  renameSync(out,target)
  return {target,copied,excluded,status:'staged',sourceRevision:inv.revision,preserved:{documents:inv.docs.length,assets:byPath.size},recovery:plan.preview.migration?.safeguards.recovery,next:'Review the copy with its matching checkout, then update its index and run content accept.'}
 }finally{rmSync(temp,{recursive:true,force:true})}
}
