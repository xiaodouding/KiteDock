import {resolve} from 'node:path';
import {fork,execFileSync} from 'node:child_process';
import {attach} from './shared.mjs';
import net from 'node:net';
import {once} from 'node:events';
if(process.env.CODEX_APP_SERVER_WS_URL||process.env.CODEX_ELECTRON_USER_DATA_PATH)throw Error('请从资源管理器双击启动器。');
for(const port of [47871,47881]){
  const check=net.createServer();check.listen(port,'127.0.0.1');
  try{await once(check,'listening')}catch{throw Error('请先在旧版面板关闭安卓服务。')}
  await new Promise(ok=>check.close(ok));
}
const ps=resolve(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
if(execFileSync(ps,['-NoProfile','-NonInteractive','-Command',"@(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | Where-Object SessionId -eq (Get-Process -Id $PID).SessionId).Count"],{windowsHide:true,encoding:'utf8'}).trim()!=='0')throw Error('请保存工作并完全退出 Codex，再用本启动器打开。未中止任何程序。');
const child=fork(new URL('./host.mjs',import.meta.url),['--desktop-host'],{detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
const config=await new Promise((ok,no)=>{child.once('message',ok);child.once('disconnect',()=>no(Error('未连上桌面共享服务，请检查桌面客户端。')));child.once('error',no)});
child.unref();await attach(config);
