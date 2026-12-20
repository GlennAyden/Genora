import test from 'node:test'
import assert from 'node:assert/strict'
import {metrics,optionImage,phase,selection,isPending,nextScope} from './workspace-design-model.mjs'

test('Exploration respects an explicit missing image instead of displaying a neighboring variant',()=>{
 const option={id:'A',image:'assets/other.png',views:[{device:'Mobile',state:'Default',design:'assets/other.png'}]}
 const view={device:'Mobile',state:'Default',optionImages:{A:null}}
 assert.equal(optionImage(option,view),null)
 assert.equal(optionImage(option,undefined),null)
 assert.equal(optionImage(option,{...view,optionImages:{A:'assets/right.png'}}),'assets/right.png')
 assert.equal(optionImage({...option,id:'toString'},view),null)
})
test('A historic approval cannot establish verification with conflicting variant evidence',()=>{
 const s={designPhase:'Verified',options:[{}],views:[{mismatch:false}],approval:{optionId:'A'}}
 assert.equal(metrics[3][1](s),true)
 assert.equal(isPending(s),false)
 for(const v of [{mismatch:true},{comparison:{state:'incompatible'}},{prototypeComparison:{state:'stale'}}]){
  const changed={...s,views:[...s.views,v]}
  assert.equal(metrics[3][1](changed),false)
  assert.equal(phase(changed),'Needs review')
 }
})
test('A repeated variant ID cannot silently select the first image',()=>{
 const views=[{id:'v',device:'Mobile'},{id:'v',device:'Desktop'}]
 const result=selection({views},new URLSearchParams('device=Desktop&variant=v'))
 assert.equal(result.missing,true)
 assert.equal(result.current,undefined)
})
test('Prototype keeps an unavailable target state explicit across a journey',()=>{
 const screen={views:[{device:'Mobile',state:'Default'},{device:'Desktop',state:'Error'}]}
 assert.deepEqual(nextScope(screen,'Mobile','Error'),{device:'Mobile',state:'Error'})
})
