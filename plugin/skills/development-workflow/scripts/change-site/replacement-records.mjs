import {projectPath} from './repo-revision.mjs'
import {sourceFile} from './test-sources.mjs'

export const permittedSource=p=>!!p&&p.length<=1024&&projectPath(p)&&(sourceFile(p)||/\.(?:css|scss|vue|svelte|html?)$/i.test(p))

function location(raw){
 if(typeof raw!=='string'||raw.length>1153)return
 const [path,symbol,...extra]=raw.replaceAll('\\','/').replace(/^\.\//,'').split('#')
 if(!permittedSource(path)||extra.length||symbol!==undefined&&!/^[\w$]{1,128}$/.test(symbol))return
 return {path,symbol,ref:symbol?path+'#'+symbol:path}
}

// Earlier projects may keep their own annotations here. Recognize intent
// before checking the enum, so typos never erase a declared transition.
function intended(row){
 if(!row||typeof row!=='object'||Array.isArray(row))return false
 if(Object.hasOwn(row,'disposition'))return true
 if(!Object.hasOwn(row,'from')&&!Object.hasOwn(row,'to'))return false
 return Object.hasOwn(row,'caseIds')||[row.from,row.to].some(p=>typeof p==='string'&&/[\\/.#]/.test(p))
}
function sameFile(a,b){
 return a===b||process.platform==='win32'&&a.toLowerCase()===b.toLowerCase()
}

export function replacementRecords(task){
 const rows=task?.replacements,records=[]
 for(const raw of Array.isArray(rows)?rows:[rows]){
  if(!intended(raw))continue
  const fromRef=location(raw.from),toRef=location(raw.to)
  const disposition=['remove','retain'].includes(raw.disposition)?raw.disposition:undefined
  const reason=typeof raw.reason==='string'?raw.reason.trim():''
  const ids=Array.isArray(raw.caseIds)?raw.caseIds:[]
  const caseIds=[...new Set(ids.filter(id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id)))]
  let problem
  if(!Array.isArray(rows))problem='Use a list of source replacements.'
  else if(!disposition)problem='Specify remove or retain for the source replacement.'
  else if(!fromRef||!toRef)problem='A source path or symbol is outside the supported scope.'
  else if(sameFile(fromRef.path,toRef.path)&&(!fromRef.symbol||!toRef.symbol||fromRef.symbol===toRef.symbol))
   problem='Distinguish old and new implementations by file or by two distinct symbols.'
  else if(disposition==='retain'&&(!reason||/^(?:todo|tbd|pending|n\/a|[-. ]+)$/i.test(reason)))
   problem='Explain the compatibility requirement.'
  const inspectable=!problem
  if(!problem&&(!caseIds.length||ids.length!==caseIds.length))problem='Provide distinct regression or compatibility case IDs.'
  records.push({from:fromRef?.ref,to:toRef?.ref,fromRef,toRef,disposition,reason,caseIds,problem,inspectable})
 }
 return records
}
