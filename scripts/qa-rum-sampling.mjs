import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=fs.readFileSync('app/components/RealUserMetrics.tsx','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
function collector(random){
 const sent=[],listeners={}; let callback,decisions=0;
 const math=Object.create(Math);math.random=()=>{decisions++;return random;};
 const scope={exports:{},Math:math,Blob,URL,location:{href:'https://fc-edinet.vercel.app/',origin:'https://fc-edinet.vercel.app'},
  window:{innerWidth:1000,location:{pathname:'/'},addEventListener:(key,fn)=>listeners[key]=fn,removeEventListener:()=>{}},
  navigator:{sendBeacon:(url,blob)=>{sent.push(blob);return true;}},
  require:name=>name==='react'?{useEffect:fn=>fn()}:name==='next/web-vitals'?{useReportWebVitals:fn=>callback=fn}:(()=>{throw Error(name);})()};
 vm.runInNewContext(code,scope);scope.exports.default();
 for(const name of ['LCP','CLS','FCP','TTFB','INP'])callback({id:name,name,value:1});
 assert.equal(decisions,1,'sampling must use one decision for all document vitals');
 listeners.error({filename:'https://fc-edinet.vercel.app/app.js'});
 return sent;
}
assert.equal(collector(0.99).length,1,'unsampled documents must still report browser errors');
assert.equal(collector(0.01).length,6,'sampled documents must report all vitals and errors');
assert.equal(collector(0.25).length,1,'25% boundary is exclusive');
console.log('PASS coherent 25% vitals sampling; browser errors retained in both groups');
