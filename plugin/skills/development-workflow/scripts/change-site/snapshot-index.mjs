// Only Studio's read-only exports opt in. Builders and mutable callers never reuse a snapshot.
const snapshots=new WeakMap()
export function registerSnapshot(model){
 snapshots.set(model,{})
 return model
}
export function derived(model,key,create){
 const cache=snapshots.get(model)
 if(!cache)return create(model)
 const r=model.content?.registry
 const old=cache[key]
 if(old&&old.registry===r&&old.revision===r?.revision&&old.entries===r?.entries&&old.links===r?.links&&old.passports===model.content?.passports)return old.value
 const value=create(model)
 cache[key]={registry:r,revision:r?.revision,entries:r?.entries,links:r?.links,passports:model.content?.passports,value}
 return value
}
export const neighbors=model=>derived(model,'neighbors',m=>{
 const index=new Map(),incoming=new Map(),outgoing=new Map(),invalid=[]
 for(const row of m.content?.registry?.entries||[]){
  if(!row?.id||index.has(row.id)){invalid.push(row);continue}
  index.set(row.id,row)
  incoming.set(row.id,[])
  outgoing.set(row.id,[])
 }
 for(const link of m.content?.registry?.links||[]){
  // Older exports can supply links without an entity inventory.
  // Preserve searchable references without inventing an entity for a missing ID.
  if(!incoming.has(link.to))incoming.set(link.to,[])
  if(!outgoing.has(link.from))outgoing.set(link.from,[])
  incoming.get(link.to).push(link)
  outgoing.get(link.from).push(link)
 }
 return {index,incoming,outgoing,invalid}
})
