import {changeScope} from './change-scope.mjs'

export function passports(m,inv,features){
 const result=Object.create(null)
 for(const f of features){
  const scope=changeScope(m,inv,[f.id])
  const subjects=new Set(Object.entries(scope).flatMap(([k,ids])=>['code','domains','documents','targets'].includes(k)?[]:ids))
  const events=(m.events||[]).filter(e=>e.affectedIds.some(id=>subjects.has(id))).map(e=>e.id)
  const related=items=>(items||[]).filter(x=>x.affectedIds?.some(id=>subjects.has(id))||subjects.has(x.findingId)).map(x=>x.id)
  const assetIds=(m.content.assets||[]).filter(asset=>asset.featureIds.includes(f.id)).map(asset=>asset.id)
  result[f.id]={scope,dependsOn:f.dependsOn||[],consumers:features.filter(x=>x.dependsOn?.includes(f.id)).map(x=>x.id),assetIds,events,
   decisions:related(m.decisions),constraints:related(m.constraints),lessons:related(m.lessons)}
 }
 return result
}
