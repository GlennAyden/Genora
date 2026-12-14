// Read only known field names and counts. Never echo arbitrary data values.
const types={
 roles:'Roles',goals:'Goals',features:'Features',requirements:'Requirements',
 criteria:'Acceptance criteria',decisions:'Decisions',constraints:'Constraints',
 lessons:'Lessons',events:'Events',flows:'Flows',screens:'Screens',
 services:'Services',endpoints:'Operations',entities:'Entities',targets:'Platforms',
 tasks:'Tasks',cases:'Test cases',runs:'Test runs',findings:'Findings',evidence:'Evidence'
}
export function describeBlock(raw,index){
 let data
 try{data=JSON.parse(raw)}catch{}
 const counts=Object.entries(types).flatMap(([key,label])=>{
  const rows=data?.[key]
  return Array.isArray(rows)&&rows.length?[{key,label,count:rows.length}]:[]
 })
 const title=counts.slice(0,3).map(x=>x.label).join(', ')
 return {label:'Studio data '+index+(title?' · '+title:''),counts}
}
