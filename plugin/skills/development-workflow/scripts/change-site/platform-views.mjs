// Pure helpers shared by Studio, validation and the local capture tools.
export const variantKey=v=>JSON.stringify([v.device,v.state,v.orientation??null,v.theme??null])
export const variantLabel=v=>[v.orientation,v.theme].filter(Boolean).join(' · ')||'Bawaan'

export function viewportSize(pair,orientation){
 if(!pair||!orientation)return pair
 const [w,h]=pair
 return (orientation==='landscape'?w<h:w>h)?[h,w]:pair
}

function dimensions(view){
 const {width,height,orientation}=view
 if(width==null&&height==null)return
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)
  throw Error(view.id+' · tentukan lebar dan tinggi dalam piksel utuh')
 if(orientation&&width!==height&&(orientation==='landscape')!==(width>height))
  throw Error(view.id+' · orientasi berbeda dari ukuran')
}
function targetFor(m,screen){
 const target=m.targets?.find(x=>x.id===screen.platformId)
 if(!target)throw Error(screen.id+' · platformId tidak ditemukan')
 if(!screen.navigationKind)throw Error(screen.id+' · tentukan navigationKind')
 return target
}
function assetPath(path){
 return path.normalize('NFC').replaceAll('\\','/').split('/').filter(p=>p&&p!=='.').join('/').toLowerCase()
}
export function validatePlatformViews(m,nodes){
 if(!m.targets?.length)return
 const paths=new Map(),assetIds=new Map(),variants=new Set(),ids=new Set()
 function claim(map,key,owner){
  if(map.has(key)&&map.get(key)!==owner)throw Error(owner+' · aset bertumpuk dengan '+map.get(key))
  map.set(key,owner)
 }
 for(const screen of m.screens||[]){
  targetFor(m,screen)
  const parent=screen.parent&&(nodes?.get(screen.parent)?.item||m.screens.find(x=>x.id===screen.parent))
  if(parent&&parent.platformId!==screen.platformId)throw Error(screen.id+' · induk layar di platform berbeda')
  for(const v of screen.views||[]){
   if(!/^[\w-]+$/.test(v.id||''))throw Error(screen.id+' · ID variasi tidak valid')
   // Standalone CLI readers have not passed through the full model validator.
   if(!nodes){
    const key=screen.id+'/'+variantKey(v)
    if(variants.has(key)||ids.has(v.id))throw Error(screen.id+' · variasi ganda '+v.id)
    variants.add(key);ids.add(v.id)
   }
   if(v.orientation!=null&&!['portrait','landscape'].includes(v.orientation))throw Error(v.id+' · orientasi tidak valid')
   if(v.theme!=null&&!['light','dark'].includes(v.theme))throw Error(v.id+' · tema tidak valid')
   dimensions(v)
   for(const key of ['design','actual','before']){
    const owner=screen.platformId+'/'+screen.id+'/'+v.id+'/'+key
    if(v[key])claim(paths,assetPath(v[key]),owner)
    if(v[key+'AssetId'])claim(assetIds,v[key+'AssetId'],owner)
   }
  }
 }
 // A browser capture may be cited by evidence for its own target. A single
 // screenshot must never be presented as proof on multiple platforms.
 const proofs=new Map()
 for(const e of m.evidence||[]){
  if(!e.platformId||!/\.(png|webp|jpe?g)$/i.test(e.ref||'')||/^https?:\/\//i.test(e.ref))continue
  const path=assetPath(e.ref)
  const owner=paths.get(path)
  if(owner&&!owner.startsWith(e.platformId+'/'))throw Error(e.id+' · gambar bukti berasal dari platform berbeda')
  claim(proofs,path,JSON.stringify([e.platformId,e.device]))
 }
}

export function captureViews(m,screen,viewports){
 const targeted=!!m.targets?.length||!!screen.platformId
 if(targeted){
  const target=targetFor(m,screen)
  if(target.platform!=='web'||screen.navigationKind!=='route')throw Error(screen.id+' · capture browser hanya untuk rute web')
 }
 const views=screen.views??=[]
 const scoped=targeted||!!screen.codePrototype
 const declared=scoped?views.filter(v=>v.state==='Default'):[]
 const plans=declared.length?declared:Object.keys(viewports).map(device=>{
  const existing=views.find(v=>v.device===device&&v.state==='Default')
  if(existing)return existing
  const item={device,state:'Default'}
  if(m.schemaVersion)item.id='VIEW-'+screen.id+'-'+device+'-default'
  views.push(item)
  return item
 })
 return plans.map(view=>{
  const {device,orientation,theme}=view
  const base=Object.hasOwn(viewports,device)?viewports[device]:null
  const shot=screen.codePrototype?.views.find(x=>x.viewId===view.id)
  const size=scoped&&view.width!=null?[view.width,view.height]:shot?[shot.width,shot.height]:viewportSize(base,scoped?orientation:null)
  if(!size)throw Error(view.id+' · berikan lebar dan tinggi untuk perangkat ini')
  const [width,height]=size
  if(targeted){
   dimensions({...view,width,height})
   if(![screen.platformId,view.id].every(x=>/^[\w-]+$/.test(x||'')))throw Error('ID platform atau variasi tidak valid')
  }
  const folder=device.toLowerCase().replace(/[^\w-]+/g,'-')
  const parts=targeted?['assets','captures',screen.platformId,screen.id,folder,view.id]:
    m.schemaVersion===1?['assets','captures',screen.id,folder]:[]
  return {view,parts,viewport:{width,height},colorScheme:scoped?theme:undefined}
 })
}
