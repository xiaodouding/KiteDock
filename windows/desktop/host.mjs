import {spawn} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import http from 'node:http';
import net from 'node:net';
import {once} from 'node:events';
const host='127.0.0.1';
async function listen(s){s.listen(0,host);await once(s,'listening');return s.address().port}
// One desktop handshake only. No bearer token in environment, arguments or files.
export async function endpoint(wsPort,token,connected){
  let front,back;
  const ticket='/'+randomBytes(32).toString('hex');
  const gate=http.createServer((req,res)=>res.writeHead(403).end());
  const port=await listen(gate), authority=`${host}:${port}`;
  gate.on('upgrade',(req,s,head)=>{
    const h=req.headers;
    if(front||s.remoteAddress!==host||h.host!==authority||req.method!=='GET'||req.url!==ticket||
       'origin' in h||h.upgrade?.toLowerCase()!=='websocket'||h['sec-websocket-version']!=='13'||
       !/^[a-zA-Z0-9+/]{22}==$/.test(h['sec-websocket-key']||'')){
      s.on('error',()=>{});s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return;
    }
    front=s;gate.close();
    back=net.connect(wsPort,host,()=>{
      back.write(`GET / HTTP/1.1\r\nHost: ${host}:${wsPort}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${h['sec-websocket-key']}\r\nAuthorization: Bearer ${token}\r\n\r\n`);
      if(head.length)back.write(head);
      back.once('data',data=>{if(data.toString('ascii',0,12)==='HTTP/1.1 101')connected()});
      front.pipe(back).pipe(front);
    });
    for(const sock of [front,back]){sock.on('error',()=>sock.destroy());sock.on('close',()=>{front.destroy();back.destroy()})}
  });
  return {url:`ws://${authority}${ticket}`,close(){gate.close();front?.destroy();back?.destroy()}};
}
// Detached from the phone panel. Only the desktop lifetime owns this backend.
async function hostDesktop(){
  const cli=process.env.DIRECTOR_EXE,program=resolve(dirname(cli),'..','ChatGPT.exe');
  const probe=net.createServer(),port=await listen(probe);await new Promise(ok=>probe.close(ok));
  const token=randomBytes(32).toString('base64url');
  const backend=spawn(cli,['app-server','--listen',`ws://${host}:${port}`,'--ws-auth','capability-token','--ws-token-sha256',createHash('sha256').update(token).digest('hex')],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  let log="",gate,ready=false,started=false;
  function stop(){gate?.close();backend.kill()}
  const timer=setTimeout(()=>{if(!ready)stop()},45000);
  backend.once('exit',()=>{clearTimeout(timer);gate?.close();if(process.connected)process.disconnect()});
  backend.stderr.on('data',async b=>{
    if(started)return; log=(log+b).slice(-4096);if(!log.includes('listening'))return;started=true;
    try{
      gate=await endpoint(port,token,()=>{
        ready=true;clearTimeout(timer);if(process.connected)process.send({port,token},()=>{if(process.connected)process.disconnect()});
      });
      const app=spawn(program,[],{env:{...process.env,CODEX_APP_SERVER_WS_URL:gate.url},stdio:'ignore',windowsHide:false});
      app.on('error',stop);app.on('exit',stop);
    }catch{stop()}
  });
}
if(process.argv.includes('--desktop-host')&&process.send)await hostDesktop();
