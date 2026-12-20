import {middleware} from './middleware-flow.mjs'
import {archivedRoute} from './route-source.mjs'

// Use declaration identities across modules. Never concatenate prefixes just
// because two receivers happen to be named router.
export function expressRoutes(ctx,{value,literal,localRoute,loc,declaration,register,limits}){
 const {ts,checker}=ctx,parents=new Map(),pending=[],before=new Map()
 let registrations=0
 const methods=/^(?:get|post|delete|put|patch|head|options)$/
 function factory(n){
  if(!n||!ts.isCallExpression(n))return
  const member=n.expression
  const router=ts.isPropertyAccessExpression(member)&&member.name.text==='Router'
  const base=router?member.expression:member
  if(ts.isCallExpression(base)&&base.expression.getText()==='require'&&base.arguments[0]?.text==='express')
   return router?'router':'app'
  if(!ts.isIdentifier(base))return
  const d=checker.getSymbolAtLocation(base)?.declarations?.[0]
  if(!d)return
  if(ts.isVariableDeclaration(d)&&d.initializer&&ts.isCallExpression(d.initializer)&&
     d.initializer.expression.getText()==='require'&&d.initializer.arguments[0]?.text==='express')return router?'router':'app'
  const spec=ts.isImportSpecifier(d)
  const decl=spec?d.parent.parent.parent:ts.isImportClause(d)?d.parent:null
  if(decl?.moduleSpecifier.text!=='express'||spec&&(d.propertyName||d.name).text!=='Router')return
  return router||spec?'router':'app'
 }
 function collect(path,n,member){
  if(!methods.test(member)&&member!=='use'||n.arguments.length<1||archivedRoute(path))return
  const receiver=n.expression.expression
  if(!ts.isIdentifier(receiver))return
  const owner=value(receiver),kind=factory(owner)
  const legacy=!kind&&!declaration(receiver)&&['app','router'].includes(receiver.text)
  if(!kind&&!legacy)return
  if(++registrations>4096){limits.add('Express registration budget reached.');return}
  if(member==='use'){
   if(legacy)return
   const child=value(n.arguments.at(-1))
   const first=n.arguments[0],explicit=n.arguments.length>1&&literal(first)!==undefined
   const prefix=explicit?localRoute(literal(first)):'/'
   if(!prefix){limits.add('Dynamic router prefix requires review.');return}
   const args=n.arguments.slice(explicit?1:0)
   if(factory(child)!=='router'){
    if(!before.has(owner))before.set(owner,[])
    before.get(owner).push({n,path,prefix,args})
    return
   }
   if(!parents.has(child))parents.set(child,[])
   parents.get(child).push({owner,kind,prefix,...loc(path,n),n,guards:args.slice(0,-1)})
   return
  }
  if(n.arguments.length<2)return
  const route=localRoute(literal(n.arguments[0]))
  if(!route){limits.add('Some registered routes use unsupported path expressions.');return}
  let fn=value(n.arguments.at(-1))
  if(ts.isIdentifier(fn))fn=declaration(fn)
  pending.push({owner,kind,route,path,n,fn,method:member.toUpperCase()})
 }
 function finish(){
  let budget=12000
  function stack(owner,path,n,route,local){
   const all=[]
   for(const g of before.get(owner)||[]){
    if(--budget<0){limits.add('Middleware traversal capped.');return [n]}
    if(g.path!==path){limits.add('Cross-module middleware order needs review.');return [n]}
    if(g.n.pos>=n.pos)continue
    if(g.prefix==='/'||route===g.prefix||route.startsWith(g.prefix+'/'))all.push(...g.args.slice(0,33))
    else if(g.prefix.includes(':'))all.push(n)
    if(all.length>32)break
   }
   return all.concat(local.slice(0,33))
  }
  for(const row of pending){
   function expand(owner,kind,route,chain){
    if(--budget<0||chain.length>16){limits.add('Express mount traversal capped.');return}
    if(kind!=='router'){
     const mounts=chain.map(({path,line,prefix})=>({path,line,prefix}))
     let local=route
     const guards=[]
     for(const m of chain){
      guards.push(...stack(m.owner,m.path,m.n,local,m.guards))
      if(m.prefix!=='/')local=local.slice(m.prefix.length)||'/'
     }
     guards.push(...stack(row.owner,row.path,row.n,local,row.n.arguments.slice(1,-1)))
     const detail=kind?{framework:'Express',mounts}:{}
     if(guards.length){
      detail.middleware=middleware(ts,guards,{value,declaration,loc})
      if(guards.length>32){limits.add('Middleware inventory capped.');detail.middleware.push({state:'unknown',...loc(row.path,row.n)})}
     }
     register(row.path,row.n,row.fn,row.method,route,'express',detail)
     return
    }
    if(!parents.has(owner))limits.add('A router lacks a proven application mount.')
    for(const p of parents.get(owner)||[]){
     if(budget<0)break
     if(chain.includes(p)){limits.add('Cyclic router mount requires review.');continue}
     const joined=localRoute((p.prefix==='/'?'':p.prefix)+route)
     if(joined)expand(p.owner,p.kind,joined,[p,...chain])
     else limits.add('Mounted route exceeds the supported pattern.')
    }
   }
   expand(row.owner,row.kind,row.route,[])
  }
 }
 return {collect,finish}
}
