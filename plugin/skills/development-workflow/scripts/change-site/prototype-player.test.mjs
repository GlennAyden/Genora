import test from 'node:test'
import assert from 'node:assert/strict'
import {restartPoint,previewPolicy,previewURL,localPreview} from './prototype-player.mjs'
import {journeyStop} from './experience-preview.mjs'

const a={id:'android',device:'Mobile',state:'Scan',viewId:'dark'}
const b={id:'web',device:'Desktop',state:'Default',viewId:'light'}
const screens=[{...b,actions:[{id:'login',device:'Desktop',state:'Ready'}]},a]
test('Free restart preserves the exact entry even with repeated screens and a different default target',()=>{
 assert.deepEqual(restartPoint(null,[],a,screens),a)
 assert.deepEqual(restartPoint(null,[a,b,a],b,screens),a)
 assert.deepEqual(restartPoint({startId:'android'},[a],b,screens),a)
 assert.deepEqual(restartPoint({startId:'web',actionIds:['login']},[a],b,screens),{id:'web',device:'Desktop',state:'Ready'})
})
test('Only registered reviewable local web targets can be checked by Studio',()=>{
 const url='http://127.0.0.1:9090/a'
 const current={prototypeState:'review',codePrototype:{runtime:'web',url}}
 assert.equal(localPreview(current),url)
 assert.equal(localPreview({...current,prototypeState:'stale'}),undefined)
 for(const bad of ['https://localhost','http://user@127.0.0.1','http://localhost.other','http://localhost:0','http://localhost:99999',url+'?token=a',url+'#x'])assert.equal(previewURL(bad),undefined)
 const policy=rows=>previewPolicy('<script id="data" type="application/json">'+JSON.stringify({screens:rows})+'</script>')
 assert.equal(policy([current,current]),"; connect-src 'self' http://127.0.0.1:9090")
 assert.equal(policy([{...current,codePrototype:{runtime:'native',url}}]),'')
})
test('Unknown destination, filters and recorded endpoints remain distinct',()=>{
 const a={actions:[{to:'other'}]}
 assert.match(journeyStop(a,null,[],new Set()),/Destination not mapped/)
 assert.match(journeyStop(a,null,[],new Set(['other'])),/match this selection/)
 assert.equal(journeyStop({...a,terminal:true},null,[],new Set()),'End of journey.')
})
