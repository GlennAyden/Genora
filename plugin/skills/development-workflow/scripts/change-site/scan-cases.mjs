import {discoveryPath,testDeclarations} from './test-sources.mjs'

// Compare a recorded path to the bounded file inventory, never to a
// filesystem search. A shared basename alone does not identify a checkout.
export function sourcePathResolver(files){
 const known=new Set(),suffix=new Map(),cache=new Map()
 for(const path of files){
  if(!discoveryPath(path)||known.has(path))continue
  known.add(path)
  const tail=path.split('/').slice(-2).join('/')
  if(!suffix.has(tail))suffix.set(tail,[])
  suffix.get(tail).push(path)
 }
 return raw=>{
  const path=typeof raw==='string'?raw.split('#')[0].replaceAll('\\','/').replace(/^\.\//,''):''
  if(!discoveryPath(path))return {status:'unknown',reason:'Unsupported or excluded path'}
  if(known.has(path))return {path,basis:'exact'}
  if(!cache.has(path)){
   const tail=path.split('/').slice(-2).join('/')
   const options=(suffix.get(tail)||[]).filter(p=>p.endsWith('/'+path)||path.endsWith('/'+p))
   cache.set(path,options.length===1?{path:options[0],basis:'suffix'}:
    options.length?{status:'ambiguous',reason:'Multiple checkouts match the recorded path'}:
    {status:'missing',reason:'Not present in the selected inventory'})
  }
  return cache.get(path)
 }
}

// Keep recorded bindings separate from inferred links. Reuse the testing
// model's ownership graph, including criteria, nested targets and actions.
export function recordedCases(model,caseInfo,features,resolve){
 const byPath=new Map(),cases=[],owner=new Map()
 for(const f of features)for(const ref of [f.id,...f.screenIds||[],...f.endpointIds||[]]){
  if(!owner.has(ref))owner.set(ref,new Set())
  owner.get(ref).add(f.id)
 }
 for(const c of model?.cases||[]){
  if(!c.testFile)continue
  const {path,basis,status,reason}=resolve(c.testFile)
  const info=caseInfo?.[c.id]
  const ids=info?.featureIds??[c.targetId,...c.relatedIds||[]].flatMap(id=>[...owner.get(id)||[]])
  const result={id:c.id,targetId:c.targetId,featureIds:[...new Set(ids)].sort(),path,
   basis,status:status||'unknown',reason:reason||'File not examined'}
  cases.push(result)
  if(!path)continue
  if(!byPath.has(path))byPath.set(path,[])
  byPath.get(path).push({result,c,regression:!!info?.regression})
 }
 return {cases,byPath}
}

// Match an explicit declaration description or case name once. A matching
// title says nothing about execution, assertion quality or code coverage.
export function reconcileDeclarations(path,body,records){
 if(!/\.[cm]?[jt]sx?$/i.test(path)){
  for(const {result} of records)result.reason='Declaration matching only supports static JS/TS test titles'
  return
 }
 const templates=new Map(),declarations=testDeclarations(body,templates),claimed=new Map()
 for(const {c,result} of records){
  const labels=[c.description,c.name,c.id].filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim())
  const hits=[...new Set(labels.flatMap(name=>declarations.get(name)||[]))]
  const tables=[...new Set(labels.flatMap(name=>templates.get(name)||[]))]
  if(tables.length){
   result.status=hits.length||tables.length>1?'ambiguous':'unknown'
   result.reason='Parameterized title requires review of the individual inputs'
   if(tables.length===1&&!hits.length){
    result.line=tables[0].line
    result.parameterRows=tables[0].rows
   }
  }else if(!hits.length){
   result.status=declarations.size||!body.trim()?'unmatched':'unknown'
   result.reason=declarations.size?'No matching static test title':'No static test declaration found'
  }else if(hits.length>1){
   result.status='ambiguous'
   result.reason='Multiple declarations match the same case'
  }else{
   const [{line,start,rows}]=hits
   result.line=line
   if(rows!==undefined)result.parameterRows=rows
   if(!claimed.has(start))claimed.set(start,[])
   claimed.get(start).push(result)
  }
 }
 for(const group of claimed.values())for(const result of group){
  result.status=group.length===1?'matched':'ambiguous'
  result.reason=group.length!==1?'Multiple cases share one declaration':
   result.parameterRows!==undefined?'Recorded declaration template only. Individual inputs and runs not verified.':'Recorded case and static title'
 }
}
