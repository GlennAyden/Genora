export function measurement(value,unit,fallback='Not measured'){
 const text=String(value??'').trim()
 if(!text)return fallback
 const suffix=String(unit??'').trim()
 if(!suffix||!/^[-+]?\d+(?:[.,]\d+)?$/.test(text))return text
 return /^(?:percent|%)$/i.test(suffix)?text+'%':text+' '+suffix
}

// Screens with explicit trace links must not inherit every requirement of the feature.
export function relatedScreens(screens,r,feature){
 const ids=new Set(r.criterionIds)
 return screens.filter(s=>{
  if(s.ambiguous||!s.id)return false
  const reqs=s.requirementIds||[],criteria=s.criterionIds||[]
  if(reqs.length||criteria.length)return reqs.includes(r.id)||criteria.some(id=>ids.has(id))
  return feature?.screenIds.includes(s.id)
 })
}
