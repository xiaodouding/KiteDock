import assert from 'node:assert/strict';
import {updates,validate} from '../windows/desktop/updates.mjs';
import {readFileSync} from 'node:fs';
const config=JSON.parse(readFileSync(process.argv[2]+'/desktop/release.json','utf8'));
const base=validate(config),share='https://pan.quark.cn/s/EXAMPLE?pwd=A123',feed='https://example.invalid/kite.json';
const next={...config,share,desktop:'2.10',minDesktop:'2.4',android:'1.10.0',code:18,zipSha256:'a'.repeat(64),apkSha256:'b'.repeat(64)};
let n=0;
global.fetch=async(url,opts)=>{n++;assert.equal(String(url),feed);assert.equal(opts.redirect,'error');return Response.json(next)};
assert.equal((await updates(false,config)()).source,'local');
assert.equal((await updates(true,{...config,feed,share:''})()).source,'local');
assert.equal((await updates(false,{...config,share})()).share,share);assert.equal(n,0);
const check=updates(false,{...config,feed});const [r,s]=await Promise.all([check(),check(true)]);
assert.deepEqual(r,s);assert.equal(r.source,'online');assert(r.desktopUpdate&&r.pcFirst);assert.equal(r.share,share);await check();await check(true);assert.equal(n,1);
for(const mod of [{share:''},{share:'http://pan.quark.cn/s/q'},{share:share+'.other'},{share:'https://pan.quark.cn.evil.test/s/a'},{share:'https://pan.quark.cn@evil.test/s/a'},{share:share+'&to=evil'},{share:'javascript:alert(1)'},{desktop:'2.2'},{minDesktop:'5.0'},{code:16},{code:17},{apkSha256:'x'},{zipSha256:1},{android:'1.9.1'},{notes:'x'.repeat(1000)}])assert.throws(()=>validate({...next,...mod},base));
assert.equal((await updates(false,{...config,feed:'http://example.invalid/x'})()).source,'error');assert.equal(n,1);
for(const bad of [()=>Response.redirect(feed),()=>new Response('oops'),()=>new Response(' '.repeat(17000)+JSON.stringify(next)),()=>Response.json({...next,share:'https://bad.invalid/s/q'}),()=>{throw Error('offline')}]){
 global.fetch=bad;const res=await updates(false,{...config,feed,share})();assert.equal(res.source,'error');assert.equal(res.share,'');assert.equal(res.code,17);
}
console.log('Offline feed checks PASS: no source, share only, mock HTTPS, cache, numeric comparison, incompatible PC, spoofed host, invalid data, network failure');
