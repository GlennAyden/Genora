// Use the evaluated gates and technical checks, never the raw count of past runs.
export function targetReadiness(m){
 const c=m.content||{},results=c.environmentResults||[]
 const byPoint=n=>new Map((c.technical?.find(g=>g.point===n)?.items||[]).map(x=>[x.id,x.level]))
 const runtime=byPoint(32),distribution=byPoint(33)
 const releases=m.releases||[],targets=m.targets||[]
 const failures=new Set(['failed','blocked'])
 const platforms=targets.map(t=>{
  const rows=results.filter(x=>x.platformId===t.id&&x.required!==false)
  const packages=releases.filter(r=>r.platformId===t.id)
  const evidence=packages.map(r=>({id:r.id,env:r.environment,status:r.status,level:distribution.get(r.id)}))
  const blocker=(c.findings||[]).some(f=>f.platformId===t.id&&f.blocking&&f.state==='Open')
  const failed=rows.some(x=>failures.has(x.result)||runtime.get(x.runId)==='issue')
  const passed=rows.filter(x=>x.result==='passed').length
  const proven=rows.length>0&&rows.every(x=>x.result==='passed'&&runtime.get(x.runId)==='verified')
  const state=failed||blocker?'Blocked':!rows.length?'Not assessed':proven?'Evidence verified':'Needs verification'
  return {id:t.id,name:t.name||t.platform||t.id,passed,total:rows.length,state,evidence}
 })
 return {platforms,targets,releases,results,failures,distribution,runtime}
}
