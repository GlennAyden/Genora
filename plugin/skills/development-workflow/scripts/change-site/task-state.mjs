// Normalize supported task labels for comparisons without rewriting stored values.
export const taskLabels=Object.freeze({
 'Terhambat':'Blocked','Selesai':'Done','Sedang dikerjakan':'In progress','Direncanakan':'Planned',
 'Dibatalkan':'Cancelled'
})
export function taskStatus(t){
 const state=Object.hasOwn(taskLabels,t.status)?taskLabels[t.status]:t.status
 return state==='In Progress'?'In progress':state==='To do'?'Planned':state||'Unspecified'
}

// Dependency eligibility is not permission to execute.
export function taskAvailable(t,byId){
 return !!t&&['Planned','In progress'].includes(taskStatus(t))&&
  (t.depends||[]).every(id=>byId.has(id)&&taskStatus(byId.get(id))==='Done')
}
