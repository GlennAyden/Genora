import {readFileSync} from 'node:fs'
import {join} from 'node:path'

// The schema determines which choices exist. These are suggestions for a first task.
const firstStep={
 web:'In experience.md, map the first browser route and the action a visitor can take.',
 mobile:'In experience.md, map the first app screen and the user action. Record the Android or iOS target in INDEX.md when known.',
 api:'In engineering.md, describe one operation, its inputs, expected response and failure case. A service can start without screens.',
 database:'In engineering.md, identify one entity, who can update it and which operation reads it.',
 job:'In engineering.md, describe the trigger, expected result and retry behavior of one background job.',
 cli:'In engineering.md, map one command to its arguments, output and exit status.',
 library:'In engineering.md, identify one public function, its contract and a consumer.',
 data:'In engineering.md, identify one input dataset, the transformation and its expected output.',
 docs:'In product.md, describe the reader and the task the documentation should help them complete.',
 static:'In product.md, identify the first page or file to publish and its intended audience.'
}

export function profiles(dir,args=[]){
 const choices=JSON.parse(readFileSync(join(dir,'schema.json'),'utf8')).properties.capabilities.items.enum
 const key=args[0]
 if(args.length>1||args.length&&!choices.includes(key)){
  const hint=/^(android|ios)$/i.test(key)?'Android and iOS are platform targets. Try node open.mjs profiles mobile.':'Use node open.mjs profiles to list capabilities.'
  throw Error('Choose one capability from '+choices.join(', ')+'. '+hint)
 }
 const steps=(key?[key]:choices).map(name=>'  '+name+' · '+(firstStep[name]||'Describe the first outcome in product.md.'))
 return [
  'Product capabilities describe what the project does. Platform targets describe where it runs.',
  'A site in a phone browser uses web. An installed mobile app uses mobile. Android and iOS belong in targets in INDEX.md.',
  ...steps,
  'For a new project only, replace <project> with an existing folder that has no .room yet.',
  'node open.mjs init "<project>/.room" "My project" --capabilities '+(key||'web,api'),
  'Combine capabilities with commas or omit --capabilities if you are unsure.',
  'See Studio Content → references/Platforms.md for targets and references/Examples.md for worked examples.'
 ].join('\n')
}
