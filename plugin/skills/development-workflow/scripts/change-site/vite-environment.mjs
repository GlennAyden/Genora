import {posix} from 'node:path'
import {configPath} from './scan-mounts.mjs'

// Keys provided by Vite itself, independent of the contents of any .env file.
// https://vite.dev/guide/env-and-mode#built-in-constants
const builtins=new Set(['MODE','BASE_URL','PROD','DEV','SSR'])
const identifier=/^import\.meta\.env\.([A-Za-z_]\w{0,95})$/
function definitions(ts,file){
 const keys=new Set(),exports=file.statements.filter(s=>ts.isExportAssignment(s)&&!s.isExportEquals)
 if(exports.length!==1)return keys
 let node=exports[0].expression
 const unwrap=n=>{
  while(n&&(ts.isParenthesizedExpression(n)||ts.isSatisfiesExpression(n)||ts.isAsExpression(n)))n=n.expression
  return n
 }
 node=unwrap(node)
 if(ts.isCallExpression(node)){
  if(!ts.isIdentifier(node.expression)||node.expression.text!=='defineConfig')return keys
  node=unwrap(node.arguments[0])
 }
 if(!node)return keys
 if(ts.isArrowFunction(node)||ts.isFunctionExpression(node)){
  node=node.body
  if(ts.isBlock(node)){
   const returns=node.statements.filter(s=>ts.isReturnStatement(s))
   if(returns.length!==1||returns[0]!==node.statements.at(-1))return keys
   node=returns[0].expression
  }
  node=unwrap(node)
 }
 if(!node||!ts.isObjectLiteralExpression(node))return keys
 const fields=node.properties.filter(p=>ts.isPropertyAssignment(p)&&p.name.text==='define')
 if(fields.length!==1||node.properties.some(p=>ts.isSpreadAssignment(p)||p.name&&ts.isComputedPropertyName(p.name)))return keys
 const values=unwrap(fields[0].initializer)
 if(!ts.isObjectLiteralExpression(values))return keys
 for(const p of values.properties.slice(0,512)){
  if(!ts.isPropertyAssignment(p)||!ts.isStringLiteral(p.name))continue
  const name=identifier.exec(p.name.text)?.[1]
  if(name)keys.add(name)
 }
 return keys
}

export function viteEnvironment({scan,context,owner=()=>'.',limit}){
 const roots=new Map(),configs=new Map()
 for(const row of scan.products?.boundaries||[])if(row.included)roots.set(row.root,row.technologies?.includes('Vite')||false)
 for(const [path,file] of context?.files||[]){
  if(!configPath(path)||!/^vite\.config\.[cm]?[jt]s$/.test(posix.basename(path)))continue
  const root=owner(path)
  if(root!==posix.dirname(path))continue
  roots.set(root,true)
  if(configs.has(root)){
   configs.set(root,null)
   limit('Multiple Vite configurations found. Review build definitions in this product.')
  }else configs.set(root,definitions(context.ts,file))
 }
 return ({path,key,origin})=>{
  if(origin!=='import.meta.env')return
  const root=owner(path)
  if(!roots.get(root))return
  if(builtins.has(key))return 'Vite built-in'
  if(configs.get(root)?.has(key))return 'Vite define'
 }
}
