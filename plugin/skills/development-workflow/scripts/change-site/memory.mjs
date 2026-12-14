export function memory(m){
 const decisions=m.decisions||[],constraints=m.constraints||[],timeline=[],conflicts=[],replacements=Object.create(null)
 const warn=(from,to,reason,kind)=>conflicts.push({from,to,reason,...(kind?{kind}:{})})
 for(const d of decisions){
  for(const event of [...(d.history||[]),d])timeline.push({id:d.id,name:d.name,at:event.at,status:event.status,reason:event.reason||event.rationale})
  if(d.supersedes&&d.status==='Accepted'){
   if(replacements[d.supersedes])warn(d.id,replacements[d.supersedes],'Two accepted replacements for the same decision')
   else replacements[d.supersedes]=d.id
  }
 }
 for(const event of m.events||[])if(event.at)timeline.push({id:event.id,name:event.name,at:event.at,status:event.status||event.toStage,reason:event.reason})
 timeline.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const active=decisions.filter(d=>d.status==='Accepted'&&!replacements[d.id])
 const normalize=s=>String(s??'').trim().toLowerCase()
 const seen=new Set()
 for(const d of decisions){
  if(d.status==='Superseded'&&!replacements[d.id])warn(d.id,d.id,'No accepted replacement recorded')
  if(!d.key||d.value==null||d.value===''||!['Accepted','Proposed'].includes(d.status)||replacements[d.id])continue
  for(const rule of [...active,...constraints]){
   if(rule.id===d.id||rule.value==null||rule.value===''||normalize(rule.key)!==normalize(d.key)||normalize(rule.value)===normalize(d.value))continue
   if(rule.affectedIds?.length&&d.affectedIds?.length&&!rule.affectedIds.some(id=>d.affectedIds.includes(id)))continue
   const key=[rule.id,d.id].sort().join('/')
   if(!seen.has(key))warn(d.id,rule.id,d.key+' · '+d.value+' / '+rule.value+' · review the scope and rationale','values')
   seen.add(key)
  }
 }
 return {timeline,conflicts,replacements}
}
