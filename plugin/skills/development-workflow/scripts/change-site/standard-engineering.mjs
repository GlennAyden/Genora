export function checkEngineering(m,nodes,warnings,rules){
 for(const op of m.endpoints||[]){
  for(const key of rules.interfaceFields[op.kind]){
   if(!op[key]?.trim())warnings.push(op.id+' · lengkapi '+key)
  }
 }
 for(const entity of m.entities||[]){
  const cols=new Set()
  for(const col of entity.columns||[]){
   if(cols.has(col.name))throw Error(entity.id+' · kolom ganda '+col.name)
   cols.add(col.name)
   if(col.references){
    const [id,name,...extra]=col.references.split('.')
    const table=nodes.get(id)
    if(extra.length||table?.type!=='entities'||!table.item.columns?.some(c=>c.name===name))
     throw Error(entity.id+' · tujuan foreign key tidak ditemukan '+col.references)
   }
  }
  for(const key of entity.primaryKey||[])if(!cols.has(key))throw Error(entity.id+' · primary key tidak ditemukan '+key)
 }
}
