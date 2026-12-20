import {sameIdentity,pathInfo,handleInfo} from './file-identity.mjs'
import {closeSync,constants,openSync,readdirSync,readFileSync,realpathSync} from 'node:fs'
import {basename,dirname,join,resolve} from 'node:path'
import {domains} from './document-sources.mjs'
import {parseArgs} from 'node:util'
const stat=file=>pathInfo(file,{throwIfNoEntry:false})
const safeDir=dir=>{
 const s=stat(dir)
 if(!s?.isDirectory()||s.isSymbolicLink())throw Error('Select a real project directory without a link.')
 return realpathSync(dir)
}
function projectRoot(input){
 const dir=safeDir(resolve(input))
 return basename(dir)==='.room'?dirname(dir):dir
}
function read(file,entry){
 if(!entry.isFile()||entry.nlink!==1||entry.size>1024*1024)throw Error('Expected a small, unshared regular file.')
 const fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0))
 try{
  const s=handleInfo(fd)
  if(!s.isFile()||s.nlink!==1||!sameIdentity(s,entry)||s.size!==entry.size)
   throw Error('Source changed. Inspect it before retrying.')
  return readFileSync(fd)
 }finally{closeSync(fd)}
}

const metadata=/^(?:~~~+|```+)(?:genora|gramework)-(?:data|canvas|baseline)\b/m
const scaffold=/^(?:\.git|\.github|\.gitignore|\.gitattributes|\.editorconfig|\.vscode|\.idea|\.DS_Store|AGENTS\.md|README(?:\.md)?|LICEN[CS]E(?:\.(?:md|txt))?)$/i

// A short list of established source locations keeps discovery independent
// of project size. Do not treat application READMEs as competing models.
function sourceKind(dir,room=false){
 const files=readdirSync(dir,{withFileTypes:true})
 const json=files.find(e=>e.name==='studio.json')
 if(json)return json.isFile()?'legacy':'ambiguous'
 let domainCount=0,marker=false
 for(const item of files){
  const name=item.name.toLowerCase()
  if(name!=='index.md'&&!domains.some(d=>name===d+'.md'))continue
  if(!item.isFile())return 'ambiguous'
  if(name!=='index.md')domainCount++
  const file=join(dir,item.name)
  try{
   const text=read(file,stat(file)).toString('utf8').replace(/^\uFEFF/,'')
   if(metadata.test(text)){
    if(name==='index.md'&&/"schemaVersion"\s*:\s*1\b/.test(text)&&/genora-data\b/.test(text))return 'genora'
    marker=true
   }
  }catch{return 'ambiguous'}
 }
 if(marker||domainCount>=2||room&&files.some(e=>e.isFile()&&/\.md$/i.test(e.name)))return 'legacy'
 return room?'ambiguous':null
}

export function detectProject(input){
 const root=projectRoot(input)
 const candidates=[]
 for(const dir of [root,join(root,'.room'),join(root,'docs')]){
  const entry=stat(dir)
  if(!entry)continue
  const room=basename(dir)==='.room'
  if(!entry.isDirectory()||entry.isSymbolicLink()){
   if(room)candidates.push({source:dir,kind:'ambiguous'})
   continue
  }
  const kind=sourceKind(dir,room)
  if(kind)candidates.push({kind,source:dir})
 }
 const unresolved=candidates.length>1||candidates[0]?.kind==='ambiguous'
 if(unresolved)return {kind:'ambiguous',root,source:null,candidates,reason:'Select the intended source explicitly. Resolve linked, unreadable or incomplete project folders first.'}
 if(candidates.length)return {root,...candidates[0],candidates,reason:'Read the existing source in place.'}
 const existing=readdirSync(root).some(name=>!scaffold.test(name))
 return {root,kind:existing?'existing':'new',source:null,candidates,
  reason:existing?'Inspect the permitted source inventory before creating documents.':'Only project setup files were found.'}
}


export {projectRoot,stat,read}
// Conservative entry hints only. The host evaluates intent, authority and scope.
const routes=[
 ['discussion',/\b(diskusi(?:kan)?|bahas dulu|brainstorm|discuss(?:ion)? only|let['’]s discuss)\b/i],
 ['plan',/\b(rencana(?:kan)? saja|buat(?:kan)? (?:rencana|roadmap)|plan only|only plan|planning only)\b/i],
 ['audit',/\b(audit|inspect|check|review|lihat|cek|tinjau|periksa|read.only|tanpa mengubah)\b/i],
 ['import',/\b(import|map|petakan|scan|pindai|mapping|impor)\b/i],
 ['resume',/\b(resume|handoff|lanjutkan|lanjut|continue)\b/i],
 ['fix',/\b(bug|fix|repair|error|regression|perbaiki|perbaikan|rusak)\b/i],
 ['feature',/\b(add|build|implement|implementasikan|buatkan|tambahkan|tambah|tambahkanlah|fitur|feature|develop)\b/i]
]
export function routeTask(kind,task=''){
 const intent=routes.find(([,pattern])=>pattern.test(task))?.[0]||'inspect'
 const workflow=kind==='ambiguous'?'select source':['discussion','plan','audit'].includes(intent)?intent:
  kind==='new'?'init':kind==='existing'||kind==='legacy'&&intent==='import'?'import':intent
 return {workflow,intent,readOnly:true,
  next:({
   discussion:'Clarify the desired outcome in chat. Leave project sources unchanged.',
   plan:'Prepare only the requested plan. Do not initialize a project or implement code.',
   init:'Confirm project scope before project start. Register the first feature and acceptance criteria.',
   import:'Map the permitted sources and review the recorded IDs. Use project start on existing code only for optional static discovery.',
   audit:'Inspect source and evidence without updating files or indexes.',
   resume:'Read the scoped handoff and confirm the revision.',
   fix:'Trace the defect by ID, record a permanent regression test and update affected owners.',
   feature:'Register the feature ID and criteria. Update linked owners, review evidence, then run project check.',
   'select source':'Resolve competing project sources explicitly. No automatic selection.',
   inspect:'Identify the affected ID and intended result before editing.'
  })[workflow]}
}
export function projectProbe([mode,root,...tail]){
 if(!root||!['detect','route'].includes(mode))throw Error('Use project detect|route <project directory>')
 const {values}=parseArgs({args:tail,options:mode==='route'?{task:{type:'string'}}:{}})
 const project=detectProject(root)
 return {project,route:routeTask(project.kind,values.task)}
}
