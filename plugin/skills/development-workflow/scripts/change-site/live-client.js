;(()=>{
 const {revision,page}=document.currentScript.dataset
 const notice=document.createElement('div')
 notice.setAttribute('role','status')
 notice.style.cssText='position:fixed;z-index:99999;bottom:12px;left:12px;padding:10px;background:#792d18;color:white;border-radius:6px;font:14px system-ui'
 function warn(message){
  if(!message)return notice.remove()
  notice.textContent=message
  if(!notice.isConnected)document.body.append(notice)
 }
 let timer,busy=false
 async function refresh(){
  if(busy)return
  clearTimeout(timer)
  busy=true
  try{
   const res=await fetch('/_gw/state',{cache:'no-store'})
   const state=await res.json()
   if(state.revision!==revision){
    if(page){
     const map=await (await fetch('/_gw/pages',{cache:'no-store'})).json()
     const url=Object.keys(map).find(name=>map[name]===page)
     if(!url)return location.replace('/studio.html?view=Documents')
     if('/'+url!==location.pathname)return location.replace('/'+url+location.search+location.hash)
    }
    return location.reload()
   }
   warn(state.failed?'Update failed. Showing the last working preview. Check the source and Studio logs.':'')
  }catch{warn('Studio disconnected. Reconnecting…')}
  finally{
   busy=false
   timer=setTimeout(refresh,document.hidden?3000:800)
  }
 }
 document.addEventListener('visibilitychange',refresh)
 window.addEventListener('pageshow',refresh)
 refresh()
})()
