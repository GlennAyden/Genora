// Keep only shape, never source literals. Unknown types cannot rule out
// a candidate. Parameters with a default may be omitted only at the tail.
export function kotlinSignature(node){
 const params=node.namedChildren.find(n=>n.type==='function_value_parameters')
 if(!params||params.namedChildren.some(x=>x.type==='parameter_modifiers'))return
 const slots=params.namedChildren.filter(x=>x.type==='parameter')
 const types=slots.map(p=>{
  const text=p.lastNamedChild?.text
  return ['Int','String','Boolean'].includes(text)?text:null
 })
 let minimum=0
 for(const [index,p] of slots.entries()){
  let next=p.nextSibling
  while(next?.isExtra)next=next.nextSibling
  if(next?.type!=='=')minimum=index+1
 }
 return {types,minimum}
}

export function kotlinArguments(node){
 const args=node.namedChildren.find(n=>n.type==='value_arguments')
 if(!args||node.namedChildren.some(n=>n.type==='annotated_lambda'))return
 const items=args.namedChildren.filter(n=>n.type==='value_argument')
 if(items.some(n=>n.namedChildCount!==1||n.children.some(c=>c.type==='*'||c.type==='=')))return
 return items.map(n=>{
  const value=n.firstNamedChild
  if(value.type==='string_literal')return 'String'
  if(['true','false'].includes(value.text))return 'Boolean'
  return value.type==='number_literal'&&/^\d{1,9}$/.test(value.text)?'Int':null
 })
}

export function bySignature(rows,args){
 if(!args||rows?.length<2)return rows
 return rows?.filter(({signature})=>!signature||args.length>=signature.minimum&&args.length<=signature.types.length&&
  args.every((type,i)=>!type||!signature.types[i]||signature.types[i]===type))
}
