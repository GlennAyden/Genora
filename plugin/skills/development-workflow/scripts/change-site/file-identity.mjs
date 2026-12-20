import {lstatSync,fstatSync} from 'node:fs'
// On Windows, Node 22.12 can return dev=0 for a path but a nonzero
// volume ID for the same open file. Require the creation time as an
// additional witness in that case. Never relax a known volume mismatch.
export function sameIdentity(a,b,platform=process.platform){
 if(!a||!b||a.ino==null||a.ino!==b.ino||a.dev==null||b.dev==null)return false
 if(a.dev===b.dev)return true
 if(platform!=='win32'||![0,0n].includes(a.dev)&&![0,0n].includes(b.dev))return false
 if(typeof a.ino==='bigint')return a.ino>0n&&a.birthtimeNs>0n&&a.birthtimeNs===b.birthtimeNs
 return Number.isSafeInteger(a.ino)&&a.ino>0&&a.birthtimeMs>0&&a.birthtimeMs===b.birthtimeMs
}

// NTFS file references can exceed 2^53. Keep the exact identity and
// timestamps, converting only the bounded byte and link counts used by readers.
function counts(s){
 if(!s)return s
 s.nlink=Number(s.nlink)
 s.size=Number(s.size)
 return s
}
export function pathInfo(path,options){
 return process.platform==='win32'?counts(lstatSync(path,{...options,bigint:true})):lstatSync(path,options)
}
export function handleInfo(fd){
 return process.platform==='win32'?counts(fstatSync(fd,{bigint:true})):fstatSync(fd)
}
