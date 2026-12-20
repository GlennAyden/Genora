export const pages=['Overview','Product','Features','Design','Architecture','Quality','Releases','Operations','Knowledge','Settings']
export const classic={Quality:'Testing',Releases:'Releases',Operations:'Operations',Knowledge:'Documents',Development:'Tasks',Review:'Review',Handoff:'Integration&eng_tab=handoff'}
export const classicURL=name=>'?view='+(Object.hasOwn(classic,name)?classic[name]:encodeURIComponent(name))
export function sidebarLink(from,to){
 // Release and service checks start at project health in the Workspace prototype.
 const health=to==='Quality'&&(from==='Releases'||from==='Operations')
 return link(to,health?'Health':null)
}
export function link(page,tab,item,params={}){
 const query=new URLSearchParams({workspace:page.toLowerCase()})
 if(tab)query.set('tab',tab)
 if(item!=null&&item!=='')query.set('item',item)
 for(const [key,value] of params instanceof URLSearchParams?params:Object.entries(params||{})){
  if(['workspace','tab','item','view'].includes(key)||value==null||value==='')continue
  query.set(key,value)
 }
 return '?'+query
}
export function readRoute(search){
 const q=new URLSearchParams(search)
 return {page:pages.find(p=>p.toLowerCase()===q.get('workspace')?.toLowerCase())||pages[0],tab:q.get('tab'),item:q.get('item'),params:q}
}
export const label=x=>typeof x==='object'?String(x?.name||x?.title||x?.label||x?.text||x?.id||''):String(x??'')
export const labels=xs=>(Array.isArray(xs)?xs:[xs]).map(label).filter(Boolean).join(' · ')
export const unique=xs=>[...new Set(xs.filter(Boolean))]
export const matches=(q,...values)=>values.some(x=>label(x).toLowerCase().includes(q.trim().toLowerCase()))
export const safeMedia=value=>typeof value==='string'&&/^(?:\.\/)?assets\/(?:[\w.-]+\/)*[\w.-]+\.(?:png|webp|jpe?g)$/i.test(value)&&!value.split('/').includes('..')?value:null
export const media=s=>s?.views?.map(v=>safeMedia(v.design)||safeMedia(v.actual)).find(Boolean)||safeMedia(s?.options?.[0]?.image)
export const message=state=>({pending:'Loading details…',unavailable:'No source available',partial:'Incomplete project data',empty:'No records'}[state]||'No records')
