import {updates} from './updates.mjs';
import {pictures,preview} from './preview.mjs';
import {voice} from './voice.mjs';
import {Transfers} from './files.mjs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import http from 'node:http';
import {BlockList} from 'node:net';
import {enroll,startRemote,publicRoute} from './remote.mjs';
import https from 'node:https';
import {randomBytes,randomInt,X509Certificate,createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {manage,read,send,queuedIds,closeReader,choices} from './bridge.mjs';
const asset=f=>fileURLToPath(new URL(f,import.meta.url));
const page=readFileSync(asset('index.html'));
const ip=process.env.DIRECTOR_IP;
const demo=process.argv.includes('--selftest') && ip==='127.0.0.1';
if(process.argv.includes('--selftest')&&!demo)throw Error('Loopback only');
const checkUpdates=updates(demo);
void checkUpdates();
const deskPort=demo?47861:47881, phonePort=deskPort+1;
const local='127.0.0.1:'+deskPort, mobile=ip+':'+phonePort;
if(!demo&&!/^(192\.168\.\d+|10\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+)\.\d+$/.test(ip))throw Error('Private address required');
const subnet=new BlockList();
const bits=demo?32:Number(process.env.KITE_PREFIX);
if(!Number.isInteger(bits)||bits<8||bits>32)throw Error('Invalid subnet');
subnet.addSubnet(ip,bits,'ipv4');
const recordPath=demo?join(process.env.TEST_FILES,'lab.bin'):join(process.env.LOCALAPPDATA,'KiteDock','identity.bin');
function vault(args,input){
  try{return execFileSync(process.env.DIRECTOR_PY,['-B',asset('identity.py'),recordPath,...args],{input,windowsHide:true,timeout:15000,encoding:'utf8',stdio:['pipe','pipe','pipe']})}
  catch{throw Error('Unable to open or update the Windows protected device record.')}
}
let grant,key,cert,svg;
function persist(next){vault(['grant'],JSON.stringify(next));grant=next}
const digest=token=>createHash('sha256').update(token).digest();
function endSession(){
  session='';until=0;snapshot=null;windows.clear();
  for(const res of streams.keys())res.end();streams.clear();clearTimeout(tick);
}
function authorize(res,reply,token){
  endSession();
  if(!files){files=newFiles();pairId=randomBytes(16).toString('hex')}
  session=randomBytes(32).toString('hex');until=Date.now()+7200000;
  res.setHeader('Set-Cookie',`__Host-director=${session}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=7200`);
  return reply(200,{token,pairId});
}
let lan,identity,starting=false,session='',pin='',until=0,attempts=0,sending=false;
const used=new Map(),waiting=new Map(),recent=[];
let thread=demo?'sample':'empty';
let pairId='',files,active=thread,threads=[];
const empty=()=>({id:'empty',name:'请选择或新建聊天',title:'请选择或新建聊天',primary:true});
let primary=demo?{id:thread,name:'示例',title:'示例',primary:true}:empty();
function setPrimary(t){primary={...t,primary:true};thread=t.id}
async function loadFirst(owner){
  const scope=grant;
  const rows=scope.dynamic?await choices():scope.main?await choices(scope.main):[];
  if(owner!==session||grant!==scope||active!=='empty')return;
  const row=rows.find(t=>t.id===scope.main)||(scope.dynamic?rows[0]:null);
  if(row){
    if(scope.main!==row.id)persist({...scope,main:row.id});
    setPrimary(row);selectChat(primary);
  }
}
const fixed=()=>[primary];
const blanks=new Map(), windows=new Map();
async function directory(one){
  if(!grant.dynamic)return thread!=='empty'&&(!one||one===thread)?[primary]:[];
  const list=demo?[primary,...demoChoices]:await choices(one);
  const rows=new Map(list.filter(t=>!one||one===t.id).map(t=>[t.id,t]));
  for(const [id,row] of blanks){if(rows.has(id))blanks.delete(id);else if(!one||one===id)rows.set(id,row)}
  if(rows.has(thread))rows.get(thread).primary=true;
  return [...rows.values()];
}
const lookup=async id=>(await directory(id)).find(t=>t.id===id);
function frameQueue(target,messages){return [...waiting.values()].filter(m=>m.target===target&&!messages?.some(r=>r.id===m.id)).map(({id,text,delivery})=>({id,text,role:'me',waiting:true,delivery}))}
function selectChat(t){
  threads=t.id===thread?[t]:fixed();
  if(!threads.some(v=>v.id===t.id))threads.push(t);
  active=t.id;snapshot=null;
  if(demo&&!samples.has(active))samples.set(active,[]);
  for(const state of streams.values())state.last='';
  publish();wake();
}
const demoChoices=[{id:'second',name:'测试聊天',title:'测试聊天',revision:'1'},{id:'private',name:'其他聊天',title:'其他聊天',revision:'1'}];
const samples=new Map();
const newFiles=()=>new Transfers(demo?process.env.TEST_FILES:join(process.env.LOCALAPPDATA,'KiteDock','传输文件'));
let tunnel=null;
function closeRemote(){const old=tunnel;tunnel=null;old?.close()}
function refreshRemote(){
  const route=grant?.route;
  if(!lan||!route?.seed||grant.paused){closeRemote();return}
  if(tunnel?.failed)closeRemote();
  if(tunnel)return;
  const s=https.createServer({key,cert,minVersion:'TLSv1.2',requestTimeout:300000,headersTimeout:8000},handle(false,route));
  try{tunnel=startRemote(route,grant.hash,s,demo)}catch{console.warn('Remote unavailable. LAN is still active.')}
}
setInterval(refreshRemote,10000).unref();
function reset(){
  closeRemote();
  if(!demo)setPrimary(empty());active=thread;threads=[];blanks.clear();samples.clear();files?.close();files=null;pin=pairId='';identity=null;endSession();recent.length=0;used.clear();waiting.clear();snapshot=null;if(lan){lan.close();lan.closeAllConnections();lan=null}}
export function shutdown(){reset();closeReader();desk.close();desk.closeAllConnections();setTimeout(()=>process.exit(0),1200).unref()}
function listen(s,port,addr){return new Promise((ok,fail)=>{s.once('error',fail);s.listen(port,addr,()=>{s.off('error',fail);ok()})})}
async function enable(selected,remoteOnPair=true){
  if(starting||lan)return;
  starting=true;
  threads=[primary];
  if(demo)for(const t of threads)samples.set(t.id,t.id===thread?[...sample]:[]);
  try{
    if(!grant){
      identity={remoteOnPair,fingerprint:new X509Certificate(cert).fingerprint256,qr:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')};
      pin=String(randomInt(10000000,100000000));attempts=0;until=Date.now()+600000;
    }
    lan=https.createServer({key,cert,minVersion:'TLSv1.2',requestTimeout:300000,headersTimeout:8000},handle(false));
    lan.maxConnections=16;
    await listen(lan,phonePort,ip);
    if(grant?.paused)persist({...grant,paused:false});
    refreshRemote();
  }catch(e){reset();throw e}finally{starting=false}
}
// One reader for all visible phone tabs. Only filtered, changed messages go over TLS.
const streams=new Map();
let tick,fastUntil=0,burstUntil=0;
const sample=demo?[{id:'a',role:'me',text:'现在能看到电脑上的对话吗？'},{id:'b',role:'progress',text:'正在核对当前会话。'},{id:'c',role:'reply',text:'能。手机消息会进入当前对话。'}]:null;

if(demo)pictures(sample[2],{type:'userMessage',content:[{type:'image',url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}]},'');
function wake(){clearTimeout(tick);if(streams.size&&!pumping)tick=setTimeout(pump,0)}
let pumping=false,snapshot=null;
function publish(){
  if(!streams.size||!session||Date.now()>=until)return;
  const view=snapshot?.active===active?snapshot:{syncing:true};
  const queue=frameQueue(active,view.messages);
  const frame={route:publicRoute(grant?.route),relayReady:!!tunnel?.online,threads,active,dynamic:!!grant?.dynamic,canSend:threads.some(t=>t.id===active),...view,queue,files:files.list()};
  const data=JSON.stringify(frame);
  const now=Date.now();
  for(const [res,state] of streams){
    if(state.last===data&&now-state.at<(view.activity?3000:8000))continue;
    const pulse=view.activity?{target:active,pulse:view.activity,clock:now}:{};
    const writable=res.write(JSON.stringify(state.last===data?pulse:{...frame,clock:now})+'\n');
    state.last=data;state.at=now;
    if(!writable&&res.writableLength>512000)res.destroy();
  }
}
async function pump(){
  if(pumping||!streams.size)return;
  pumping=true;
  let delay=1200;
  const target=active,owner=session;
  // Never retire a message added after this read started.
  const pending=[...waiting.values()].filter(m=>m.target===target);
  try{
    if(target==='empty'){
      await loadFirst(owner);
      if(owner===session&&active==='empty'){
        snapshot={active:target,messages:[]};publish();delay=5000;
      }else delay=0;
      return;
    }
    if(demo&&pending.some(m=>m.text==='模拟进度读取失败')&&!samples.get(target).some(m=>m.text==='模拟进度读取失败'))throw Error('test read failure');
    const result=demo?{messages:samples.get(target).slice(-24)}:await read(target,true);
    const {messages}=result;
    if(demo){
      const last=messages.at(-1);
      result.done=messages.findLast(m=>m.role==='reply')?.id||'';
      result.attention=last?.text==='模拟等待批准'?'approval':'';
      result.activity=last&&last.role!=='reply'?{phase:last.role==='me'?'thinking':'executing',started:last.time}:null;
    }
    const unseen=pending.filter(m=>!messages.some(row=>row.id===m.id));
    const ids=!demo&&unseen.length?await queuedIds(target).catch(()=>null):null;
    if(owner!==session||target!==active){delay=0;return}
    const now=Date.now();
    for(const m of pending){
      if(!unseen.includes(m))waiting.delete(m.id);
      else if(ids&&!ids.has(m.id)){
        // The desktop may dequeue just before the user message is persisted.
        m.absentSince??=now;
        if(now-m.absentSince>3000)waiting.delete(m.id);
      }else m.absentSince=null;
    }
    snapshot={active:target,...result};
    publish();
    if(now<burstUntil)delay=200;
    else if(now<fastUntil||result.activity||pending.length)delay=450;
  }catch{
    if(owner!==session||target!==active){delay=0;return}
    snapshot={active:target,unavailable:true};publish();delay=2000;
  }finally{pumping=false;if(streams.size)tick=setTimeout(pump,delay)}
}
function handle(admin,route=null){return async(req,res)=>{
 const reply=(code,data={})=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
 const host=admin?local:route?(/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(req.headers.host)?req.headers.host:null):mobile, origin=(admin?'http://':'https://')+host;
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
 if(req.headers.host!==host)return reply(403);
 const permitted=()=>!route||!!tunnel&&grant?.route===route&&!grant.paused;
 if(route){
   if(!permitted()||req.url==='/pair')return reply(403);
 }else if(!admin&&!subnet.check(req.socket.remoteAddress,'ipv4'))return reply(403);
 if(admin&&req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page)}
 if(req.method!=='POST'||req.headers.origin!==origin)return reply(403);
 const auth=()=>permitted()&&!!session&&Date.now()<until&&req.headers.cookie?.split('; ').includes('__Host-director='+session);
 if(!admin&&req.url==='/voice'){
   const owner=session,target=active;
   return voice(req,()=>owner===session&&auth()&&target===active,reply);
 }
 if((req.url==='/upload'||req.url==='/chunk')&&req.headers['content-type']==='application/octet-stream'){
   if(!files||!session||Date.now()>=until||(!admin&&!auth()))return reply(401);
   if((admin||req.url==='/chunk')&&req.headers['x-pair-id']!==pairId)return reply(409);
   const owner=session;
   const completed=await files.store(req,admin,()=>permitted()&&session===owner&&Date.now()<until,reply);if(admin&&completed)wake();return;
 }
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''))return reply(403);
 try{
  let buf='';req.setEncoding('utf8');for await(const chunk of req){buf+=chunk;if(buf.length>12000)return reply(413)}
  if(!permitted())return reply(403);
  let input;try{input=JSON.parse(buf);if(!input||typeof input!=='object')return reply(400)}catch{return reply(400)}
  if(admin){
    if(req.url==='/updates')return reply(200,await checkUpdates(input.refresh===true));
    if(req.url==='/kitedock-status')return reply(200,{
      product:'KiteDock-2',active:!!lan,trusted:!!grant,ip:mobile,route:!!grant?.route?.seed,ready:!!tunnel?.online,pairId:session?pairId:null,
      ...(lan&&!grant?{fingerprint:identity.fingerprint,pin,remoteOnPair:identity.remoteOnPair}:{})
    });
    if(req.url==='/stop'){res.once('finish',shutdown);return reply(200)}
    if(starting&&req.url!=='/status')return reply(409);
    if(req.url==='/off'){if(grant)persist({...grant,paused:true});reset()}
    if(req.url==='/forget'){persist(null);reset()}
    if(req.url==='/continue'){
      if(lan||!grant)return reply(409);
      await enable(grant.selected);
    }
    if(req.url==='/on'){
      if(lan||starting||grant)return reply(409);
      if(Array.isArray(input)||Object.keys(input).some(k=>k!=='remote')||
         ('remote' in input&&typeof input.remote!=='boolean'))return reply(400);
      await enable([],input.remote);
    }
    if(req.url==='/kitedock-remote'){
      if(input.enabled!==true||!session||!pairId||input.pairId!==pairId)return reply(409);
      req.url='/route';
    }
    if(req.url==='/route'){
      if(!grant||!lan||sending&&input.enabled!==false)return reply(409);
      if(typeof input.enabled!=='boolean')return reply(400);
      if(input.enabled!==!!grant.route?.seed){
        persist({...grant,route:input.enabled?enroll():null});
        closeRemote();refreshRemote();publish();
      }
    }
    if(req.url==='/expand'||req.url==='/restrict'){
      if(!grant||!lan||sending)return reply(409);
      persist({...grant,dynamic:req.url==='/expand'});
      if(!grant.dynamic){windows.clear();selectChat(primary)}
      else publish();
    }
    if(['/route','/status','/on','/off','/forget','/continue','/expand','/restrict'].includes(req.url))return reply(200,{
      product:'KiteDock-2',route:!!grant?.route?.seed,ready:!!tunnel?.online,remote:!!tunnel?.path,path:tunnel?.path||'',
      dynamic:!!grant?.dynamic,
      active:!!lan,trusted:!!grant,paired:!!session,online:!!streams.size,pairId:session?pairId:null,until,ip:mobile,
      threads:lan?threads:grant?[primary,...grant.selected]:[],files:files?.list()||[],...(lan&&!grant?{...identity,pin}:{})});
    return reply(404);
  }else{
    if(!lan||starting)return reply(410);
    if(req.url==='/probe')return reply(200,{reachable:true});
    if(req.url==='/pair'){
      if(grant||!pin||Date.now()>=until)return reply(403);
      if(input.pin!==pin){if(++attempts>=5){pin='';until=0}return reply(401)}
      const token=randomBytes(32).toString('hex');
      // The local pairing preference applies only to this PIN, never to saved devices.
      let route=null;
      if(identity.remoteOnPair){
        try{route=enroll()}catch{console.warn('Remote setup unavailable. Pairing over LAN only.')}
      }
      persist({hash:digest(token).toString('hex'),selected:[],scopeVersion:15,dynamic:true,paused:false,route});
      pin='';identity=null;refreshRemote();return authorize(res,reply,token);
    }
    if(req.url==='/resume'){
      if(!grant||typeof input.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token)||
         !timingSafeEqual(digest(input.token),Buffer.from(grant.hash,'hex')))return reply(403);
      return authorize(res,reply);
    }
    if(!auth())return reply(401);
    if(req.url==='/updates'){
      const owner=session,info=await checkUpdates(input.refresh===true);
      if(owner!==session||!auth())return reply(401);
      return reply(200,info);
    }
    if(req.url==='/download')return files.download(input.id,res,reply,input.offset,auth);
    if(req.url==='/logout'){endSession();return reply(200)}
    if(req.url==='/forget'){persist(null);endSession();res.once('finish',reset);return reply(200)}
    if(req.url==='/stream'){
      if(streams.size>=3)return reply(429);
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'});res.flushHeaders();
      streams.set(res,{last:'',at:0});
      res.once('close',()=>{streams.delete(res);if(!streams.size)clearTimeout(tick)});
      publish();wake();return;
    }
    const owner=session,scope=grant;
    const same=()=>owner===session&&scope===grant&&auth();
    const win=input.window?windows.get(input.window):null;
    if(input.window&&(!win||win.id!==input.threadId))return reply(403);
    const target=win?win.id:active;
    const valid=()=>same()&&(win?windows.get(input.window)===win:active===target);
    if(req.url==='/directory'||req.url==='/switch'){
      const switching=req.url==='/switch';
      const list=await directory(switching?input.threadId:undefined);
      if(!same())return reply(403);
      if(!switching)return reply(200,{list,dynamic:!!grant.dynamic});
      const t=list.find(t=>t.id===input.threadId);
      if(!t)return reply(403);
      if(sending)return reply(429);
      if(thread==='empty'){persist({...grant,main:t.id});setPrimary(t)}
      selectChat(t);return reply(200,{active});
    }
    if(req.url==='/image'){
      const view=win?win.view:snapshot;
      if(input.threadId!==target)return reply(403);
      const file=win?null:files.files.get(input.id);
      if(!file?.out&&view?.active!==target)return reply(403);
      const source=file?.out?[{sources:[{id:file.id,kind:'attachment',value:file.path.replaceAll('\\','/')}]}]:view.messages;
      const bytes=await preview(source,input.id,input.large);
      if(!valid())return reply(403);
      if(!bytes)return reply(404);
      res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':bytes.length});return res.end(bytes);
    }
    if(req.url==='/window'){
      if(!win||!valid())return reply(403);
      const t=await lookup(target);if(!t||!valid())return reply(403);
      const view=demo?{messages:samples.get(target)||[]}:await read(target);
      if(!valid())return reply(403);
      for(const m of view.messages)if(waiting.get(m.id)?.target===target)waiting.delete(m.id);
      win.view={active:target,...view};
      return reply(200,{...win.view,threads:[t],queue:frameQueue(target,view.messages),clock:Date.now(),canSend:true});
    }
    if(req.url==='/manage'){
      const {op,id}=input;
      if(win||input.threadId!==active||!valid())return reply(409);
      if(!['new','fork','rename','read','unread','archive','delete','window','inspect'].includes(op)||typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id))return reply(400);
      if(!scope.dynamic&&!['window','inspect'].includes(op))return reply(403);
      if(sending||used.has(id))return reply(409);
      if(op!=='inspect')used.set(id,{target});sending=true;
      try{
        const row=op==='new'?null:await lookup(target);
        if((!row&&op!=='new')||!valid())return reply(403);
        if(op==='inspect')return reply(200,{row});
        if(op==='window'){
          if(windows.size>=4)windows.delete(windows.keys().next().value);
          const key=randomBytes(16).toString('hex');windows.set(key,{id:target});return reply(200,{window:key});
        }
        const removing=op==='archive'||op==='delete';
        if(removing&&(target===thread||input.confirm!==op||input.title!==row.title||input.updated!==row.updated||input.revision!==row.revision))return reply(409);
        if(['unread','read'].includes(op)&&(!row.revision||input.revision!==row.revision))return reply(409);
        const name=typeof input.name==='string'?input.name.trim():'';
        if(['new','fork','rename'].includes(op)&&(!name||name.length>100||/[\x00-\x1f]/.test(name)))return reply(400);
        let result;
        if(!demo)result=await manage(op,row,name,valid);
        else if(op==='new'||op==='fork'){
          result={id:randomBytes(16).toString('hex'),name,title:name,revision:'1'};demoChoices.push(result);
          samples.set(result.id,op==='fork'?[...(samples.get(target)||[])]:[]);
        }else if(removing)demoChoices.splice(demoChoices.indexOf(row),1);
        else if(op==='rename')Object.assign(row,{name,title:name});
        else row.unread=op==='unread';
        if(!valid())return reply(409);
        if(op==='new'||op==='fork'){
          if(!demo&&op==='new'){if(blanks.size>=100)blanks.delete(blanks.keys().next().value);blanks.set(result.id,result);}
          if(thread==='empty'){persist({...grant,main:result.id});setPrimary(result)}
          selectChat(result);
        }else if(removing){
          blanks.delete(target);for(const [k,w] of windows)if(w.id===target)windows.delete(k);
          selectChat(primary);
        }else{
          if(op==='rename'){row.title=name;row.name=name+' · '+target.slice(-6)}
          else row.unread=op==='unread';
          threads=threads.map(t=>t.id===target?row:t);publish();
        }
        return reply(200,{active});
      }catch(e){return reply(e.message==='Busy'?423:503)}finally{sending=false}
    }
    if(req.url==='/receipt'){
      const item=used.get(input.id);
      if(!item||item.target!==input.threadId)return reply(404);
      return reply(200,{queued:item.queued,delivery:item.delivery});
    }
    if(req.url==='/send'){
      if(target==='empty')return reply(409);
      if(input.threadId!==target)return reply(409);
      const {id,text}=input;
      const suffix=files.describe(input.attachments??[]);
      if(suffix===null)return reply(400);
      if(typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id)||typeof text!=='string'||(!text.trim()&&!suffix)||text.length>2000||text.includes('\0'))return reply(400);
      if(used.has(id))return reply(409);
      const now=Date.now();
      while(recent.length&&now-recent[0]>=10000)recent.shift();
      if(sending||recent.length>=20)return reply(429);
      const item={target,queued:false};
      used.set(id,item);sending=true;recent.push(now);
      try{
        // Headers acknowledge receipt only. The body confirms the queue separately.
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.flushHeaders();
        const start=performance.now();
        fastUntil=Date.now()+30000;
        const bodyText=(text.trim()||'请查收附件，等待我说明用途。')+suffix;
        if(!demo){
          if(!await lookup(target)||!valid())throw Error('Unavailable');
          item.delivery=await send(bodyText,id,target,valid);
        }
        else {
          item.delivery=text==='第二条补充指令'?'steered':'queued';
          await new Promise(ok=>setTimeout(ok,300));
          if(text==='模拟队列失败')throw Error('unconfirmed');
          for(const [ms,role,body] of [[650,'me',bodyText],[1200,'progress','模拟进度'],[1850,'reply','模拟完成']]){
            setTimeout(()=>{if(session===owner&&samples.has(target)){samples.get(target).push({id:role==='me'?id:id+role,role,text:body,time:Math.floor(Date.now()/1000)});wake()}},ms);
          }
        }
        item.queued=item.delivery==='queued';
        if(used.get(id)===item){
          if(waiting.size>=64)waiting.delete(waiting.keys().next().value);
          waiting.set(id,{id,target,text:bodyText,delivery:item.delivery});publish();
        }
        if(demo&&text==='模拟回执断开')return res.destroy();
        burstUntil=Date.now()+1000;
        wake();return res.end(JSON.stringify({queued:item.queued,delivery:item.delivery,queueMs:Math.round(performance.now()-start)}));
      }catch{return res.end(JSON.stringify({queued:false}))}finally{sending=false}
    }
  }

  return reply(404);
 }catch{return reply(503)}
}}
const desk=http.createServer(handle(true));
await listen(desk,deskPort,'127.0.0.1');
({grant,key,cert,svg}=JSON.parse(vault([ip,String(phonePort)])));
if(grant&&grant.scopeVersion!==15)throw Error('Incompatible device record');
export const needsSetup=()=>!grant;
if(grant&&!grant.paused)await enable(grant.selected);
setInterval(()=>{
  if(!lan||starting||Date.now()<until)return;
  if(!grant)reset();else if(session)endSession();
},2000).unref();
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
