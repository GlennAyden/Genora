import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contentLanguage} from './content-language.mjs'
test('language is scoped to explicit Markdown metadata',()=>{
 assert.equal(contentLanguage(),undefined)
 assert.equal(contentLanguage('lang: "id-id" # project'),'id-ID')
 assert.equal(contentLanguage('language: en','id'),'en')
 assert.equal(contentLanguage('lang: en-INVALID-INVALID','id'),'id')
 assert.equal(contentLanguage('lang: id" onclick="x','en'),'en')
 assert.equal(contentLanguage('  language: fr'),undefined)
})
