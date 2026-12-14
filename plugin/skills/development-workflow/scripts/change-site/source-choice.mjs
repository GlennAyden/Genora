import {lstatSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {discover} from './document-sources.mjs'

const stat=p=>lstatSync(p,{throwIfNoEntry:false})
// Never redirect an existing command, especially one that could write.
export function checkSource(args){
 const [cmd,first,second]=args
 const index=['content','context'].includes(cmd)?2:['architecture','export','storage','baseline','capture'].includes(cmd)?1:
  ['init','scan','choose','redact','prototype','repair','prepare','example','profiles'].includes(cmd)?-1:0
 const value=args[index]
 if(!value||value.startsWith('-')||cmd==='storage'&&second==='--uninstall-preview')return
 const root=resolve(value),nested=join(root,'.room')
 if(!stat(nested)?.isDirectory())return
 const call=args.slice()
 call[index]=nested
 const example='node open.mjs '+call.map(x=>/[\s"']/.test(x)?'"'+x.replaceAll('"','\\"')+'"':x).join(' ')
 const message='Found a nested Studio source at '+nested+'.\nTo select it, run '+example+'\nUse --source-here to explicitly keep '+root+'.'
 if(!stat(join(root,'studio.json'))?.isFile()&&!discover(root).rows.length)throw Error(message)
 console.error('Keeping the requested source at '+root+'. '+message)
}
