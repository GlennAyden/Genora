// An archive *above* a router is a copy. Inside app/ it may be a real URL.
export function archivedRoute(path){
 const prefix=path.split(/(?:^|\/)(?:app|pages|routes)\//,1)[0]
 return /(?:^|\/)(?:archives?|backups?|__fixtures__|examples?|samples?)(?:\/|$)/i.test(prefix)
}
