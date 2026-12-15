const direct=new Set(['actions','views','affectedIds','regressionCaseId','caseId'])
const reverse=new Set(['dependsOn','depends','featureIds','featureId','requirementId','criterionIds','moduleIds','componentIds','screenId','actionId','actionIds',
 'targetId','relatedIds','endpointId','endpointIds','serviceIds','entityIds','serviceId','screenIds','foreignKey','docId','regressionCaseId',
 'observedQuery','executionPath.entityId','executionPath.operationId','executionPath.serviceId'])

export function traceConsumers(links,type,roots,connect){
 const upstream=[...roots].some(k=>['entities','services','endpoints'].includes(type(k)))
 for(const {from,to,field} of links){
  const source=type(from)
  // A service can affect the screen containing its action. The screen is
  // not a new change root: do not follow its unrelated actions or bindings.
  if(upstream&&field==='actions'&&!roots.has(from)){
   connect(to,from,field)
   continue
  }
  if(direct.has(field))connect(from,to,field)
  const sibling=upstream&&!roots.has(to)&&(field==='actionIds'&&source==='endpoints'||
   field==='screenId'&&source==='bindings')
  if(!sibling&&reverse.has(field)&&!['evidence','runs'].includes(source))connect(to,from,field)
  if(field==='actionIds'&&source==='endpoints')connect(from,to,field)
  if(field==='evidenceIds'&&source==='runs'&&roots.has(to))connect(to,from,field)
  if(field==='platformId'&&roots.has(to))connect(to,from,field)
  if(source==='implementations'&&field==='screenIds')connect(from,to,field)
  if(source==='bindings'&&['actionId','screenId'].includes(field)&&(upstream||roots.has(from)))connect(from,to,field)
 }
}
