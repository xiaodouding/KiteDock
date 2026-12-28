import {spawn,execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';

// Pin the running, default-profile desktop once, not an arbitrary URI handler.
export function findDesktop(cli){
  if(!cli || process.env.CODEX_ELECTRON_USER_DATA_PATH || process.env.CODEX_APP_SERVER_WS_URL)return;
  const program=resolve(dirname(cli),'..','ChatGPT.exe');
  const ps=resolve(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
  try{
    const result=execFileSync(ps,['-NoProfile','-NonInteractive','-Command',`
      $sid=(Get-Process -Id $PID).SessionId
      Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'" | Where-Object {
        $_.SessionId -eq $sid -and $_.ExecutablePath -eq $env:DESKTOP_EXE -and $_.CommandLine -and $_.CommandLine -notmatch '--type=|--user-data-dir'
      } | ForEach-Object { $_.ProcessId }`],{windowsHide:true,timeout:5500,encoding:'utf8',env:{...process.env,DESKTOP_EXE:program}}).trim();
    if(/^[1-9]\d*$/.test(result))return {program,pid:Number(result)};
  }catch{} // No verified desktop: the normal queue still works.
}
function systemEnv(){
  const allowed=/^(APPDATA|LOCALAPPDATA|USERPROFILE|USERNAME|USERDOMAIN|TEMP|TMP|COMPUTERNAME|NUMBER_OF_PROCESSORS|ProgramFiles(?:\(x86\))?|ProgramW6432|CommonProgramFiles(?:\(x86\))?|CommonProgramW6432|ALLUSERSPROFILE|OS|PUBLIC|SystemRoot|PATH|PATHEXT|WINDIR|COMSPEC|PROGRAMDATA|PROCESSOR_ARCHITECTURE|SYSTEMDRIVE)$/i;
  return Object.fromEntries(Object.entries(process.env).filter(([key])=>allowed.test(key)));
}
export function wakeDesktop(desktop,thread,flags=[],env=systemEnv()){
  if(!desktop||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(thread))return;
  try{
    process.kill(desktop.pid,0); // existence check only
    const child=spawn(desktop.program,[...flags,'codex://threads/wake/'+thread],{env,windowsHide:true,stdio:'ignore'});
    child.on('error',()=>console.warn('Desktop wake unavailable; left in normal queue.'));
    child.unref();return child;
  }catch{return undefined}
}
