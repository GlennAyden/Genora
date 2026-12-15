import {test} from 'node:test'
import assert from 'node:assert/strict'
import {viteConfig,htmlPage,htmlRedirect} from './scan-vite.mjs'

const imports="import { defineConfig } from 'vite'; import { resolve } from 'node:path';\n"
const cfg=(fields,limits=new Set(),prefix=imports)=>viteConfig('portal/vite.config.js',prefix+'export default defineConfig({'+fields+'})',limits)

test('Vite mounts a default HTML entry and public files at the local base',()=>{
 const limits=new Set()
 const config=cfg("base:'/portal', build:{outDir:'../web/portal',rollupOptions:{output:{entryFileNames:'app.js'}}}",limits)
 assert.deepEqual([...limits],[])
 assert.equal(config.dir,'portal/')
 assert.equal(config.outDir,'web/portal')
 assert.equal(config.base,'/portal/')
 assert.deepEqual([...config.entries],['index.html'])
 assert.equal(htmlPage('portal/index.html',config).route,'/portal/')
 assert.equal(htmlPage('portal/public/info.html',config).route,'/portal/info.html')
 assert.equal(htmlPage('portal/src/part.html',config),undefined)
 assert.equal(htmlPage('other/index.html',config),undefined)
 assert.equal(htmlPage('portal/public/info.html',cfg("base:'/portal/', publicDir:false")),undefined)
})

test('a nested Vite root resolves output relative to the root and strips its public directory',()=>{
 const config=viteConfig('course/vite.other.config.js',imports+
  "export default defineConfig({root:resolve(import.meta.dirname,'practice'),base:'/lessons/practice/',"+
  "publicDir:'public',build:{outDir:'../../published/lessons/practice'}})",new Set())
 assert.equal(config.dir,'course/practice/')
 assert.equal(config.outDir,'published/lessons/practice')
 assert.equal(htmlPage('course/practice/index.html',config).route,'/lessons/practice/')
 assert.equal(htmlPage('course/practice/public/board.html',config).route,'/lessons/practice/board.html')
 assert.equal(htmlPage('course/index.html',config),undefined)
})

test('Vite follows local path constants and literal input maps without running config scripts',()=>{
 const prefix=imports+"const parent=resolve(import.meta.dirname,'..');\n"+
  "const destination=resolve(parent,'web/activity');\nthrow Error('must never run');\n"
 const limits=new Set()
 const config=cfg("base:'/activity/',build:{outDir:destination,rollupOptions:{input:{home:resolve(import.meta.dirname,'index.html'),"+
  "board:resolve(import.meta.dirname,'board.html'), extra:'sub/index.html'}}}",limits,prefix)
 assert.deepEqual([...limits],[])
 assert.equal(config.outDir,'web/activity')
 assert.deepEqual([...config.entries],['index.html','board.html','sub/index.html'])
 assert.equal(htmlPage('portal/board.html',config).route,'/activity/board.html')
 assert.equal(htmlPage('portal/sub/index.html',config).route,'/activity/sub/')
})

test('relative public redirects stay on their mount and absolute targets stay on the origin',()=>{
 const config=cfg("base:'/events/'")
 const rule=target=>htmlRedirect('<script>location.replace("'+target+'" + location.search)</script>')
 const local=htmlPage('portal/public/past.html',config,rule('./calendar.html')).redirect
 assert.equal(local.from,'/events/past.html')
 assert.equal(local.to,'/events/calendar.html')
 assert.equal(local.preserveQuery,true)
 assert.equal(htmlPage('portal/public/past.html',config,rule('/other.html')).redirect.to,'/other.html')
})

test('dynamic, unsafe or unsupported Vite hints never restrict a fallback inventory or disclose input strings',()=>{
 const limits=new Set()
 for(const expr of ["base:'//secret/'","base:'/a/../secret/'","base:env('secret')","base:'./'",
  "base:'/ok/',root:resolve(import.meta.dirname,'../secret')","base:'/ok/',build:{...other}",
  "base:'/ok/',build:{rollupOptions:{input:{x:resolve(import.meta.dirname,'../secret.html')}}}",
  "base:'/ok/',build:{lib:{entry:'./secret.ts'}}","base:'/ok/',...dynamic"]){
  assert.equal(cfg(expr,limits),undefined)
 }
 assert.equal(cfg("base:'/ok/',root:resolve(import.meta.dirname,'nested')",limits,"import { resolve } from 'untrusted';"),undefined)
 for(const expr of ["'../../secret'","'/secret'","process.env.secret","resolve(unknown,'secret')"]){
  const config=cfg("base:'/ok/',build:{outDir:"+expr+"}",limits)
  assert.equal(config.outDir,undefined)
  assert.equal(config.base,'/ok/')
 }
 assert.ok(limits.size)
 assert.doesNotMatch(JSON.stringify([...limits]),/secret/)
})
