import test from 'node:test'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'
import {tmpdir} from 'node:os'
import {mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import MarkdownIt from 'markdown-it'
import {sharing} from './sharing.mjs'
import {publicScope} from './public-export.mjs'
import {redact} from './public-media.mjs'
import {selectDocuments} from './document-selection.mjs'
test('image review binds to bytes, supports reviewed masks and cleans links',t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'privacy-')))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const img=join(root,'test.png')
 const bytes=PNG.sync.write({width:2,height:1,data:Buffer.alloc(8,255)})
 writeFileSync(img,bytes)
 const url='https://example.invalid/info?q=private13'
 writeFileSync(join(root,'product.md'),'# Test\n\n![Demo](test.png)\n\n[External]('+url+')')
 const load=()=>selectDocuments(new MarkdownIt(),root).documents
 const documents=sharing(root,load()).documents
 const plan={version:1,profile:'public',documents}
 const empty=publicScope(root,load(),plan,new Map())
 assert.equal(empty.localLink(empty.documents[0],url,'link'),null)
 const mask=redact(root,'test.png','safe.png',[[0,0,1,1]])
 assert.throws(()=>redact(root,'test.png','safe.png',[[0,0,1,1]]))
 assert.deepEqual(readFileSync(img),bytes)
 plan.assets=[{...documents[0].assets[0],...mask}]
 plan.links=documents[0].links.map(l=>l.id)
 const assets=new Map()
 const pub=publicScope(root,load(),plan,assets)
 assert.equal(pub.localLink(pub.documents[0],url,'link'),'https://example.invalid/info')
 assert.equal(pub.localLink(pub.documents[0],url,'image'),null)
 assert.match(pub.localLink(pub.documents[0],'test.png','image'),/attachments/)
 assert.deepEqual([...PNG.sync.read([...assets.values()][0]).data],[0,0,0,255,255,255,255,255])
 writeFileSync(img,readFileSync(join(root,'safe.png')))
 assert.throws(()=>publicScope(root,load(),plan,new Map()),/Image selection/)
})
test('public gate detects rendered text and omits private workspace blocks',()=>{
 const body='# Test\n\nperson&#64;example.invalid\n\n~~~genora-data\nhidden@example.invalid\n~~~'
 const root=process.cwd(),page={file:join(root,'product.md'),root,front:'',body,tokens:new MarkdownIt().parse(body,{})}
 const documents=sharing(root,[page]).documents
 assert.deepEqual(documents[0].issues,[{line:3,category:'Email address',blocking:true}])
 assert.throws(()=>publicScope(root,[page],{version:1,profile:'public',documents},new Map()),/Privacy/)
})
