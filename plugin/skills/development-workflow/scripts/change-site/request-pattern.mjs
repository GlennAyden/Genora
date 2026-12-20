// This view intentionally cannot resolve runtime values or prove an endpoint.
// Never materialize substitutions, actual base URLs, search or fragment values.
export function requestPattern(ts,node,localRoute){
 const chunks=[]
 let open=true,depthLimit=false,originHint='unknown'
 function slot(n){
  if(chunks.some(Boolean))return chunks.push(':id')
  if(ts.isPropertyAccessExpression(n)&&/^(?:config|settings|env|process\.env|import\.meta\.env)\./.test(n.getText()))originHint='configured'
  chunks.push(':base')
 }
 function push(v){
  const i=v.search(/[?#]/)
  chunks.push((i<0?v:v.slice(0,i)).replace(/:(?:base|id|unknown)/g,':literal'))
  if(i>=0)open=false
 }
 function walk(n,depth){
  if(!n||!open)return
  if(depth>10||chunks.length>64){depthLimit=true;return}
  if(ts.isStringLiteralLike(n))push(n.text)
  else if(ts.isParenthesizedExpression(n))walk(n.expression,depth+1)
  else if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.PlusToken){
   walk(n.left,depth+1);walk(n.right,depth+1)
  }else if(ts.isTemplateExpression(n)){
   push(n.head.text)
   for(const part of n.templateSpans){
    if(!open||depthLimit)break
    const expr=part.expression
    const parameter=ts.isIdentifier(expr)||ts.isPropertyAccessExpression(expr)||ts.isStringLiteralLike(expr)||ts.isNumericLiteral(expr)
    if(parameter)slot(expr)
    else chunks.push(':unknown')
    if(open)push(part.literal.text)
   }
  }else if(ts.isIdentifier(n)||ts.isPropertyAccessExpression(n)){
   slot(n)
  }else chunks.push(':unknown')
 }
 walk(node,0)
 const raw=chunks.join('')
 if(depthLimit||raw.length>512)return {origin:'unknown',segments:[]}
 const remote=/^(?:[A-Za-z]+:)?\/\//.test(raw)
 const suffix=raw.startsWith(':base/')
 const origin=remote?'external':suffix?originHint:raw.startsWith('./api/')?'relative':raw.startsWith('/')?'local':'unknown'
 if(remote||origin==='unknown'&&!suffix)return {origin,segments:[]}
 const segments=(suffix?raw.slice(5):origin==='relative'?raw.slice(1):raw).slice(1).split('/').map(x=>{
  if(x===':id'||/^\d+$/.test(x))return {kind:'parameter'}
  if(!x||x.includes(':')||!localRoute('/'+x)||/private|secret|token|password|bearer/i.test(x))return {kind:'unknown'}
  return {kind:'fixed',value:x}
 })
 return {origin,segments}
}
