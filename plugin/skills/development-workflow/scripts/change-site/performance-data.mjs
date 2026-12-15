// Only derived, sizeable detail indexes are candidates. No migration of the input.
export function splitDetails(model,emit){
 const content={...model.content},details={}
 for(const key of ['registry','passports','flow']){
  if(!content[key])continue
  const payload=JSON.stringify(content[key])
  if(payload.length<48000)continue
  details[key]=emit(payload)
  delete content[key]
 }
 return Object.keys(details).length?{...model,content,studioDetails:details}:model
}
export const canvasModes=['Sitemap','User flow','Wireflow']
export function neededDetails(mode){
 // Canvas reads screen, flow and platform data directly from the core model.
 if(canvasModes.includes(mode))return []
 if(['Overview','Review','Dokumen','Usage'].includes(mode))return []
 if(['search','Relasi','Simulasi','Memori','Teknis','Kesehatan','Jelajah'].includes(mode))return ['registry']
 if(mode==='Integrasi')return ['registry','passports','flow']
 return ['registry','passports']
}
export function assetPolicy(path){
 if(/^assets\/[\w.-]+-[A-Z0-9]{8}\.(?:js|css)$/.test(path))return 'private, max-age=31536000, immutable'
 if(/^assets\/(?:studio|reader|site|theme)\.(?:css|js)$/.test(path))return 'private, no-cache'
 return 'no-store'
}
