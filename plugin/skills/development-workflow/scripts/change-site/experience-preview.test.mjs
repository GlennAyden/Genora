import test from 'node:test'
import assert from 'node:assert/strict'
import {stashJourney,readJourney} from './prototype-return.mjs'
import {previewSources,previewStates,optionPreview,viewedOption} from './experience-preview.mjs'
import {screenURL} from './record-links.mjs'
import {zoomImage,prototypeFrame,guidance,designSearch,designPairs,designTab,reviewFrames,journeyStop,sharedFrames} from './experience-preview.mjs'

test('Exploration only restores a viewed option on the matching screen, never a decision',()=>{
 const options=[{id:'A',image:'single'},{id:'B',image:'alt'},{id:'C'}]
 const screen={id:'home',options}
 const url=new URL('http://localhost/studio.html?view=Design&screen=home&xp_design=Exploration&xp_option=B')
 assert.equal(viewedOption(screen,url.searchParams),options[1])
 assert.equal(viewedOption({...screen,id:'another'},url.searchParams),options[0])
 assert.equal(screenURL(url,{id:'home',device:'Mobile'}).searchParams.get('xp_option'),'B')
 assert.equal(screenURL(url,{id:'another'}).searchParams.has('xp_option'),false)
 assert.equal(viewedOption(screen,new URLSearchParams('screen=home&xp_option=unknown')),options[0])
 assert.equal(screen.approval,undefined)
})
test('Exploration distinguishes a general image from the exact matching variant',()=>{
 const dark={device:'Mobile',state:'Default',theme:'dark',orientation:'portrait',design:'dark'}
 const light={...dark,theme:'light',design:'light'}
 const option={image:'generic',views:[light,dark]}
 assert.equal(optionPreview(option,'Mobile','Default',dark).image,'dark')
 assert.equal(optionPreview(option,'Mobile','Default',light).image,'light')
 assert.equal(optionPreview(option,'Tablet','Default',light).image,undefined)
 assert.equal(optionPreview(option,'Mobile','Denied',light).image,undefined)
 assert.equal(optionPreview({image:'generic'},'Mobile','Denied',light).image,'generic')
})
test('Preview groups states per device, including action-only states, without losing theme variants',()=>{
 const dark={device:'Tablet',theme:'dark',state:'Ready',id:'D',design:'d'}
 const light={...dark,id:'L',theme:'light',design:'l'}
 const error={...dark,id:'E',state:'Error',actual:'e'}
 const screen={views:[light,dark,error,{...dark,device:'TV',id:'TV',state:'Remote'}],
  actions:[{state:'Denied'},{device:'TV',state:'Playing'}]}
 const rows=previewStates(screen,'Tablet','Error',error)
 assert.deepEqual(rows.map(row=>row.state),['Ready','Error','Denied'])
 assert.equal(rows[0].view,dark)
 assert.deepEqual(rows[0].variants,[light,dark])
 assert.deepEqual(rows[2].view,{device:'Tablet',state:'Denied'})
 assert.deepEqual(previewStates({},'Web','Default',{})[0].variants,[])
 assert.deepEqual(previewSources({actual:'a',before:'b',design:'d',prototypeImage:'p',diff:'x'}),['design','prototypeImage','actual','before'])
 assert.deepEqual(previewSources({before:'b'}),['before'])
 assert.equal(designPairs({before:'b',actual:'a'}).length,0)
})
test('design preview uses only available sources and supporting diff images',()=>{
 const images={design:'d',prototypeImage:'p',actual:'a',diff:'diff',prototypeDiff:'pd'}
 assert.deepEqual(reviewFrames({}),{frames:[],diffs:[]})
 assert.deepEqual(reviewFrames({actual:'a',diff:'old'}),{frames:['actual'],diffs:[]})
 assert.deepEqual(reviewFrames({...images,actual:null}),{frames:['design','prototypeImage'],diffs:[]})
 assert.deepEqual(reviewFrames(images),{frames:['design','prototypeImage','actual'],diffs:['diff','prototypeDiff']})
 assert.deepEqual(reviewFrames({...images,prototypeImage:null}),{frames:['design','actual'],diffs:['diff']})
})
test('a missing image or a filtered transition cannot imply a completed journey',()=>{
 const s={id:'SCR-1'}
 assert.match(journeyStop(s,null,[]),/No actions mapped/)
 assert.match(journeyStop({...s,actions:[{}]},null,[]),/match this selection/)
 assert.match(journeyStop(s,{name:'User journey'},[]),/confirm the endpoint/)
 assert.equal(journeyStop(s,{endId:s.id},[]),'End of journey.')
 assert.equal(journeyStop(s,{endIds:[s.id]},[{}]),'')
})

test('Prototype → Design → Back restores only the same project, revision and route',()=>{
 const storage={getItem(){return this.data},setItem(k,v){this.data=v}}
 const step={id:'catalog',device:'Mobile',state:'Default',viewId:'dark'}
 const m={id:'A',review:{revision:'a'},screens:[{id:step.id,views:[{...step,id:'dark'}]},{id:'receipt'}]}
 const params=new URLSearchParams({view:'Prototype',screen:'receipt',flow:'F',variant:'v2'})
 stashJourney(storage,'token',m,params,[step],'view=Experience')
 const back=readJourney(storage,m,new URLSearchParams(params.toString()))
 assert.deepEqual(back.steps,[step])
 assert.equal(back.parent,'view=Experience')
 assert.ok(!params.toString().includes('catalog'))
 assert.equal(readJourney(storage,{...m,id:'B'},params),null)
 assert.equal(readJourney(storage,{...m,review:{revision:'b'}},params),null)
 assert.equal(readJourney(storage,{...m,screens:[m.screens[0]]},params),null)
 assert.equal(readJourney(storage,{...m,screens:[m.screens[1]]},params),null)
 params.set('variant','other')
 assert.equal(readJourney(storage,m,params),null)
})
test('review only flags identical registered media across variants of the same screen and kind',()=>{
 const light={id:'one',actual:'shared'},dark={id:'two',actual:'shared'}
 const a={id:'screen',views:[light,dark]}
 const rows=a.views.map(v=>({id:v.id,contexts:[{screenId:a.id,viewId:v.id}],hash:'h',preview:'shared',duplicates:['two']}))
 assert.deepEqual(sharedFrames(a,light,rows),[{field:'actual',others:[dark]}])
 assert.deepEqual(sharedFrames(a,light,[]),[])
 assert.deepEqual(sharedFrames({...a,id:'other'},light,rows),[])
 assert.deepEqual(sharedFrames({...a,views:[light,{id:'two',design:'shared'}]},light,rows),[])
 assert.deepEqual(sharedFrames(a,light,[rows[0],{...rows[1],missing:true}]),[])
})

test('Design routes infer a review view and honor explicit tabs on older screens',()=>{
 const a={name:'Loan form',id:'SCR-1',route:'/borrow'}
 for(const q of [' loan ','Scr-1','/BORROW'])assert.deepEqual(designSearch([a],q),[a])
 assert.equal(designTab('unknown',a,{}),'Preview')
 assert.equal(designTab(null,a,{actual:'a',design:'d'}),'Compare')
 assert.equal(designTab(null,{options:[{}]},{actual:'a',design:'d'}),'Exploration')
 assert.equal(designTab('Preview',{options:[{}]},{}),'Preview')
})
test('Only equivalent pairs get interactive comparison and metrics use measured pixels',()=>{
 const v={design:'a',prototypeImage:'b',actual:'c',diff:'d',prototypeDiff:'e',comparison:{state:'stale'},prototypeComparison:{state:'ready',delta:1,pixelCount:400}}
 const [design,proto]=designPairs(v)
 assert.equal(design.overlay,false)
 assert.equal(design.ratio,null)
 assert.equal(proto.overlay,true)
 assert.equal(proto.ratio,.25)
 assert.equal(designPairs({...v,actual:null}).length,0)
 assert.equal(designPairs({...v,delta:0,pixelCount:20})[0].ratio,0)
})

test('Screens and Design share reference guidance for incomplete views',()=>{
 assert.match(guidance({},{}),/reference design/)
 assert.match(guidance({options:[{}]},{}),/Select a design/)
 assert.match(guidance({},{design:'x'}),/implementation capture/)
 assert.match(guidance({},{design:'x'},true),/code prototype/)
})

test('bounded zoom scales pan by the actual ratio and stops at either limit',()=>{
 const upper=zoomImage({zoom:7,x:70,y:-7},.5,1.25)
 assert.deepEqual(upper,{zoom:8,x:80,y:-8})
 assert.equal(zoomImage(upper,.5,1.25),upper)
 const lower={zoom:.03,x:7,y:10}
 assert.equal(zoomImage(lower,.5,.8),lower)
 assert.equal(zoomImage({zoom:null,x:0,y:0},.5,1.25).zoom,.625)
})
test('a saved prototype never becomes an implementation capture in simulation',()=>{
 const view={prototypeImage:'snapshot.png'}
 assert.deepEqual(prototypeFrame(view,false),{field:'prototypeImage',src:'snapshot.png',title:'Saved prototype'})
 assert.equal(prototypeFrame({...view,actual:'capture.png'},false).field,'actual')
 assert.equal(prototypeFrame({...view,design:'design.png'},true).field,'prototypeImage')
 assert.equal(prototypeFrame({design:'design.png'},true).src,undefined)
})
