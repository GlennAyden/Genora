import {label,labels} from './workspace-route.mjs'

// An operation can be selected directly or resolved from a single unambiguous link.
export function selectedOperation(operations,id){
 const eligible=operations.filter(op=>op.id&&!op.ambiguous)
 const matching=operations.filter(op=>op.id===id)
 if(matching.length)return matching.length===1&&eligible.includes(matching[0])?matching[0]:null
 return eligible.length===1?eligible[0]:null
}

export function accessFields(operation){
 if(!operation||operation.ambiguous)return {}
 const result={}
 for(const key of ['access','authentication']){
  const value=operation[key]
  if(typeof value==='string'&&value.trim())result[key]=value.trim()
 }
 return result
}

// Service-map slots correspond to the consumer, access, business logic and data
// roles. Only show the relationships that can be read from this one operation.
export function serviceMap(api,index,consumers,service,tables){
 const target=index.nodes.get(api?.id)
 if(!target)return null
 const objects=[],links=[],layout=new Map()
 const place=(item,slot,cx,cy,heading)=>{
  if(!item||layout.has(item.id))return
  const row={...item,image:null,slot,cx,cy,height:118,x:cx-112,y:cy-59,heading}
  objects.push(row)
  layout.set(row.id,row)
  if(slot)links.push({from:slot<3?item.id:target.id,to:slot<3?target.id:item.id,kind:''})
 }
 place({...target,title:label(api)||target.title,caption:labels([api.method,api.path])||target.caption,badge:'Contracts'},0,404,345)
 const client=consumers.find(n=>n.kind==='screen')||consumers[0]
 place(client,1,132,212,'Consumer')
 const access=accessFields(api)
 if(access.access||access.authentication){
  // This annotation is local to the view. It never becomes a navigable object.
  let id='access:'+api.id
  while(index.nodes.has(id))id=':'+id
  place({id,kind:'guard',title:access.access||access.authentication,caption:access.access&&access.authentication||'Access rules',annotation:true},2,132,473)
 }
 place(service,3,674,212,'Business logic')
 place(tables[0],4,674,473,'Data')
 return {objects,layout,links,title:service?.title||label(api)}
}
