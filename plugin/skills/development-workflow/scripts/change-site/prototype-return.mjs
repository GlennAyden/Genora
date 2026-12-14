// A return link carries a short opaque key. Keep the path local to this tab,
// never put a list of steps or nested return URLs into shared links.
const bucket='genora:prototype-returns:v1'
const scope=m=>JSON.stringify([m.id||m.projectId||m.title,m.review?.revision])
function read(storage){
 const rows=JSON.parse(storage.getItem(bucket)||'[]')
 return Array.isArray(rows)?rows:[]
}
export function stashJourney(storage,key,m,params,steps,parent){
 if(params.get('view')!=='Prototype'||(!steps?.length&&!parent))return
 const row={key,scope:scope(m),route:params.toString(),steps:steps||[],parent}
 storage.setItem(bucket,JSON.stringify([...read(storage).slice(-11),row]))
 params.set('xp_resume',key)
}
export function readJourney(storage,m,params){
 const key=params.get('xp_resume')
 if(!key||params.get('view')!=='Prototype')return null
 const query=new URLSearchParams(params)
 query.delete('xp_resume')
 const row=read(storage).find(r=>r?.key===key&&r.scope===scope(m)&&r.route===query.toString())
 if(!row||!Array.isArray(row.steps))return null
 const screens=new Map(m.screens.map(s=>[s.id,s]))
 if(!screens.has(query.get('screen'))||!row.steps.every(step=>{
  const screen=screens.get(step?.id)
  return screen&&(!step.viewId||screen.views?.some(v=>v.id===step.viewId&&v.device===step.device&&v.state===step.state))
 }))return null
 return row
}
