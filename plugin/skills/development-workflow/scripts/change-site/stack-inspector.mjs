const list=value=>Array.isArray(value)?value:[]
const location=r=>typeof r.path==='string'?r.path+(Number.isSafeInteger(r.line)?':'+r.line:''):''
const observation=row=>({
 label:row.role?row.role==='client'?'Client request':['Handler',row.outcome,row.status&&'HTTP '+row.status].filter(Boolean).join(' · '):row.action||'Query',
 confidence:row.confidence||(row.role?'observed':'candidate'),
 source:location(row),columns:list(row.columns),
 ...(row.helperPath?{helper:location({path:row.helperPath,line:row.helperLine})}:{})
})

// Evidence belongs to an operation, not necessarily to a particular passage
// through a handler. Never infer execution order, authorization or a live run.
export function inspectStep(operation,step,contracts={}){
 const observed=[]
 if(step.kind==='query'&&step.entityId){
  for(const row of list(contracts.storage)){
   if(row.operationId!==operation.id||row.entityId!==step.entityId||row.confidence==='recorded')continue
   if(step.action&&row.action!==step.action)continue
   observed.push(observation(row))
  }
 }
 const role=step.kind==='request'?'client':['handler','response'].includes(step.kind)?'handler':null
 if(role)for(const row of list(contracts.http))
  if(row.operationId===operation.id&&row.role===role)observed.push(observation(row))
 const findings=list(contracts.findings).filter(f=>list(f.ids).includes(operation.id))
 return {observed,findings,scope:contracts.scope}
}

export function columnUse(model,entity,field,contracts={}){
 const declared=new Set(model.related(entity.id).endpoints.map(x=>x.id))
 const byOperation=new Map()
 for(const row of list(contracts.storage)){
  if(row.entityId!==entity.id||!row.operationId||row.confidence==='recorded')continue
  if(!byOperation.has(row.operationId))byOperation.set(row.operationId,[])
  byOperation.get(row.operationId).push(row)
 }
 const names=new Set([entity.id,entity.name].filter(Boolean).map(n=>n+'.'+field))
 const uses=[]
 for(const op of model.endpoints){
  const refs=byOperation.get(op.id)||[]
  if(!declared.has(op.id)&&!refs.length)continue
  const hits=refs.filter(r=>list(r.columns).includes(field))
  const steps=list(op.executionPath)
  const transform=steps.findIndex(s=>s?.kind==='transform'&&(names.has(s.from)||names.has(s.to)))
  const query=steps.findIndex(s=>s?.kind==='query'&&s.entityId===entity.id)
  const status=hits.some(r=>r.confidence==='observed')?'Observed in source':hits.length?'Candidate in source':
   transform>=0?'Documented mapping':'Column use unconfirmed'
  uses.push({operation:op,status,observations:hits.map(observation),step:(transform>=0?transform:query)+1})
 }
 const issues=list(contracts.findings).filter(f=>list(f.ids).includes(entity.id)&&f.field===field)
 return {uses,issues}
}
