import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flowText} from './diagram-text.mjs'
test('diagram text preserves direction, branch labels, duplicate names and isolated nodes',()=>{
 const db={getVertices:()=>new Map([['a',{text:'Check<br/>ID'}],['b',{text:'Exit'}],['c',{text:'Exit'}],['d',{}]]),
  getEdges:()=>[{start:'a',end:'b',type:'arrow_point',text:'yes'},{start:'a',end:'c',type:'double_arrow_point',text:'no'}]}
 assert.deepEqual(flowText(db),[
  {a:'Check ID',relation:'leads to',b:'Exit (b)',label:'yes'},
  {a:'Check ID',relation:'links both ways with',b:'Exit (c)',label:'no'},{a:'d'}])
 assert.deepEqual(flowText({}),[])
})
