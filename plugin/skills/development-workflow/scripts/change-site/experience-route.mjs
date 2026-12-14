// Only public UI state can be carried to a return link. Never nest return URLs.
const common=/^(?:view|screen|device|state|variant|role|flow|point|explore_(?:group|q)|(?:xp|xpfind|cat|as)_[a-z]+)$/
const feature=/^(?:feature|ft_[a-z]+)$/
export function experienceOrigin(params){
 const out=new URLSearchParams()
 const passport=params.get('view')==='FeaturePassport'
 for(const [key,value] of params){
  if(key!=='xp_from'&&(common.test(key)||passport&&feature.test(key)))out.set(key,value)
 }
 return out
}
