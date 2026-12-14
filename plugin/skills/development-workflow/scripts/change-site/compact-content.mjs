import {compactWarnings} from './compact-warnings.mjs'

// Only project the existing lookup and audit results. Filters narrow navigation,
// never the project-wide integrity report, open blockers or stale evidence.
function risks(data){
 const blockers=(data.findings||[]).filter(x=>x.blocking&&x.state==='Open')
 const unmet=(data.environmentResults||[]).filter(x=>x.required&&x.result!=='passed')
 return {
  staleEvidence:data.staleEvidence,
  openBlockers:blockers.map(({id,targetId,priority})=>({id,targetId,priority})),
  unmetRequiredResults:unmet,
  architectureIssues:data.architecture?.issues?.length
 }
}

export function compactLookup(result,inv,content,filter){
 const {id}=result
 const direct=result.links.filter(edge=>edge.from===id||edge.to===id)
 const ids=new Set(direct.flatMap(e=>[e.from,e.to]))
 const neighbors=result.related.filter(x=>ids.has(x.id))
 const types=[...new Set(neighbors.map(x=>x.type))].sort()
 if(filter!==undefined&&(!filter||!inv.entries.some(x=>x.type===filter)))
  throw Error('Unknown entity type. Direct types available: '+types.join(', '))
 const related=filter?neighbors.filter(x=>x.type===filter):neighbors
 const visible=new Set([id,...related.map(x=>x.id)])
 const links=direct.filter(e=>visible.has(e.from)&&visible.has(e.to))
 const totals={related:result.related.length,links:result.links.length,directRelated:neighbors.length,directLinks:direct.length}
 return {...result,related,links,totals,types,filter,
  partial:related.length<totals.related||links.length<totals.links,
  revision:inv.revision,integrity:inv.integrity,...compactWarnings(inv.warnings),...risks(content),
  readiness:content.features?.find(x=>x.id===id)?.readiness,
  scope:'Direct relationships only. Risks are project-wide. Unmapped dependencies may be missing.',
  expand:'Remove --filter for all direct types or omit both --compact and --filter for full lookup. Use content impact for dependent tests.'}
}

const allowed=['sourceScope','referenceWarnings','coverage','delta','environmentResults','evidenceState','verifiedCriteria','findings','readiness','featureCandidates','testing','passports','assets','technical','memory','health','architecture','warnings','projectReadiness','integrity','counts','capabilities']
export function compactAudit(result,referenceIssues,section){
 const sections=allowed.filter(k=>Object.hasOwn(result,k)&&result[k]!==undefined)
 if(section!==undefined&&!sections.includes(section))throw Error('Unknown or unavailable audit section. Choose: '+sections.join(', '))
 const {project,title,schemaVersion,standardsVersion,revision,counts,integrity,projectReadiness,coverage}=result
 const summary={project,title,schemaVersion,standardsVersion,revision,counts,integrity,projectReadiness,coverage,
  ...risks(result),...compactWarnings(result.warnings,referenceIssues),partial:true,sections,
  expand:'Add --section <field> for one section or omit --compact and --section for the full audit.'}
 if(section!==undefined)summary[section]=result[section]
 return summary
}
