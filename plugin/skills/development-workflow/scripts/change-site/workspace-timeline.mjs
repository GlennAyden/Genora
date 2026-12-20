// The timeline groups dated builds by explicit version. Preserve build identity
// in History and never merge records solely because they share a display name.
export function timelineGroups(history){
 const versions=new Map()
 for(const row of history){
  const key=row.version&&row.at?'version:'+row.version:row
  if(!versions.has(key)){
   if(versions.size===3)continue
   versions.set(key,[])
  }
  versions.get(key).push(row)
 }
 return [...versions.values()].reverse()
}
