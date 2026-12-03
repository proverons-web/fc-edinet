import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import ts from 'typescript';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const map = JSON.parse(fs.readFileSync('lib/public-asset-map.json','utf8'));
const source = fs.readFileSync('lib/public-asset.ts','utf8');
const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
const exports = {};
new Function('exports','require',compiled)(exports, name=>name==='./public-asset-map.json'?map:require(name));
const {publicAsset}=exports;
const host='https://xdfzxulxvfjagxyezqtz.supabase.co/storage/v1/object/public/';
for(const [key, target] of Object.entries(map)){
 assert.match(key,/^(club|news|teams|media|homepage|players|partners)\//);
 assert.match(target,/^\/media-cache\/[0-9a-f]{24}\.(webp|png|jpg)$/);
 const bytes=fs.readFileSync('public'+target);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex').slice(0,24),target.split('/').at(-1).split('.')[0]);
 const url=host+key.split('/').map(encodeURIComponent).join('/');
 assert.equal(publicAsset(url),target);
 assert.equal(publicAsset(url+'?v=2'),url+'?v=2');
}
for(const url of [undefined,null,'','/brand/logo.png','https://example.com/storage/v1/object/public/club/a.png',host+'avatars/user.png',host+'news/unknown.webp'])assert.equal(publicAsset(url),url);
assert.ok(Object.keys(map).length>=90);
console.log('Verified local file hashes, exact-origin routing, fallback, and',Object.keys(map).length,'public image entries.');
