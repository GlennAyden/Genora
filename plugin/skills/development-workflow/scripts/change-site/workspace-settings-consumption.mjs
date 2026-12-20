export function unavailable(usage,availability,tasks){
 const key=tasks?'tasks':'sources'
 if(tasks&&usage.mode==='excluded')return 'Task usage excluded from this snapshot.'
 const state=availability?.[key]
 if(state==='pending')return tasks?'Loading task usage…':'Loading source estimates…'
 if(state==='unavailable'||!Array.isArray(usage[key]))return tasks?'Task usage unavailable.':'Source estimates unavailable.'
 if(state==='partial'&&!usage[key].length)return tasks?'Task report incomplete.':'Source report incomplete.'
 return null
}
export function shareOf(tokens,total){
 return Number.isFinite(tokens)&&total>0?100*tokens/total:null
}
