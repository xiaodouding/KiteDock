import {createRequire} from 'node:module';
import {createHmac,randomBytes} from 'node:crypto';
import {Duplex} from 'node:stream';
const api=()=>createRequire(import.meta.url)('./iroh.node');
const relay='https://usw1-1.relay.n0.iroh.link./';
const alpn=Buffer.from('studio/director/1');
const id=seed=>api().SecretKey.fromBytes(seed).public().toString();
export function enroll(){
  const seed=randomBytes(32);
  return {seed:seed.toString('hex'),pc:id(seed),nonce:randomBytes(32).toString('hex')};
}
export function publicRoute(route){
  if(!route?.seed)return null;
  return {pc:route.pc,nonce:route.nonce};
}
// Feed the existing TLS server directly, without a public or loopback TCP listener.
function pipeTLS(stream,server){
  const rx=stream.recv,tx=stream.send;
  const socket=new Duplex({
    read(){rx.read(65536).then(b=>this.push(b.length?b:null)).catch(()=>this.destroy())},
    write(chunk,enc,done){tx.writeAll(chunk).then(()=>done(),done)},
    final(done){tx.finish().then(()=>done(),done)},
    destroy(err,done){
      rx.stop(0n).catch(()=>{});if(!this.writableFinished)tx.reset(0n).catch(()=>{});done(err);
    }
  });
  socket.on('error',()=>{});server.emit('connection',socket);
}
export function startRemote(route,hash,server,lab=false){
  const {Endpoint,RelayMode}=api();
  const expected=id(createHmac('sha256',Buffer.from(hash,'hex')).update('director/phone/1:'+route.nonce).digest());
  const b=Endpoint.builder();b.applyMinimal();b.secretKey(Buffer.from(route.seed,'hex'));b.alpns([alpn]);
  b.relayMode(lab?RelayMode.disabled():RelayMode.customFromUrls([relay]));
  if(lab){b.bindAddr('127.0.0.1:47863');b.bindAddr('[::1]:0')}
  const clients=new Set();let ep,stopped=false,failed=false;
  async function accept(incoming){
    const c=await (await incoming.accept()).connect();
    if(stopped||c.remoteId().toString()!==expected||clients.size>=4){c.close(1n,Buffer.alloc(0));return}
    clients.add(c);
    try{while(!stopped){const bi=await c.acceptBi();if(!stopped)pipeTLS(bi,server)}}
    finally{clients.delete(c);c.close(0n,Buffer.alloc(0))}
  }
  async function run(){
    ep=await b.bind();if(stopped)return ep.close();
    while(!stopped){const incoming=await ep.acceptNext();if(!incoming)break;accept(incoming).catch(()=>{})}
    if(!stopped)failed=true;
  }
  run().catch(()=>{failed=true});
  return {
    get failed(){return failed},
    get online(){return !!ep&&!stopped&&!failed&&(lab||ep.homeRelayStatus().some(s=>s.isConnected))},
    get path(){for(const c of clients){const p=c.paths().find(p=>p.isSelected);if(p)return p.isRelay?'relay':'direct'}return ''},
    close(){stopped=true;for(const c of clients)c.close(0n,Buffer.alloc(0));ep?.close().catch(()=>{});server.closeAllConnections()}
  };
}
