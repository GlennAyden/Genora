import {routeName} from './ui-labels.mjs'
export const sections=[
 ['Data & Relationships',[
  ['Relasi','Entity registry','Look up IDs and source files.'],
  ['Relasi','Relationships','Follow incoming and outgoing references.'],
  ['Relasi','Source of truth','Find the source that owns each record.'],
  ['Relasi','Data integrity','Review warnings in the index.'],
  ['Relasi','Revision history','See what changed since the last index.'],
  ['Relasi','Compatibility','Check which legacy data Studio can read.']
 ]],
 ['Features & Assets',[
  ['Paspor','Feature Passport','Explore requirements, designs, code, and tests.'],
  ['Paspor','Feature dependencies','See what a feature needs and what relies on it.'],
  ['Paspor','Feature lifecycle','Trace a feature through its recorded stages.'],
  ['Aset','Asset library','Browse indexed files.'],
  ['Aset','Asset usage','Find screens, features, and platforms that use an asset.'],
  ['Aset','Asset integrity','Review missing files, duplicates, and licenses.']
 ]],
 ['Quality & Health',[
  ['Validasi','Testing and coverage','Review tests, results, evidence, and coverage gaps.'],
  ['Kesehatan','Project health','Review check results and blocking findings.'],
  ['Kesehatan','Documentation','Find references and descriptions that need updates.'],
  ['Kesehatan','Architecture','Review dependency issues and skipped files.'],
  ['Kesehatan','Implementation consistency','Check mappings and compare contracts across revisions.'],
  ['Kesehatan','Continuous audit','Inspect the checks for this revision.']
 ]],
 ['Decisions & Knowledge',[
  ['Memori','Decision history','Track status changes and superseding decisions.'],
  ['Memori','Decision rationale','Review context, trade-offs, and consequences.'],
  ['Memori','Rejected alternatives','Find earlier options and reasons for rejection.'],
  ['Memori','Project constraints','See which rules apply and where.'],
  ['Memori','Lessons learned','Connect root causes to fixes and regression tests.'],
  ['Memori','Decision conflicts','Review potentially conflicting proposals.']
 ]],
 ['Impact & Simulation',[
  ['Simulasi','Impact analysis','Select a target and trace its consumers.'],
  ['Simulasi','What-if scenarios','Simulate adding, changing, or removing a dependency.'],
  ['Simulasi','Breaking changes','Find potential compatibility issues.'],
  ['Simulasi','Dependency chains','Distinguish direct and indirect effects.'],
  ['Simulasi','Regression risk','Find related bugs and tests to rerun.'],
  ['Simulasi','Release readiness','Compare current evidence with a proposed change.']
 ]],
 ['Technical & Operations',[
  ['Teknis','Languages','Check import analysis coverage by language.'],
  ['Teknis','Runtimes','Distinguish device, emulator, and contract evidence.'],
  ['Teknis','Distribution','Review artifacts and status for each target.'],
  ['Teknis','Environments','Compare configuration keys without exposing values.'],
  ['Teknis','Monitoring','Review services, incidents, and recovery.'],
  ['Teknis','Security','Inspect control coverage and supporting evidence.']
 ]]
]

// Also indexed by Studio's global search. Topic numbers stay stable across label changes.
const keywords={
 '01':'registry entity entities identifiers ids data and traceability',
 '02':'relationships dependency dependencies api database relasi',
 '03':'ownership code files paths sumber', '04':'warnings data issues', '05':'versions history diff',
 '06':'schema legacy', '07':'features and assets', '08':'dependency dependencies consumers',
 '09':'stage status progress', '10':'icons fonts images files', '11':'references', '12':'licenses duplicates',
 '13':'bug bugs tests regression unit e2e testing and coverage', '14':'quality and project health',
 '15':'docs documents markdown', '16':'dependencies architecture', '17':'semantic diff api database',
 '18':'doctor', '19':'memory and decisions timeline', '21':'rejected options', '23':'bug bugs fixes',
 '25':'api database impact and simulation dependency dependencies', '26':'what if change',
 '27':'api contract', '28':'dependencies dependency', '29':'bug bugs test regression',
 '30':'release gate readiness', '31':'programming languages languages and architecture technical checks code architecture', '32':'native apps devices and runtimes android ios runtime mobile',
 '33':'releases and distribution deploy build distribution', '34':'deploy configuration staging production',
 '35':'operations and monitoring operations and recovery deploy monitoring recovery incident', '36':'security and compliance security privacy permissions'
}
export const directory=sections.map(([title,items],i)=>({
 title,i,items:items.map(([view,name,detail],j)=>{
  const point=String(i*6+j+1).padStart(2,'0')
  return {view,name,detail,point,keywords:keywords[point]||'',href:'?view='+routeName(view==='Paspor'?'Features':view)+'&point='+point}
 })
}))
export function selectedTool(mode,params=new URLSearchParams(location.search)){
 const point=params.get('point')
 const view=mode==='Features'?'Paspor':mode
 return point&&directory.flatMap(g=>g.items).find(t=>t.view===view&&t.point===point)
}
