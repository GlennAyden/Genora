// Advisory only. Changing files or closing an iteration never creates a release.
export function recommend(version,phase,...impacts){
 const parts=version?.split('.')??[]
 const levels=['none','fix','feature','breaking']
 if(parts.length!==3||parts.some(x=>! /^(0|[1-9]\d*)$/.test(x))||
    !['open','next'].includes(phase)||!impacts.length||impacts.some(x=>!levels.includes(x)))
  throw Error('version X.Y.Z open|next none|fix|feature|breaking [dampak...]')
 const level=Math.max(...impacts.map(x=>levels.indexOf(x)))
 const number=parts.map(BigInt),index=3-level
 if(level){
  number[index]++
  for(let i=index+1;i<3;i++)number[i]=0n
 }
 const reason=['Tidak ada perubahan yang memerlukan rilis.','Perbaikan kompatibel.','Kemampuan baru yang kompatibel.','Kontrak lama tidak lagi kompatibel.']
 const hold=phase==='open'||level===0
 return {current:version,phase,impact:levels[level],decision:hold?'HOLD':['','PATCH','MINOR','MAJOR'][level],
  recommended:hold?version:number.join('.'),reason:(phase==='open'?'Iterasi masih berjalan. Pertahankan versi kerja. ':'')+reason[level]}
}
