// Tool routes relay only their own filter state. Free-form notes and scenario text stay out of links.
export function registryURL(params,id,focus){
 const to=new URLSearchParams({view:'Relationships'})
 const point=params.get('rg_point')||params.get('point')
 if(id)to.set('id',id)
 if(/^0[1-6]$/.test(point))to.set(id?'rg_point':'point',point)
 for(const key of ['rg_q','rg_kind','rg_limit','rg_sort','rg_status','rg_center','rg_depth','rg_dir','rg_type','rg_platform','rg_layout','rg_file','explore_q','explore_group']){
  const value=params.get(key)
  if(value)to.set(key,value)
 }
 const row=focus||params.get('rg_focus')
 if(row)to.set('rg_focus',row)
 return '?'+to
}

// A new click from a restored list supersedes the earlier return address.
export function registryFocus(params,state){
 return state?.registryFocus||params.get('rg_focus')
}

export function simulationTarget(index,requested){
 if(requested)return index.has(requested)?requested:null
 return index.has('API-001')?'API-001':index.keys().next().value
}

// Match supplied values rather than internal schema keys such as "rationale".
export function matchesMemory(value,query){
 if(!query)return true
 if(value==null)return false
 if(typeof value==='object')return Object.values(value).some(v=>matchesMemory(v,query))
 return String(value).toLowerCase().includes(query)
}
export function toolState(key,defaults){
 const stored=history.state?.[key]||{}
 return Object.fromEntries(Object.entries(defaults).map(([name,value])=>[name,typeof stored[name]===typeof value?stored[name]:value]))
}
export function saveTool(key,state){
 history.replaceState({...history.state,[key]:state},'',location.href)
}

export function registryPage(p){
 const requested=p.get('rg_point')||p.get('point')
 return /^0[1-6]$/.test(requested)?requested:'01'
}
export function registryTab(params,point,center){
 const to=new URLSearchParams({view:'Relationships',point})
 for(const k of ['explore_q','explore_group'])if(params.get(k))to.set(k,params.get(k))
 if(center){to.set('rg_center',center);to.set('rg_layout','graph')}
 return '?'+to
}
export const registryBatch=narrow=>narrow?12:60
export function readRegistry(p,batch=registryBatch(false)){
 const get=k=>p.get('rg_'+k)||''
 return {q:get('q'),kind:get('kind'),status:get('status'),sort:get('sort'),limit:Math.max(registryBatch(true),parseInt(get('limit'),10)||batch),
  center:get('center'),depth:[2,3].includes(+get('depth'))?+get('depth'):1,
  dir:['in','out'].includes(get('dir'))?get('dir'):'both',type:get('type'),platform:get('platform'),
  layout:get('layout')==='graph'?'graph':'list',file:get('file')}
}
