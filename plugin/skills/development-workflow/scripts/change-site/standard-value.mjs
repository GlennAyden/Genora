export function standardValue(value,name){
 if(Array.isArray(value))return value.map(x=>standardValue(x,name)).join(name==='viewports'?' × ':' · ')||'—'
 if(value&&typeof value==='object')return Object.entries(value).map(([k,v])=>k+' → '+standardValue(v,name)).join(' · ')
 return String(value??'—')
}
