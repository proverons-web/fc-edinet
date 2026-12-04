import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {renderToStaticMarkup} from 'react-dom/server';
const require = createRequire(import.meta.url);
const map = JSON.parse(fs.readFileSync('app/admin/site-analytics/world-map.json', 'utf8'));
let requestedDays = 30;
const calls = [];
function load(file) {
  const code = ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const scope = {exports:{}, require: name => {
    if(name.endsWith('.css')) return {};
    if(name === './world-map.json') return map;
    if(name === './VisitorMap') return load('app/admin/site-analytics/VisitorMap.tsx');
    if(name === 'next/link') return {default:({children,...props})=>require('react').createElement('a',props,children),__esModule:true};
    if(name === 'next/cache') return {unstable_cache:fn=>fn};
    if(name === '@/lib/editorial') return {requireAdmin:async()=>({supabase:{rpc:async(name,args)=>{
      calls.push(name);assert.equal(args.p_days, requestedDays);
      return {error:null,data:{summary:{period_unique:10}, comparison:{}, countries:[{country_code:'MD',unique_visitors:8}],devices:[],locales:[],daily:Array.from({length:requestedDays},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10)+'T00:00:00',unique:i%4}))}};
    }}})};
    return require(name);
  }};
  vm.runInNewContext(code,scope,{filename:file});return scope.exports;
}
const Page = load('app/admin/site-analytics/page.tsx').default;
for(const days of [30,90,365]) {
  requestedDays=days;
  const html=renderToStaticMarkup(await Page({searchParams:Promise.resolve({period:String(days)})}));
  assert.equal((html.match(/class="analyticsDailyColumn /g)||[]).length,days);
  assert.doesNotMatch(html,/period=7|Уникальные IP · 7 дней|Откуда приходят/);
  assert.equal((html.match(/role="tooltip"/g)||[]).length,days);
  assert.ok(html.includes('analyticsOverview') && html.includes('analyticsComparison'));
  assert.ok((html.match(/<path /g)||[]).length>150,'actual country boundaries are present');
  if(days>30)assert.doesNotMatch(html,/analyticsDailyColumn[^]*?<small>/);
}
assert.ok(calls.every(name=>name==='admin_site_analytics'),'no grouped traffic RPC');
assert.ok(map.some(c=>c.code==='MD') && map.some(c=>c.code==='FR'));
console.log('PASS rendered analytics: 30/90/365 daily columns, tooltips, no seven-day tab, real country geometry, one RPC');
