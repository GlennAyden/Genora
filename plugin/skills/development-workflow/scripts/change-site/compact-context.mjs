import {compactWarnings} from './compact-warnings.mjs'
import {tokens} from './context-lib.mjs'

export function compactSummary(data,mode,referenceIssues,integrity){
 const {warnings,featureCandidates,sourceScope,domains,metrics,focus,...rest}=data
 const counts=mode==='project'?{featureCandidates:featureCandidates?.length,domains:domains?.length}:undefined
 return {...rest,integrity,...compactWarnings(warnings,referenceIssues),summaryCounts:counts,
  fullTokens:tokens(JSON.stringify(data)),expand:'Repeat without --compact for full detail.'}
}
export function compactIndex(rows,mode){
 const grouped=new Map()
 for(const row of rows){
  const file=row.source.slice(0,row.source.lastIndexOf(':'))
  if(!grouped.has(file))grouped.set(file,{file,id:row.id,domain:row.domain,parts:0,tokens:0})
  const group=grouped.get(file)
  group.parts++
  group.tokens+=row.tokens
 }
 return {mode,sections:rows.length,files:[...grouped.values()],
  expand:'Use --file <path> without --compact for matching headings, or context read <folder> <path> --section <title>.'}
}
