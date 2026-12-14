// Only group known reference diagnostics from the document reader. Other
// warnings, including integrity, permissions and release blockers, stay visible.
const kinds=new Map([['Berkas tidak ditemukan','missing-file'],['Bagian tujuan tidak ditemukan','missing-section'],['Sertakan dokumen ini dengan --reference','external-document']])
export function compactWarnings(messages=[],references){
 const warnings=[],groups=new Map(),unique=new Set(messages)
 let grouped=0
 for(const message of unique){
  const ref=references?.get(message),type=kinds.get(ref?.reason)
  if(!type){warnings.push(message);continue}
  const key=JSON.stringify([type,ref.source])
  if(!groups.has(key))groups.set(key,{type,source:ref.source,count:0,example:ref.href})
  groups.get(key).count++
  grouped++
 }
 return {warnings,warningSummary:{total:messages.length,unique:unique.size,grouped,groups:[...groups.values()],
  ...(grouped?{requiresReview:true,expand:'Repeat without --compact to inspect all references.'}:{})}}
}
