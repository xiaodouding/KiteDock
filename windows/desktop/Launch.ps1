param([switch]$CheckOnly,[switch]$Background)
$ErrorActionPreference='Stop'
$sh=New-Object -ComObject WScript.Shell
$session=(Get-Process -Id $PID).SessionId
function DesktopProcess {
    Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session -and $_.Path -eq $app }
}
function Hint([string]$msg){[void]$sh.Popup($msg,12,'Codex · KiteDock',48)}
function StartSpeech {
    if(Test-Path -LiteralPath $speech -PathType Leaf){
        try{Start-Process -FilePath "$env:SystemRoot\System32\wscript.exe" -ArgumentList ('//B "'+$speech+'"') -WindowStyle Hidden}catch{if(!$Background){Hint '手机语音识别未启动，文字聊天仍可使用。'}}
    }
}
$mutex=New-Object Threading.Mutex($false,'Local\KiteDock.V2.Launch')
$held=$mutex.WaitOne(5000)
if(!$held){return}
$signal=$null
try {
    $install=(Get-AppxPackage -Name OpenAI.Codex | Where-Object PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' | Select-Object -First 1).InstallLocation
    $app=Join-Path $install 'app\ChatGPT.exe'
    $env:DIRECTOR_EXE=Join-Path $install 'app\resources\codex.exe'
    $runtime=(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime.*' | Where-Object { $_.PackageFamilyName -like 'OpenAI.CodexPrimaryRuntime.*_3k8sg7r9htsxt' } | Sort-Object {[version]$_.Version} -Descending | Select-Object -First 1).InstallLocation
    $node=Join-Path $runtime 'dependencies\node\bin\node.exe'
    $entry=Join-Path $PSScriptRoot 'start.mjs'
    $speech=Join-Path $env:LOCALAPPDATA 'Programs\CapsWriter-Offline\Mobile-Speech-Server.vbs'
    foreach($file in @($app,$node,$env:DIRECTOR_EXE,$entry,"$runtime\dependencies\python\python.exe","$runtime\dependencies\node\node_modules\playwright-core\lib\utilsBundle.js")){
        if(!(Test-Path -LiteralPath $file -PathType Leaf)){throw 'missing runtime'}
    }
    $existing=@(DesktopProcess)
    $ports=@([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()|Where-Object {$_.Port -in 47871,47881 -and $_.Address.ToString() -eq '127.0.0.1'})
    if($CheckOnly){
        if(!(Test-Path -LiteralPath $speech -PathType Leaf)){Write-Warning 'CapsWriter 未安装：不影响聊天和传文件。'}
        & "$runtime\dependencies\python\python.exe" -I -B -c 'import cryptography.x509,PIL.Image,reportlab.graphics.barcode.qr'
        if($LASTEXITCODE){throw 'Missing Python components'}
        & $node (Join-Path $PSScriptRoot shared.mjs)
        if($LASTEXITCODE){throw 'Missing Node components'}
        "Runtime OK; desktop running: $($existing.Count -gt 0); panel running: $($ports.Count -gt 0)";return
    }
    if($Background -and ($existing.Count -or $ports.Count)){
        StartSpeech
        return
    }
    if($existing.Count){
        $window=$existing|Where-Object MainWindowHandle -ne 0|Select-Object -First 1
        if($window){[void]$sh.AppActivate($window.Id)}else{Start-Process -FilePath $app -WindowStyle Normal}
        if(!$ports.Count){Hint 'Codex 已单独运行或手机仍在等待原 Wi-Fi。若从原版图标打开，请保存工作、完全退出，再双击桌面「KiteDock - Codex」。'}
        return
    }
    if($ports.Count){Hint '旧版面板仍在运行。请先在 127.0.0.1:47881 的面板关闭安卓服务，再双击桌面「KiteDock - Codex」。';return}
    # Same Windows session only. No network command or saved launch request.
    $created=$false
    $signal=[Threading.EventWaitHandle]::new($false,[Threading.EventResetMode]::AutoReset,'Local\KiteDock.V2.OpenDesktop',[ref]$created)
    if(!$created){
        if(!$Background){[void]$signal.Set()}
        return
    }
    StartSpeech
    if($Background){
        $info=[Diagnostics.ProcessStartInfo]::new($node,('"'+$entry+'" --standby'))
        $info.WorkingDirectory=$PSScriptRoot
        $info.UseShellExecute=$false
        $info.CreateNoWindow=$true
        $info.RedirectStandardInput=$true
        $bridge=[Diagnostics.Process]::Start($info)
        $mutex.ReleaseMutex();$held=$false
        while(!$signal.WaitOne(15000)){if($bridge.HasExited){return};if(!(Test-Path -LiteralPath $entry)){$bridge.StandardInput.Close();return}}
        $requested=$true
        $held=$mutex.WaitOne(5000)
        if(!$held -or $bridge.HasExited -or @(DesktopProcess).Count){$bridge.StandardInput.Close();return}
        $bridge.StandardInput.WriteLine('open')
        $bridge.StandardInput.Close()
    }else{
        # Manual startup before Windows login items run, or after a complete exit.
        $bridge=Start-Process -FilePath $node -ArgumentList ('"'+$entry+'"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
    }
    $signal.Dispose();$signal=$null
    for($i=0;$i -lt 100;$i++){
        if($bridge.WaitForExit(500)){if($bridge.ExitCode -ne 0){throw 'bridge failed'};return}
        if(@(DesktopProcess).Count -and [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 47881){return}
    }
    if(!@(DesktopProcess).Count){throw 'desktop unavailable'}
} catch {
    if($CheckOnly){throw}
    if(!$Background -and $app -and (Test-Path -LiteralPath $app -PathType Leaf) -and !@(DesktopProcess).Count){Start-Process -FilePath $app -WindowStyle Normal}
    if(!$Background -or $requested){Hint '未能启动手机连接，请检查专用网络、旧版面板及 Codex 安装。可用原版入口正常打开 Codex。'}
} finally {
    if($signal){$signal.Dispose()}
    if($held){$mutex.ReleaseMutex()}
    $mutex.Dispose()
}
