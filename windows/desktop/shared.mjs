import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
const {ws:WS}=createRequire(import.meta.url)(resolve(dirname(process.execPath),'../node_modules/playwright-core/lib/utilsBundle.js'));
let current;
export function connection(){return current}
export async function attach({port,token}){
  if(!Number.isInteger(port)||port<1||port>65535||!/^[\w-]{43}$/.test(token))throw Error('Invalid local session');
  const ws=new WS('ws://127.0.0.1:'+port,{headers:{Authorization:'Bearer '+token},handshakeTimeout:5000});
  let seq=0;const pending=new Map();
  ws.on('error',()=>ws.terminate());
  const closed=new Promise(ok=>ws.once('close',()=>ok()));
  ws.on('close',()=>{for(const reject of [...pending.values()])reject(null)});
  ws.on('message',bytes=>{
    const r=JSON.parse(bytes);if(!r.method)pending.get(r.id)?.(r);
  });
  await new Promise((ok,no)=>{ws.once('open',ok);ws.once('close',()=>no(Error('Desktop disconnected')))});
  function request(method,params){return new Promise((ok,no)=>{
    if(ws.readyState!==WS.OPEN)return no(Error('Desktop disconnected'));
    const id=++seq,timer=setTimeout(()=>pending.get(id)?.(null),18000);
    pending.set(id,r=>{clearTimeout(timer);pending.delete(id);if(r?.result!=null)ok(r.result);else no(Error('Unconfirmed: '+method))});
    ws.send(JSON.stringify({id,method,params}));
  })}
  await request('initialize',{clientInfo:{name:'director_mobile',version:'1.9'},capabilities:{experimentalApi:true}});
  ws.send(JSON.stringify({method:'initialized',params:{}}));
  current={request,closed,close:()=>ws.close()};return current;
}
