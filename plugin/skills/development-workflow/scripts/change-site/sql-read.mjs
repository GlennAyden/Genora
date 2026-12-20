// Source tokens have already had literals and comments removed by discovery.
// Resolve only explicit column references in a bounded SELECT scope.
const reserved=/^(?:ON|USING|LEFT|RIGHT|FULL|INNER|CROSS|NATURAL|OUTER|JOIN|WHERE|GROUP|HAVING|ORDER|LIMIT|OFFSET|UNION|RETURNING|AS|FOR|FETCH|EXCEPT|INTERSECT|AND|OR|NULL|TRUE|FALSE|DEFAULT|NOT|DISTINCT|ALL|CURRENT_\w+)$/
export function selectReads(tokens,{ascii,qualified,limits}){
 const reads=[]
 const unknown=()=>limits.add('Some SQL fields require explicit qualifiers, projections or supported query shapes.')
 let budget=100000
 const identifier=x=>x?.word?x.text.toLowerCase():x?.text
 const valid=x=>ascii(x?.text)&&!reserved.test(x.word)
 function sub(t,i){
  let depth=1,j=i
  while(++j<t.length){
   if(t[j].text==='(')depth++
   if(t[j].text===')'&&!--depth)return j
  }
  throw Error()
 }
 function query(t,inherited,depth){
  if(depth>8||(budget-=t.length)<0||reads.length>256)throw Error()
  const ctes=new Map(inherited)
  let i=0
  if(t[0]?.word==='WITH'){
   i++
   do{
    const name=identifier(t[i++])
    if(!ascii(name)||t[i++]?.word!=='AS'||t[i]?.text!=='(')throw Error()
    const end=sub(t,i)
    ctes.set(name,null)
    const part=query(t.slice(i+1,end),ctes,depth+1)
    ctes.set(name,part)
    i=end+1
   }while(t[i]?.text===','&&++i)
  }
  if(t[i++]?.word!=='SELECT')throw Error()
  if(['DISTINCT','ALL'].includes(t[i]?.word))i++
  const fields=[]
  let begin=i
  for(;i<t.length;i++){
   if(t[i].text==='('){i=sub(t,i);continue}
   if(t[i].text===','||t[i].word==='FROM'){
    fields.push(t.slice(begin,i));begin=i+1
    if(t[i].word==='FROM')break
   }
  }
  if(i>=t.length)throw Error()
  const sources=new Map(),tests=[],out=new Map()
  let condition=false
  for(;i<t.length;i++){
   const tok=t[i]
   if(['UNION','EXCEPT','INTERSECT','USING'].includes(tok.word))throw Error()
   if(['FROM','JOIN'].includes(tok.word)){
    condition=false
    let alias,resolve
    i++
    if(t[i]?.text==='('){
     const end=sub(t,i),inner=query(t.slice(i+1,end),ctes,depth+1)
     resolve=field=>inner.get(identifier(field))
     i=end+1
    }else{
     const table=qualified(t,i)
     if(!table||t[table.i]?.text==='('||t[i].word==='ONLY'||table.name.endsWith('$'))throw Error()
     alias=identifier(t[table.i-1])
     const cte=table.i===i+1?identifier(t[i]):undefined
     if(ctes.has(cte)){
      const inner=ctes.get(cte)
      if(!inner)throw Error()
      resolve=field=>inner.get(identifier(field))
     }else{
      const record={entity:table.name,line:t[i].line,reads:[]}
      reads.push(record)
      if(reads.length>256)throw Error()
      resolve=field=>({record,field:field.text})
     }
     i=table.i
    }
    if(t[i]?.word==='AS')i++
    if(valid(t[i]))alias=identifier(t[i++])
    if(t[i]?.text==='(')throw Error()
    if(!alias||sources.has(alias))throw Error()
    sources.set(alias,resolve)
    i--
   }else if(tok.text==='('){
    const end=sub(t,i)
    if(['SELECT','WITH'].includes(t[i+1]?.word))query(t.slice(i+1,end),ctes,depth+1)
    else unknown()
    i=end
   }else if(tok.text===',')throw Error()
   else if(['ON','WHERE','HAVING'].includes(tok.word))condition=true
   else if(condition&&valid(tok)){
    if(t[i+1]?.text==='.'&&valid(t[i+2])){tests.push(t.slice(i,i+3));i+=2}
    else if(['=','<','>','IN','LIKE','IS'].includes(t[i+1]?.word))tests.push([tok])
   }
  }
  function bind(term,role){
   const named=term[1]?.text==='.',column=term[named?2:0],after=named?3:1
   const idx=after+Number(term[after]?.word==='AS')
   if(!valid(column)||term.length>after&&(idx+1!==term.length||!valid(term[idx]))){unknown();return}
   const source=named?sources.get(identifier(term[0])):sources.size===1?[...sources.values()][0]:undefined
   const origin=source?.(column)
   if(!origin){unknown();return}
   const {record,field}=origin
   const name=term[idx]?.text||column.text
   if(record.reads.length>=96){unknown();return}
   record.reads.push({field,role,line:column.line,...role==='select'&&name!==field&&{as:name}})
   const output=identifier(term[idx]||column)
   if(role==='select')out.set(output,out.has(output)?null:origin)
  }
  for(const term of fields)bind(term,'select')
  for(const term of tests)bind(term,'filter')
  return out
 }
 try{query(tokens,new Map(),0);return reads}catch{unknown();return []}
}
