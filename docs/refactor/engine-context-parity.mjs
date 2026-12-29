import fs from 'node:fs'
import assert from 'node:assert/strict'
import {stripTypeScriptTypes} from 'node:module'
const root=process.argv[2],before=process.argv[3],after=process.argv[4]
const {openBloodWasm,caseFile}=await import('./engine-after.mjs')
const buffer=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const b=await openBloodWasm(buffer(before)),p=await openBloodWasm(buffer(after))
const src=fs.readFileSync(root+'/src/test/blood-engine.test.ts','utf8')
const script=stripTypeScriptTypes(src.slice(src.indexOf('const firstBoard ='),src.indexOf("describe('Blood engine")),{mode:'strip'})+'\nreturn verifyEmptyPlinth;'
function expect(actual,hint){const check=test=>assert.ok(test,hint);return {toBe:expected=>check(Object.is(actual,expected)),toEqual:expected=>assert.deepEqual(actual,expected,hint),toMatch:expected=>assert.match(actual,expected,hint),toContain:expected=>check(actual.includes(expected)),not:{toEqual:expected=>assert.notDeepEqual(actual,expected,hint),toContain:expected=>check(!actual.includes(expected))}}}
const verify=new Function('expect','emptyPlinthCase',script)(expect,caseFile)
let calls=0
verify((request,prefix)=>{const prior=b(request,prefix),newer=p(request,prefix);assert.deepEqual(newer,prior);calls++;return newer})
console.log(JSON.stringify({exactFullRuleTraceParity:calls}))
