// Folder names can contain a dot. They are never resolved as filesystem paths here.
export const packageId=id=>typeof id==='string'&&/^[\w.-]{1,160}$/.test(id)&&id!=='.'&&id!=='..'

// Resolve a legacy change number only at a folder boundary. A CHG-002
// request cannot select CHG-0021 or silently choose between two packages.
export function resolvePackage(ids,query,limited=false){
 if(typeof query!=='string'||!query.trim())return null
 const key=query.trim(),folded=key.toLowerCase()
 const names=new Set(ids)
 if(names.has(key))return key
 if(limited)throw Error('Incomplete change inventory. Use an exact package ID.')
 const candidates=[...names].filter(id=>typeof id==='string')
 let hits=candidates.filter(id=>id.toLowerCase()===folded)
 if(!hits.length&&/^chg-\d+$/.test(folded))
  hits=candidates.filter(id=>id.toLowerCase().startsWith(folded+'-')&&id.length>folded.length+1)
 if(hits.length>1)throw Error('ID ambigu · '+key+' · '+hits.sort().join(', '))
 return hits[0]??null
}
