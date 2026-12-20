// Finding groups are a projection. In particular, scanner limits are not
// conflicts and should not increase the number of failed contracts.
export const categories={
 'missing':'Missing evidence',
 'ambiguous':'Multiple targets',
 'conflict':'Conflicting evidence',
 'limitation':'Scanner limitation'
}
export function category(row){
 if(row.level==='conflict')return 'conflict'
 if(['multiple-targets','wildcard-target'].includes(row.code))return 'ambiguous'
 if(row.code==='scanner-limit')return 'limitation'
 return 'missing'
}
export function contractGroups(findings,limits=[]){
 const groups={missing:0,ambiguous:0,conflict:0,limitation:0}
 for(const row of findings)groups[category(row)]++
 return {findings:groups,limits:limits.length}
}
