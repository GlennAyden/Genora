// Only record statically named relation fields on a data write. The field
// is not necessarily the name of the target table. Never serialize values.
const name=x=>!!x&&/^[A-Za-z_$][\w$]{0,95}$/.test(x)
const methods=new Set(['create','createMany','connect','connectOrCreate','update','updateMany','upsert','delete','deleteMany','disconnect','set'])
export function* nestedWrites({words:w,match,lines},index){
 if(!['create','update','upsert'].includes(w[index])||w[index+2]!=='{'||
   !/^(?:db|prisma|database|tx)$/i.test(w[index-4]))return
 const stop=Math.min(index+4096,match.get(index+2)??index)
 function* fields(open){
  const end=Math.min(stop,match.get(open)??open)
  for(let i=open+1;i<end;i++){
   if(i===open+1||w[i-1]===',')yield i
   if(match.get(i)>i)i=match.get(i)
  }
 }
 function* relations(open,condition){
  for(const p of fields(open)){
   if(condition==null&&w.slice(p,p+4).join('')==='...('){
    const end=Math.min(stop,match.get(p+3)??p)
    for(let j=p+4;j<end;j++){
     // In a mixed guard the first && is part of the predicate.
     // Read up to the actual object branch, skipping grouped subexpressions.
     if(w[j]==='?'||w[j]==='&&'&&w[j+1]==='{'){
      if(w[j+1]==='{'&&match.get(j+1)<end)yield* relations(j+1,lines[p])
      break
     }
     if(match.get(j)>j)j=match.get(j)
    }
    continue
   }
   if(!name(w[p])||w[p+1]!==':'||w[p+2]!=='{')continue
   for(const i of fields(p+2)){
    if(!methods.has(w[i])||w[i+1]!==':')continue
    yield [i,{entity:w[p],operation:w[i],line:lines[i],nested:true,
     parentEntity:w[index-2],parentLine:lines[index],
     ...(condition==null?{}:{conditional:true,conditionLine:condition})}]
   }
  }
 }
 for(const i of fields(index+2)){
  if(w[i+1]!==':'||w[i+2]!=='{')continue
  if(w[index]==='upsert'){
   if(['create','update'].includes(w[i]))yield* relations(i+2,lines[i])
  }else if(w[i]==='data')yield* relations(i+2)
 }
}
