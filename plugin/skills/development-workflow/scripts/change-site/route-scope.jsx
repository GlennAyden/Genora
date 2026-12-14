import React from 'react'
import './route-scope.css'

export function RouteScope({filter,view,clear}){
 if(!filter)return null
 const {id,name,missing}=filter
 const params=new URLSearchParams(location.search)
 const reset=new URLSearchParams({view})
 if(view==='Technical')reset.set('point','32')
 for(const key of ['xp_from','product_from'])if(params.has(key))reset.set(key,params.get(key))
 const label=filter.kind==='screen'?'Screen':view==='Technical'?'Target':'Feature'
 return <div className="route-scope" role="status">
  <span><b>{label}{missing?' not found':''}</b> · {[name!==id&&name,id].filter(Boolean).join(' · ')}</span>
  <a href={clear||'?'+reset}>Clear filter</a>
 </div>
}
