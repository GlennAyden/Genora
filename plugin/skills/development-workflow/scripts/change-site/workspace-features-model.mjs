import {link,matches} from './workspace-route.mjs'

export const tabs=['Feature list','Dependencies','Lifecycle','Suggested mappings']
export const size=25
export const initial={q:'',platform:'',stage:'',role:'',filter:'',sort:'id',group:'',offset:0}
export const sections=['Overview','Requirements','Experience','Engineering','Delivery','Validation','History','Timeline']
export const status=f=>{
 if(f.ambiguous||!f.id)return 'ID unavailable'
 if(f.status==='Blocked'||f.status==='Verified')return f.status
 if(f.stage?.toLowerCase()==='in progress')return 'In progress'
 if(f.reviewStatus==='Changes Requested'||f.reviewStatus==='Pending'||f.status==='Unverified'||f.status==='Partial')return 'Needs review'
 return f.status||'Not assessed'
}
export const filters={
 'Needs review':f=>status(f)==='Needs review',
 Verified:f=>status(f)==='Verified',
 'Unmapped code':f=>!f.code.length&&!f.implementationIds.length,
 'No tests':f=>!f.caseIds.length,
 'No evidence':f=>!f.evidenceIds.length,
 'With evidence':f=>f.evidenceIds.length>0,
 Blocked:f=>f.status==='Blocked',
 'In progress':f=>status(f)==='In progress',
 'Planned work':f=>f.stage?.toLowerCase()==='planned',
 'With dependencies':f=>!!f.dependsOn.length,
 'With consumers':f=>!!f.consumers.length,
 'Test gaps':f=>!f.caseIds.length||!!f.readiness?.missing?.length
}
export function readFilters(params){
 const state={...initial}
 for(const key of Object.keys(state))state[key]=params.get('ft_'+key)||initial[key]
 if(!Object.hasOwn(filters,state.filter))state.filter=''
 if(!['id','name','status','requirements'].includes(state.sort))state.sort='id'
 if(!['status','stage'].includes(state.group))state.group=''
 state.offset=Number.isSafeInteger(+state.offset)?Math.max(0,Math.floor(Number(state.offset)/size)*size):0
 return state
}
export function route(params,tab,item,section){
 const selected=Object.fromEntries(Object.entries(params).filter(([key,v])=>v!==initial[key]).map(([key,v])=>['ft_'+key,v]))
 if(section&&section!==sections[0]&&tab==='Passport')selected.section=section
 return link('Features',tab===tabs[0]?null:tab,item,selected)
}
export const property=(f,k)=>k==='status'?status(f):f[k]||''
const compare=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'}).compare
export function featureList(items,{q,platform,stage,role,filter,sort,group}){
 const filtered=items.filter(f=>(!q||matches(q,f.name,f.id))&&(!platform||f.targetIds.includes(platform))&&
  (!stage||stage===f.stage)&&(!role||f.roleIds.includes(role))&&(!filter||filters[filter](f)))
 return filtered.sort((a,b)=>(group?compare(property(a,group),property(b,group)):0)||
  (sort==='requirements'?b.requirementIds.length-a.requirementIds.length:compare(property(a,sort),property(b,sort)))||compare(a.id,b.id))
}
export function featureIcon(f){
 const text=[f.name,f.description,f.scope].join(' ')
 if(/video|media|player|playback|audio|film|lesson/i.test(f.name))return 'play'
 if(/class|course|library|book(?!mark)|learn|pendidikan|katalog|kelas/i.test(f.name))return 'book'
 if(/bookmark|save|favorit|archive|koleksi/i.test(text))return 'bookmark'
 if(/user|account|profile|person|profil|akun/i.test(text))return 'profile'
 return 'featuresActive'
}
