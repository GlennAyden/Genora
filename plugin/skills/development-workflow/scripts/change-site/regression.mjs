// Closing a defect requires a persistent, runnable case and current evidence.
export function regression(finding,inv,verified,rows=[]){
 const id=finding.regressionCaseId
 const test=inv.nodes.get(id)?.item
 const missing=[]
 if(!test)missing.push('Kasus regresi')
 else{
  if(!['unit','integration','e2e','api','database'].includes(test.kind))missing.push('Jenis tes otomatis')
  else if(test.kind!=='unit'&&!test.testReason)missing.push('Alasan tes lintas komponen')
  if(!test.reproduction)missing.push('Pemicu bug')
  if(!test.testCommand)missing.push('Perintah tes')
  if(!inv.owned.get(id)?.some(([key,value])=>key==='testFile'&&value))missing.push('Berkas tes permanen')
  if(inv.sources?.sourceByCase?.get(id)==='empty')missing.push('Test file contains no test code')
  if(inv.architecture?.issues.some(i=>i.targetId===id&&['test-path','layout'].includes(i.kind)))missing.push('Lokasi tes')
  if(!verified.has(id)){
   const gaps=rows.filter(x=>x.caseId===id&&x.required&&x.result!=='passed'&&x.platformId)
   if(!gaps.length)missing.push('Bukti lulus terbaru')
   for(const gap of gaps)missing.push('Bukti lulus '+[gap.platformId,gap.device,gap.environment].join(' · '))
  }
 }
 return {caseId:id,file:test?.testFile,kind:test?.kind,missing}
}
