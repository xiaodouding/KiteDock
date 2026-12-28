import {setTimeout as wait} from 'node:timers/promises';
import {execFile,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {resolve,dirname} from 'node:path';
import {existsSync} from 'node:fs';
import {connection} from './shared.mjs';
const ps=resolve(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
const args=name=>['-NoProfile','-NonInteractive','-File',fileURLToPath(new URL('../scripts/'+name+'.ps1',import.meta.url))];
async function network(){
  try{return JSON.parse((await promisify(execFile)(ps,[...args('Network'),'-Check'],{windowsHide:true,timeout:10000})).stdout)}catch{return null}
}
function wizard(){
  spawn(ps,[...args('Wizard'),'-Auto'],{windowsHide:true,stdio:'ignore'}).unref();
}
process.env.DIRECTOR_PY=resolve(dirname(process.execPath),'../../python/python.exe');
if(!existsSync(process.env.DIRECTOR_EXE)||!existsSync(process.env.DIRECTOR_PY))throw Error('Codex runtime changed.');
// Login starts only the bridge. EOF or an invalid signal must not open the desktop.
if(process.argv.includes('--standby')){
  let command='';
  for await(const chunk of process.stdin)command+=chunk.toString('ascii');
  if(command.trim()!=='open')process.exit(0);
}
// The desktop can start offline. Never expose the phone listener on an unverified LAN.
await import('./launch.mjs');
let shutdown;
connection().closed.then(()=>{ if(shutdown)shutdown();else process.exit(0); });
let net=await network();
if(!net)wizard();
while(!net){await wait(5000);net=await network()}
process.env.DIRECTOR_IP=net.ip;
process.env.KITE_PREFIX=String(net.bits);
const server=await import('./server.mjs');shutdown=server.shutdown;
if(server.needsSetup())wizard();
for(;;){
  await wait(15000);
  const next=await network();
  if(!next||net.ip!==next.ip||net.bits!==next.bits||net.key!==next.key){shutdown();break}
}
