import archive from './development-archive.json' with {type:'json'}

// Reference A shares the same bytes in the screen overview and its option inspector.
const sources=new Map([['53:7436','LP-D-DEFAULT'],['53:7418','CL-D-DEFAULT']])
export function designAsset(viewId){
 viewId=sources.get(viewId)??viewId
 return typeof viewId==='string'&&Object.hasOwn(archive,viewId)?archive[viewId]:null
}
