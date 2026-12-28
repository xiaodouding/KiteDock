import {readFileSync} from 'node:fs';
const quark=/^https:\/\/pan\.quark\.cn\/s\/[a-zA-Z0-9_-]{1,100}(?:\?pwd=[a-zA-Z0-9]{1,16})?$/;
const hash=/^[a-f0-9]{64}$/;
function version(v){
  if(typeof v!=='string'||!/^\d{1,4}\.\d{1,4}(?:\.\d{1,4})?$/.test(v))throw Error('Invalid version');
  const [major,minor,patch=0]=v.split('.').map(Number);
  return (major*10000+minor)*10000+patch;
}
export function validate(m,base){
  const {desktop,android,code,minDesktop,notes,share,apkSha256,zipSha256}=m;
  if(m.product!=='KiteDock'||version(minDesktop)>version(desktop)||typeof android!=='string'||!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(android)||
     !Number.isSafeInteger(code)||code<1||code>2100000000||typeof notes!=='string'||notes.length>800||
     typeof share!=='string'||!(share===''&&!base||quark.test(share))||typeof apkSha256!=='string'||!hash.test(apkSha256))throw Error('Invalid release');
  if(base){
    if(typeof zipSha256!=='string'||!hash.test(zipSha256)||version(desktop)<version(base.desktop)||code<base.code||
       (code===base.code?(android!==base.android||apkSha256!==base.apkSha256):version(android)<=version(base.android)))throw Error('Inconsistent release');
  }
  return {desktop,android,code,minDesktop,notes,share,apkSha256,zipSha256:base?zipSha256:''};
}
async function online(feed,base){
  const u=new URL(feed);
  if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('Invalid update source');
  const response=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(5000),credentials:'omit',cache:'no-store'});
  const parts=[];let size=0;
  if(response.status!==200){await response.body?.cancel();throw Error('No manifest')}
  for await(const chunk of response.body){
    if((size+=chunk.length)>16384)throw Error('Manifest too large');
    parts.push(chunk);
  }
  return validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts))),base);
}
export function updates(demo=false,config=JSON.parse(readFileSync(new URL('./release.json',import.meta.url),'utf8'))){
  const base=validate(config),feed=!demo&&config.feed;
  function report(m,source,status){
    return {...m,source,status,installed:base.desktop,bundled:base.android,
      pcFirst:version(m.minDesktop)>version(base.desktop),desktopUpdate:version(m.desktop)>version(base.desktop)};
  }
  const local=report(base,'local','未配置在线清单，仅对比电脑随包版本。');
  let last=0,cached,pending;
  return async function check(refresh=false){
    if(!feed)return local;
    if(pending)return pending;
    if(cached&&Date.now()-last<(refresh?15000:cached.source==='error'?60000:6*3600000))return cached;
    pending=online(feed,base).then(m=>report(m,'online','已取得在线版本清单。'),()=>
      report({...base,share:''},'error','在线检查失败，仅对比电脑随包版本。'))
      .then(result=>{last=Date.now();cached=result;pending=null;return result});
    return pending;
  };
}
