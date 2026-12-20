// Workspace references for the isolated design illustration. The renderer
// supplies its own packaged examples by view ID, never a real project path.
export function designExample(ctx,work){
 if(ctx.snapshot.mode!=='demo'||ctx.input.id!=='development-demo'||work?.id!=='CHG-001')return null
 const player='SCR-LP',library='SCR-CL'
 const scope=[
  [player,'Lesson player','FEAT-001','/lessons/:id','direct','Save and resume the same lesson.'],
  [library,'Course library','FEAT-002','/courses','supporting','Review the entry point into the lesson player.']
 ]
 const screens=scope.map(([screenId,name,feature,route,kind,reason])=>({
  id:screenId,screenId,name,scope:kind,route,navigationKind:'route',reason,featureIds:[feature],flows:[],
  status:'Awaiting selection',states:[],documents:[],layerIds:[],componentIds:[],layers:[],components:[]}))
 const components=[['53:7348','Button'],['53:7351','Top navigation'],['53:7353','Task progress']]
 screens[0].components=components.map(([id,name])=>({id,name}))
 screens[0].componentIds=components.map(([id])=>id)
 for(const s of screens){
  s.documents=[{kind:'specification',id:s.id===player?'53:8077':'53:7777'},
   {kind:'usage',id:s.id===player?'163:58022':'163:58014'}]
 }
 const pairs=[
  ['LP-D-DEFAULT',player,'Default','53:7436','Save the last second before leaving the laptop.'],
  ['LP-M-DEFAULT',player,'Default','53:7444','Resume at the same second on the phone.'],
  ['LP-M-LOADING',player,'Loading','53:7448','Wait for saved progress before starting playback.'],
  ['LP-M-ERROR',player,'Error','53:7447','Keep the saved position if sync fails. Offer a retry.'],
  ['LP-M-DENIED',player,'Denied','53:7445','Protect saved progress when the account changes.'],
  ['LP-M-EMPTY',player,'Empty','53:7446','Show a clear start action when no position exists.'],
  ['CL-D-DEFAULT',library,'Default','53:7418','Check that a course opens the intended lesson.']
 ]
 const variants=[],references=[]
 for(const [id,screenId,state,archive,summary] of pairs){
  const mobile=id.startsWith('LP-M-'),platformId=mobile?'mobile':'web'
  const screen=screens.find(s=>s.id===screenId)
  if(!screen.states.includes(state))screen.states.push(state)
  const identity={screenId,viewId:id,key:id}
  variants.push({...identity,id,platformId,target:{targetId:platformId,platformId,name:mobile?'Mobile':'Web'},
   device:mobile?'Mobile':'Desktop',state,theme:null,orientation:null,width:null,height:null,revision:null,
   summary,status:screen.status,missing:false,ambiguous:false})
  references.push({...identity,asset:null,preview:null,kind:'archive',approval:null,validity:'archive',
   label:'Archive A',optionId:'A',sourceId:archive})
  if(id==='LP-D-DEFAULT')references.push({...identity,asset:null,preview:null,kind:'capture',approval:null,
   validity:'provisional',label:'Desktop capture on file',sourceId:'163:58020'})
 }
 return {screens,variants,references,library,summary:'I want to resume on my phone where I paused on my laptop.'}
}
