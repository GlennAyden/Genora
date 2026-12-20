import React,{useState} from 'react'
import {useWorkspace,Empty} from './workspace-ui.jsx'
import {media,safeMedia} from './workspace-route.mjs'
import {thumbnail} from './workspace-design-model.mjs'

const indexes=new WeakMap()
function index(data,model){
 if(!indexes.has(data))indexes.set(data,{
  screens:new Map((model.screens||[]).map(s=>[s.id,s])),
  components:new Map(data.design.components.map(c=>[c.id,c]))
 })
 return indexes.get(data)
}
export function Picture({src,alt=''}){
 const [failed,set]=useState(null)
 return safeMedia(src)&&failed!==src?<img className="gw-photo" alt={alt} src={src} loading="lazy" onError={()=>set(src)}/>:<div className="gw-photo"><Empty>Preview unavailable</Empty></div>
}
export function ScreenThumbnail({screen,variant}){
 const {data,model}=useWorkspace()
 const {screens,components}=index(data,model)
 const [failed,set]=useState(null)
 const source=screens.get(screen?.id)
 const focus=variant==='focus'&&source?.focusThumbnail?thumbnail({thumbnail:source.focusThumbnail},components):null
 const asset=focus||thumbnail(source,components)
 if(!asset||asset.src===failed)return <Picture src={media(screen)}/>
 // Keep the supplied crop's native proportions inside differently shaped cards.
 const fit=e=>{
  if(variant==='focus')return
  const img=e.currentTarget
  const aspect=img.naturalWidth/parseFloat(asset.style.width)/(img.naturalHeight/parseFloat(asset.style.height))
  if(Number.isFinite(aspect)&&aspect>0)img.parentElement.style.setProperty('--crop-aspect',String(aspect))
 }
 return <span className="gw-photo gd-thumb"><span><img alt="" src={asset.src} style={asset.style} loading="lazy" onLoad={fit} onError={()=>set(asset.src)}/></span></span>
}
