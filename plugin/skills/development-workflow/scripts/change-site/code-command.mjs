import {hash} from './context-lib.mjs'
import {peerContract} from './graph-peer.mjs'
import {codeContext} from './code-context.mjs'
import {detectProject} from './project-entry.mjs'
import {scanInputs} from './project-workflow.mjs'
import {scanProject} from './scan-project.mjs'
import {searchCode} from './code-search.mjs'
import {codePaths} from './code-paths.mjs'
import {queryImpact} from './code-impact.mjs'
import {graphSession} from './graph-session.mjs'
import {codeIndex} from './code-index.mjs'

export function codeCommand(root,query,v){
 if(v.baseline!==undefined&&(!v.delta||!v.revision||!/^[a-f0-9]{64}$/.test(v.baseline)))throw Error('Use --baseline with --delta and --revision.')
 if(!query.trim())throw Error('Provide a Genora ID, symbol, file or search term.')
 const info=detectProject(root)
 if(info.kind==='ambiguous')throw Error('Resolve the project boundary before searching.')
 const {loaded,opts}=scanInputs(info,v.product)
 const cached=graphSession(info.root,opts,loaded?.inv,{readOnly:true,enabled:!v['no-index']}).load(query,v)
 const scan=cached.scan??scanProject(info.root,{...opts,recordedInventory:loaded?.inv})
 loaded?.inv.verifySource()
 const index=cached.index??codeIndex(scan,undefined,opts.model,info.root,loaded?.inv.revision)
 if(!v.delta&&v.revision&&v.revision!==index.revision)throw Error('Code evidence changed. Search again before using prior results.')
 if(v.offset&&!/^\d{1,7}$/.test(v.offset))throw Error('Use a nonnegative offset.')
 const cursor=n=>n+'.'+hash(JSON.stringify([1,index.revision,query,n,v.product,v.location,v.language,v.entity,v['in-product'],
  v.to,v.mode,v.kind,v.depth,v.direction,!!v.impact,v.peer])).slice(0,32)
 const page=v.cursor===undefined?0:Number(String(v.cursor).split('.')[0])
 if(v.cursor!==undefined&&(!Number.isInteger(page)||page<1||page>250000||v.offset!==undefined||cursor(page)!==v.cursor))
  throw Error('Cursor does not match this revision or selection. Restart without --cursor or --offset.')
 const offset=page*40+Number(v.offset||0)
 const result=searchCode(index,query,{...v,offset,edgeOffset:page*40})
 result.lookup=cached.index?{source:'verified index',generation:cached.generation,sections:cached.sections,pages:cached.pages}:
  {source:'live scan',reason:cached.state}
 if(v.to!==undefined){
  const target=searchCode(index,v.to,{offset:page*40})
  if(!target.selected)result.target={status:target.status,matches:target.matches,total:target.total}
  else if(result.selected)result.trace=codePaths(index,result.selected.id,target.selected.id,{...v,page})
 }else if(v.kind||v.direction||v.mode||v.depth)throw Error('Path options require --to.')
 if(v.peer!==undefined){
  if(v.budget!==undefined||v.delta)throw Error('Use the full response for peer comparison.')
  result.peerContract=peerContract(info.root,loaded,result.selected?.id,v.peer)
 }
 if(v.impact&&result.selected)result.impact=queryImpact(index,scan,result.selected,loaded,page)
 if(!Number(v.offset)&&(result.next||result.incomingOmitted||result.outgoingOmitted||result.unresolvedOmitted||
  result.trace?.more||result.target?.total>(page+1)*40||result.impact?.total>(page+1)*240))result.nextCursor=cursor(page+1)
 return v.budget!==undefined||v.delta?codeContext(result,scan,loaded,{...v,query}):result
}
