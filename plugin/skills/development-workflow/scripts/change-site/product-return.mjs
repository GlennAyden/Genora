// Only a known local view and its own UI parameters may become a return destination.
const views={Product:'pb_',Requirements:'rq_'}
function select(view,params){
 const result=new URLSearchParams({view})
 for(const [key,value] of params)if(key.startsWith(views[view]))result.set(key,value)
 return result
}
export function outgoing(view,current,href,position,y){
 if(!Object.hasOwn(views,view))return
 const url=new URL(href,current)
 if(url.origin!==current.origin||url.pathname.split('/').slice(0,-1).join('/')!==current.pathname.split('/').slice(0,-1).join('/'))return
 if(!/\/(studio|index|document-[\w-]+|doc-\d+|review|referensi-\d+|change-\d+-\d+|01-brief|02-requirements|03-investigation|04-design|05-plan|06-validation|07-summary)\.html$/.test(url.pathname))return
 const state=select(view,current.searchParams)
 if(view==='Requirements'){
  const parent=productReturn(current.searchParams)
  if(parent?.view==='Product')state.set('parent_product',parent.query)
 }
 state.set('product_focus',String(position))
 state.set('product_y',String(Math.round(y)))
 url.searchParams.set('product_from',state.toString())
 const origin=new URL(current)
 for(const key of ['product_focus','product_y'])origin.searchParams.set(key,state.get(key))
 return {origin:origin.href,destination:url.href}
}
export function productReturn(params){
 const saved=new URLSearchParams(params.get('product_from')||'')
 const view=saved.get('view')
 if(!Object.hasOwn(views,view))return null
 const clean=select(view,saved)
 for(const key of ['product_focus','product_y']){
  const value=saved.get(key)
  if(/^\d{1,9}$/.test(value))clean.set(key,value)
 }
 if(view==='Requirements'&&saved.has('parent_product')){
  const parent=new URLSearchParams(saved.get('parent_product'))
  if(parent.get('view')==='Product'){
   const context=select('Product',parent)
   for(const key of ['product_focus','product_y'])if(/^\d{1,9}$/.test(parent.get(key)))context.set(key,parent.get(key))
   clean.set('product_from',context.toString())
  }
 }
 // A Requirements return URL contains its own Product return destination.
 // Preserve this nesting when relaying it between documents.
 const relay=new URLSearchParams(clean)
 if(relay.has('product_from')){
  relay.set('parent_product',relay.get('product_from'))
  relay.delete('product_from')
 }
 return {view,query:relay.toString(),label:'← Back to '+view.toLowerCase(),href:'studio.html?'+clean}
}
