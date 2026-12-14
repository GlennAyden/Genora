import {isAbsolute,relative,sep} from 'node:path'
export function within(base,file){
 const rel=relative(base,file)
 return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)
}
const privateName=/(?:^|[-_. ])(?:credentials?|secrets?|private|passwords?|tokens?|api[-_]?keys?|id_rsa)(?:$|[-_. ])|\.(?:pem|key|pfx|p12|jks|keystore)$/i
export function sourceAllowed(path,operation='read'){
 if(typeof path!=='string'||!path||isAbsolute(path))return false
 const strict=['public','checkpoint'].includes(operation)
 return path.split(/[\\/]/).every(p=>p&&p!=='..'&&!/^(?:\.git|\.env.*|node_modules|credentials|secrets)$/i.test(p)&&
  (operation==='read'||!/^\.genora$/i.test(p))&&
  (!['discover','public','checkpoint'].includes(operation)||!p.startsWith('.'))&&
  (!strict||(!privateName.test(p)&&!/[. ]$|[:*?"<>|\x00-\x1f]|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p))))
}
