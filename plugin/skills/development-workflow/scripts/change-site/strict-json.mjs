// Check object keys in the original tokens. Never collapse two source values into one.
export function strictJSON(text,location='JSON',offset=0){
 const objects=[]
 for(const token of text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}]/g)){
  const value=token[0]
  if(value==='{'){objects.push(new Map());continue}
  if(value==='}'){objects.pop();continue}
  const obj=objects.at(-1)
  if(!obj||!/^\s*:/.test(text.slice(token.index+value.length)))continue
  const key=JSON.parse(value)
  if(obj.has(key)){
   const line=i=>offset+text.slice(0,i).split(/\r\n?|\n/).length
   const error=new SyntaxError(location+' · Duplicate key '+JSON.stringify(key)+' · line '+line(token.index)+' (first at '+line(obj.get(key))+')')
   error.code='DUPLICATE_KEY'
   throw error
  }
  obj.set(key,token.index)
 }
 return JSON.parse(text)
}
