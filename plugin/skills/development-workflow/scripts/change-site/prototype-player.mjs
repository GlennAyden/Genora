// Keep launch, registration and Studio's connection policy on the same allowlist.
export function previewURL(raw){
 if(typeof raw!=='string'||!/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/[a-zA-Z0-9_./~-]*)?$/.test(raw))return
 try{
  const url=new URL(raw)
  if(url.port!=='0')return url.href
 }catch{/* Invalid port */}
}

export function localPreview(screen){
 const p=screen.codePrototype
 if(p?.runtime==='web'&&['review','approved'].includes(screen.prototypeState))return previewURL(p.url)
}

export function previewPolicy(html){
 const json=html.match(/<script id="data" type="application\/json">([^<]+)<\/script>/)?.[1]
 if(!json)return ''
 const origins=new Set((JSON.parse(json).screens||[]).map(localPreview).filter(Boolean).map(url=>new URL(url).origin))
 return origins.size?"; connect-src 'self' "+[...origins].join(' '):''
}

// A named flow may start on a different screen or state from the entry link.
export function restartPoint(flow,steps,current,screens){
 const origin=steps[0]||current
 const first=flow?.startId&&screens.find(t=>t.id===flow.startId)
 if(!first)return origin
 const action=first.actions?.find(t=>t.id&&t.id===flow.actionIds?.[0])
 if(first.id===origin.id&&(!action?.state||action.state===origin.state)&&(!action?.device||action.device===origin.device))return origin
 return {id:first.id,state:action?.state,device:action?.device||origin.device}
}

export function unmappedAction(screen,flow,all){
 return screen.actions?.some(t=>(!flow||flow.actionIds?.includes(t.id))&&!all.has(t.to))
}
