import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

test('Design keeps exploration choices local to the exact screen and variant without selecting a direction',()=>{
 const shape={device:'Phone',state:'Empty',orientation:'portrait',width:360,height:640}
 const light={...shape,theme:'light'},dark={...shape,theme:'dark'}
 const model={screens:[{id:'A1',platformId:'native',explorationId:'group',views:[
  {...dark,id:'dark'},{...light,id:'light'},{...dark,id:'wide',orientation:'landscape',width:640,height:360}],
  options:[{id:'A',image:'assets/general.png',views:[{...light,design:'assets/day.png'},{...dark,design:'assets/night.png'}]},
   {id:'B',views:[{...dark,platformId:'web',design:'assets/web.png'},{...light,width:400,design:'assets/wide.png'}]},
   {id:'C',image:'assets/general.png'}]},
  {id:'B1',platformId:'web',explorationId:'group',views:[dark],options:[{id:'C',image:'assets/legacy.png'}]}]}
 const before=structuredClone(model)
 const [first,second]=workspaceData(model).design.screens
 assert.deepEqual(first.views[0].optionImages,{A:'assets/night.png',B:null,C:null})
 assert.deepEqual(first.views[1].optionImages,{A:'assets/day.png',B:null,C:null})
 assert.equal(first.views[2].optionImages.A,null)
 assert.equal(second.views[0].optionImages.C,'assets/legacy.png')
 assert.equal(first.preview,null)
 assert.equal(first.approval,null)
 assert.equal(second.designPhase,null)
 assert.deepEqual(model,before)
})

test('Design and Quality preserve verified web evidence separately from a conflicting native capture',()=>{
 const view={device:'Phone',state:'Idle',design:'assets/ref.png',actual:'assets/live.png',before:'assets/old.png',
  prototypeImage:'assets/demo.png',prototypeDiff:'assets/proto-diff.png',diff:'assets/diff.png',delta:0,
  comparison:{state:'ready',verified:true},prototypeComparison:{state:'ready',delta:3},
  captureMeta:{captureKind:'browser',revision:'build-2',prototypeRevision:'demo-3'}}
 const model={targets:[{id:'mobile',platform:'android'},{id:'site',platform:'web'}],
  screens:[{id:'desktop',featureIds:['share'],platformId:'site',views:[{...view,id:'webView'}]},
   {id:'app',featureIds:['share'],platformId:'mobile',navigationKind:'screen',designPhase:'Approved',
    approval:{optionId:'B',workflow:'hybrid'},codePrototype:{runtime:'native',revision:'demo-3',url:'http://private.invalid'},
    views:[{...view,id:'appView'}]}]}
 const {design,quality}=workspaceData(model)
 const [web,native]=design.screens
 assert.equal(web.views[0].comparison.verified,true)
 assert.equal(web.views[0].delta,0)
 assert.equal(web.views[0].prototypeComparison.delta,3)
 assert.equal(web.views[0].prototypeDiff,'assets/proto-diff.png')
 assert.equal(native.navigationKind,'screen')
 assert.equal(native.route,null)
 assert.equal(native.approval.optionId,'B')
 assert.equal(native.codePrototype.revision,'demo-3')
 assert.equal(native.codePrototype.url,undefined)
 assert.equal(native.designPhase,'Approved')
 assert.equal(native.views[0].comparison.verified,false)
 assert.equal(native.views[0].prototypeDiff,null)
 assert.equal(design.availability.views,'partial')
 assert.deepEqual(quality.visual.map(v=>[v.platformId,v.comparison.verified,v.delta]),[['site',true,0],['mobile',false,null]])
})

test('Design retains ordered branches, repeated transitions, local operations and explicit mapping gaps',()=>{
 const flow=['open','return','open','alternate','lost']
 const {design}=workspaceData({screens:[
  {id:'start',actions:[{id:'open',to:'detail',state:'Error',targetState:'Idle',hotspot:{x:0,y:5,width:20,height:30}},
   {id:'alternate',to:'history'},{id:'broken',to:'absent'}],operations:[{kind:'local',label:'Retry'}]},
  {id:'detail',actions:[{id:'return',to:'start'}]},{id:'history'}],
  flows:[{id:'branch',startId:'start',actionIds:flow}]})
 const first=design.screens[0]
 assert.deepEqual(design.flows[0].actionIds,flow)
 assert.deepEqual(design.flows[0].steps.map(s=>s.to),['detail','start','detail','history',null])
 assert.equal(design.availability.flows,'partial')
 assert.deepEqual(first.missingTargets,['absent'])
 assert.equal(first.actions[0].hotspot.x,0)
 assert.equal(first.actions[0].targetState,'Idle')
 assert.deepEqual(first.states,['Error'])
 assert.equal(first.operations[0].kind,'local')
 assert.equal(first.preview,null)
})

test('Design never uses removed assets, private source paths or stale differences as current proof',()=>{
 const {design}=workspaceData({screens:[{id:'S',route:'/inspect?token=hidden',goal:'C:/Users/hidden/file',
  views:[{id:'former',design:'assets/ref.png',actual:'assets/live.png',comparison:{state:'stale',verified:true},diff:'assets/d.png'},
   {id:'outside',design:'assets/../hidden.png',actual:'https://hidden.invalid/image.png',comparison:{state:'ready',verified:true}}],
  options:[{id:'A',image:'data:image/png;base64,hidden'}]}],
  tokens:{brand:'#fff',accent:{type:'color',value:'#135'},apiKey:'hidden'},
  components:[{id:'icon',image:'file:///hidden.png'}],
  content:{assets:[{id:'gone',missing:true,media:'assets/gone.png',path:'/outside/hidden.png'}]}})
 assert.equal(design.state,'partial')
 assert.deepEqual(design.screens[0].views.map(v=>v.comparison.verified),[false,false])
 assert.equal(design.screens[0].views[0].diff,null)
 assert.equal(design.assets[0].preview,null)
 assert.equal(design.components[0].image,null)
 assert.equal(design.tokens.accent.value,'#135')
 assert.ok(!JSON.stringify(design).includes('hidden'))
})

test('Design distinguishes absent, pending, empty and ambiguous sources without generating screens',()=>{
 assert.equal(workspaceData({}).design.state,'unavailable')
 const model={studioDetails:{assets:'later'}}
 assert.equal(workspaceData(model).design.state,'pending')
 model.content={hasUI:false,assets:[]}
 model.screens=[]
 const cli=workspaceData(model).design
 assert.equal(cli.state,'empty')
 assert.equal(cli.hasUI,false)
 assert.deepEqual(cli.screens,[])
 const {design}=workspaceData({screens:[{id:'same',views:[{design:'assets/first.png'}]},{id:'same'},
  {id:'other',actions:[{id:'follow',to:'same'}]}]})
 assert.equal(design.state,'partial')
 assert.equal(design.screens[0].preview,null)
 assert.deepEqual(design.screens[2].missingTargets,['same'])
})

test('Design retains requirements and outgoing actions on an unmapped screen without inventing a preview or feature',()=>{
 const screen={id:'saved',name:'Saved',route:'/saved',platformId:'web',roleIds:['reader'],roles:['Reader'],
  featureIds:[],requirementIds:['resume'],criterionIds:['restore'],actions:[{id:'continue',to:'player',endpointId:'fetch'}]}
 const {design,features}=workspaceData({screens:[screen,{id:'player',views:[{id:'one',design:'assets/player.png'}]}],
  requirements:[{id:'resume',text:'Continue playback'}],endpoints:[{id:'fetch'}]})
 const candidate=design.screens[0]
 assert.deepEqual(candidate.requirementIds,['resume'])
 assert.deepEqual(candidate.criterionIds,['restore'])
 assert.deepEqual(candidate.featureIds,[])
 assert.deepEqual(candidate.views,[])
 assert.deepEqual(candidate.devices,[])
 assert.equal(candidate.preview,null)
 assert.equal(candidate.actions[0].to,'player')
 assert.equal(candidate.actions[0].endpointId,'fetch')
 assert.deepEqual(candidate.missingTargets,[])
 assert.deepEqual(features.suggestions.find(s=>s.screens.includes('saved')).requirements,candidate.requirementIds)
})

test('Design leaves API-only projects without screens while keeping their exported asset inventory available',()=>{
 const {design,quality}=workspaceData({schemaVersion:1,capabilities:['api','database'],screens:[],
  content:{hasUI:false,assets:[{id:'contract',kind:'document'}]}})
 assert.equal(design.hasUI,false)
 assert.equal(design.availability.screens,'empty')
 assert.deepEqual(design.screens,[])
 assert.equal(design.availability.assets,'ready')
 assert.equal(design.assets[0].id,'contract')
 assert.deepEqual(quality.visual,[])
})

test('Design resolves view-level targets for both browser evidence and otherwise identical option variants',()=>{
 const common={device:'Phone',state:'Idle',theme:'dark',orientation:'portrait',width:360,height:640}
 const variants=['site','app'].map(platformId=>({...common,platformId}))
 const model={targets:[{id:'site',platform:'web'},{id:'app',platform:'android'}],screens:[{id:'shared',
  views:variants.map(v=>({...v,id:v.platformId+'-view',design:'assets/ref.png',actual:'assets/capture.png',
   captureMeta:{platformId:v.platformId,captureKind:'browser'},comparison:{state:'ready',verified:true}})),
  options:[{id:'A',views:variants.map(v=>({...v,design:'assets/'+v.platformId+'.png'}))}]}]}
 const {design,quality}=workspaceData(model)
 const views=design.screens[0].views
 assert.deepEqual(views.map(v=>v.optionImages.A),['assets/site.png','assets/app.png'])
 assert.deepEqual(views.map(v=>v.mismatch),[false,true])
 assert.equal(views[1].comparison.state,'incompatible')
 assert.equal(design.availability.views,'partial')
 assert.deepEqual(quality.visual.map(v=>[v.platformId,v.comparison.verified]),[['site',true],['app',false]])
})

test('Design rejects conflicting measured dimensions, prototype identity, revision and ambiguous frames without mutating source reports',()=>{
 const shape={device:'Tablet',state:'Ready',orientation:'landscape',theme:'dark',width:960,height:600,designRevision:'ref-2'}
 const shot={...shape,screenId:'read',viewId:'night',platformId:'pad',captureKind:'native'}
 const view={...shape,id:'night',design:'assets/ref.png',prototypeImage:'assets/proto.png',actual:'assets/capture.png',
  size:'960 × 600',pixelCount:576000,captureMeta:{...shot,revision:'build-5',prototypeRevision:'proto-3'},
  prototypeComparison:{state:'ready',delta:0},comparison:{state:'ready',verified:true},delta:0,
  diff:'assets/change.png',prototypeDiff:'assets/proto-change.png'}
 const screen={id:'read',platformId:'pad',prototypeState:'approved',views:[view],
  codePrototype:{revision:'proto-3',runtime:'native',views:[shot]}}
 const model={targets:[{id:'pad',platform:'android'}],screens:[screen]}
 assert.equal(workspaceData(model).design.screens[0].views[0].comparison.verified,true)
 for(const [expected,edit] of [
  ['incompatible',s=>{s.views[0].size='980 × 600'}],
  ['incompatible',s=>{s.views[0].captureMeta.height=610}],
  ['incompatible',s=>{s.codePrototype.views[0].width=980}],
  ['incompatible',s=>{s.codePrototype.views[0].theme='light'}],
  ['stale',s=>{s.views[0].captureMeta.prototypeRevision='proto-2'}],
  ['missing',s=>{delete s.views[0].captureMeta.prototypeRevision}],
  ['missing',s=>{s.codePrototype.views.push({...shot})}]
 ]){
  const input=structuredClone(model)
  edit(input.screens[0])
  const {design,quality}=workspaceData(input)
  const projected=design.screens[0].views[0]
  assert.equal(projected.comparison.state,expected)
  assert.equal(projected.prototypeComparison.comparable,false)
  assert.equal(projected.prototypeDiff,null)
  assert.equal(quality.visual[0].comparison.verified,false)
  assert.equal(quality.visual[0].diff,null)
  assert.equal(quality.visual[0].delta,null)
  assert.equal(input.screens[0].views[0].comparison.verified,true)
 }
})
