const direct=new Set(['actions','views','affectedIds','regressionCaseId','caseId'])
const reverse=new Set(['dependsOn','featureIds','featureId','requirementId','criterionIds','moduleIds','componentIds','screenId','actionId','actionIds',
 'targetId','relatedIds','endpointIds','serviceIds','entityIds','serviceId','screenIds','foreignKey','docId','regressionCaseId'])

export function traceConsumers(links,type,roots,connect){
 for(const {from,to,field} of links){
  if(direct.has(field))connect(from,to,field)
  if(reverse.has(field)&&!['evidence','runs'].includes(type(from)))connect(to,from,field)
  if(field==='actionIds'&&type(from)==='endpoints')connect(from,to,field)
  if(field==='evidenceIds'&&type(from)==='runs'&&roots.has(to))connect(to,from,field)
  if(field==='platformId'&&roots.has(to))connect(to,from,field)
  if(type(from)==='implementations'&&field==='screenIds')connect(from,to,field)
  if(type(from)==='bindings'&&['actionId','screenId'].includes(field)&&roots.has(from))connect(from,to,field)
 }
}
