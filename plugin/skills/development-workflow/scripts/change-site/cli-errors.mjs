// Loaded only by launcher processes and their CLI children.
export function describeFailure(error){
 const message=error.message||String(error)
 let hint=''
 if(error.code==='ENOENT'||error.code==='ENOTDIR')hint='Check that the folder exists. For a new project, create its parent first. For an existing project, use node open.mjs content audit "<project>/.room".'
 else if(/path .room baru|EEXIST/.test(message))hint='Choose an unused destination. Open an existing project with node open.mjs "<project>/.room" --read-only --port 0.'
 else if(/ID tidak ditemukan/.test(message))hint='Check the ID in the source or run node open.mjs content audit "<project>/.room" --compact.'
 else if(/profil unik/.test(message))hint='Choose product capabilities, e.g. --capabilities mobile,api. Android and iOS are platform targets.'
 else if(/EACCES|EPERM/.test(message))hint='Check permissions and close applications holding the file.'
 else if(!/node open\.mjs|guide list/i.test(message))hint='Run node open.mjs --help for usage and examples.'
 return [message,hint].filter(Boolean).join('\n')
}
process.once('uncaughtException',error=>{
 console.error(process.env.GENORA_CLI_DEBUG==='1'?error.stack||error:describeFailure(error))
 process.exit(1)
})
