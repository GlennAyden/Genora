// Only declared, reviewable product fields are offered. Never enumerate arbitrary configuration.
const fields=['method','path','contract','request','response','validation','access','authentication','version','columns','primaryKey','relationship','route','roleIds','componentIds','serviceId','entityIds','handler','source','platformId','value','dependsOn','endpointIds','featureIds','screenIds','actionIds','errors']
const references={roleIds:'roles',componentIds:'components',serviceId:'services',entityIds:'entities',platformId:'targets',endpointIds:'endpoints',featureIds:'features',screenIds:'screens',actionIds:'actions'}
export function declaration(m,entry){
 const {id,type}=entry||{}
 const source=rows=>Array.isArray(rows)?rows.find(x=>x.id===id):null
 const root=source(m[type])||source(m.content?.[type])||{}
 const keys=fields.filter(k=>Object.hasOwn(root,k)&&root[k]!=null)
 return {root,keys}
}
export function valueText(v){
 return v==null?'Unknown':typeof v==='string'?v:JSON.stringify(v)
}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
export function comparison(m,{action='baseline',field='',value='',id,omitted},entry){
 const {keys,root}=declaration(m,entry)
 const actual=keys.includes(field)?root[field]:undefined
 const label=value.trim(),known=actual!==undefined
 const base={keys,actual,known,label}
 if(action==='baseline')return {...base,mode:'baseline',assumption:'Current revision · No proposed change'}
 if(action==='remove')return {...base,mode:'remove',assumption:'Remove '+id+' without a replacement'}
 if(omitted)return {...base,mode:'pending',assumption:'Private input omitted. Enter a value to resume this scenario.'}
 if(action==='add')return {...base,mode:'add',assumption:'Add '+(label||'a new consumer')+' that depends on '+id}
 if(!field)return {...base,mode:'change',assumption:'General change to '+id+(label?' · '+label:'')+' · No attribute specified'}
 if(!known)return {...base,mode:'unknown',assumption:'No recorded value for '+field+'. Choose a mapped attribute or General change.'}
 if(!label)return {...base,mode:'pending',assumption:'Enter a replacement value for '+field+'.'}
 const fail=error=>({...base,mode:'invalid',error,assumption:error})
 let proposed=label
 if(typeof actual!=='string'){
  try{proposed=JSON.parse(label)}catch{return fail('Enter a valid JSON '+(Array.isArray(actual)?'array':typeof actual)+'.')}
  if(proposed===null||typeof proposed!==typeof actual||Array.isArray(actual)!==Array.isArray(proposed))return fail('Expected '+(Array.isArray(actual)?'an array':'a '+typeof actual)+'.')
 }
 if(JSON.stringify(canonical(proposed))===JSON.stringify(canonical(actual)))return {...base,mode:'same',assumption:'No change · The proposed value matches the current declaration.'}
 if(field==='method'&&typeof actual==='string'&&!/^[A-Z][A-Z0-9-]*$/.test(label))return fail('Use an uppercase method, for example POST.')
 if(field==='path'&&typeof actual==='string'&&actual.startsWith('/')&&!label.startsWith('/'))return fail('This path must start with /.')
 const expected=references[field],mismatches=[],unmapped=[]
 if(expected)for(const key of [proposed].flat()){
  if(typeof key!=='string'||!key.trim())return fail('Enter a valid record ID for '+field+'.')
  const target=m.content?.registry?.entries?.find(x=>x.id===key)
  if(!target)unmapped.push(key)
  else if(target.type!==expected)mismatches.push(key+' · expected '+expected+', found '+target.type)
 }
 const removed=[],changed=[]
 if(field==='columns'&&Array.isArray(actual)&&Array.isArray(proposed)){
  const key=x=>typeof x==='string'?x:x?.name
  const target=new Map(proposed.map(v=>[key(v),v]))
  if(target.size!==proposed.length||[...target.keys()].some(k=>typeof k!=='string'||!k.trim()))
   return fail('Use unique column names or column objects with a name.')
  for(const current of actual){
   const name=key(current)
   if(!name)continue
   if(!target.has(name))removed.push(name)
   else if(JSON.stringify(canonical(current))!==JSON.stringify(canonical(target.get(name))))changed.push(name)
  }
 }
 return {...base,mode:'change',mismatches,unmapped,removed,changed,assumption:'Change '+id+' · '+field+' from '+valueText(actual)+' to '+label}
}
