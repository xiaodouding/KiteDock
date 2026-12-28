param([switch]$Auto,[switch]$LayoutTest)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$root=Split-Path $PSScriptRoot
$dir=Join-Path $env:LOCALAPPDATA 'KiteDock'
$runtime=(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime.*'|Where-Object PackageFamilyName -like 'OpenAI.CodexPrimaryRuntime.*_3k8sg7r9htsxt'|Sort-Object {[version]$_.Version} -Descending|Select-Object -First 1).InstallLocation
$python=Join-Path $runtime 'dependencies\python\python.exe'
$panel='http://127.0.0.1:47881'
function Desk($op,$body='{}'){
    try{
        $r=Invoke-RestMethod -Uri "$panel/$op" -Method Post -ContentType 'application/json' -Headers @{Origin=$panel} -Body $body -TimeoutSec 6 -MaximumRedirection 0
        if($r.product -eq 'KiteDock-2'){return $r}
    }catch{}
}
function Stop-Apk {
    if($script:child){
        if(!$script:child.HasExited){$script:child.StandardInput.Close();[void]$script:child.WaitForExit(1200)}
        $script:child.Dispose();$script:child=$null
    }
}
function Paint-Code($mode,$payload){
    Stop-Apk
    $info=[Diagnostics.ProcessStartInfo]::new($python,('-I -B "'+$PSScriptRoot+'\qr.py" '+$mode))
    $info.UseShellExecute=$false;$info.CreateNoWindow=$true;$info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true
    $script:child=[Diagnostics.Process]::Start($info)
    $script:child.StandardInput.WriteLine($payload)
    $line=$script:child.StandardOutput.ReadLineAsync()
    if(!$line.Wait(10000) -or !$line.Result){Stop-Apk;throw 'QR unavailable'}
    $png=($line.Result|ConvertFrom-Json).png
    $stream=[IO.MemoryStream]::new([Convert]::FromBase64String($png))
    $image=[Drawing.Image]::FromStream($stream)
    if($pic.Image){$pic.Image.Dispose()}
    $pic.Image=[Drawing.Bitmap]::new($image);$image.Dispose();$stream.Dispose()
    if($mode -eq 'pair'){Stop-Apk}
}
function UI($type,$x,$y,$width,$height,$text,$pt=10){
    $c=New-Object "Windows.Forms.$type"; $c.SetBounds($x,$y,$width,$height);$c.Text=$text
    $c.Font=[Drawing.Font]::new('Microsoft YaHei UI',$pt)
    if($type -eq 'Label'){$c.TextAlign='MiddleCenter'}
    if($type -eq 'Button'){$c.FlatStyle='Flat';$c.FlatAppearance.BorderSize=0;$c.BackColor='#E6F0F3';$c.Cursor='Hand'}
    $form.Controls.Add($c);return $c
}
function Select-Lan {
    $script:stage='network';$timer.Stop();Stop-Apk
    $pic.Visible=$false;$combo.Visible=$true;$code.Text='';$head.Text='选择可信的家庭或办公网络'
    $desc.Text='手机和电脑须在同一局域网。仅在你确认后，才保存选择并开启手机服务。'
    $go.Text='确认网络，显示下载码';$alt.Text='已装应用，确认网络并配对';$alt.Visible=$true
    $combo.Items.Clear()
    $script:available=@(& "$PSScriptRoot\Network.ps1")
    foreach($n in $available){[void]$combo.Items.Add($n.label)}
    if($available.Count){$combo.SelectedIndex=0;$note.Text='请核对网络名称与地址。更换电脑 IP 后需重新配对。'}
    else{$go.Text='重新检测';$alt.Visible=$false;$note.Text='未检测到专用网络。请连接可信的专用 Wi-Fi 或有线网络。'}
}
function Confirm-Lan {
    if($combo.SelectedIndex -lt 0){Select-Lan;return $false}
    $n=$available[$combo.SelectedIndex]
    $match=@(& "$PSScriptRoot\Network.ps1"|Where-Object {$_.ip -eq $n.ip -and $_.bits -eq $n.bits -and $_.key -ceq $n.key})
    if(!$match.Count){Select-Lan;return $false}
    $script:lan=$n
    [void][IO.Directory]::CreateDirectory($dir)
    $n|Select-Object key,ip,bits|ConvertTo-Json -Compress|Set-Content -LiteralPath "$dir\network.json" -Encoding UTF8
    $logo.Visible=$steps.Visible=$false;$combo.Visible=$false;$pic.Visible=$true;return $true
}
function Download-Step {
    $script:stage='download';$head.Text='01    安装手机应用';$code.Text='Android 8.0 +'
    $desc.Text='用手机相机扫码，在浏览器下载并确认安装。安装完成后再点下一步。'
    $note.Text='仅限可信局域网 · HTTP 下载码 10 分钟内有效。无法下载时，可直接传送压缩包内的 APK。'
    $go.Text='已装好，下一步';$alt.Text='重新生成下载码';$alt.Visible=$true
    try{Paint-Code apk "$($lan.ip)/$($lan.bits)";$timer.Start()}catch{$note.Text='下载码生成失败。可手动传送 mobile 文件夹内的 APK，安装后继续。'}
}
function Pair-Step {
    Stop-Apk;$script:stage='wait';$pic.Visible=$false;$logo.Visible=$steps.Visible=$true;$steps.Text='等待开启   KiteDock - Codex';$code.Text='';$head.Text='02    连接你的电脑'
    $desc.Text='仅绑定本人的手机。配对后可读写、管理当前账号所有可用聊天，并以你的身份下达操作指令。'
    $note.Text='请先保存工作、完全退出当前 Codex，再双击桌面「KiteDock - Codex」。就绪后请点击「显示配对码」。'
    $opt.Visible=$privacy.Visible=$true;$go.Text='检查连接';$alt.Visible=$false;$timer.Start()
}
function Remote-Step($s){
    $timer.Stop();$opt.Visible=$privacy.Visible=$false;$pic.Visible=$false;$code.Text='';$logo.Visible=$true;$steps.Visible=$true
    $alt.Visible=$false;$go.Text='完成';$script:stage='done';$head.Text='配对成功'
    $desc.Text='让手机保持连接，确认应用顶部显示的网络状态。'
    $steps.Text='局域网可用';$note.Text='以后可从桌面「KiteDock - 手机管理」调整远程设置。'
    if($s.route){
        if(!$s.ready){$script:stage='relay';$script:checks=0;$timer.Start()}
        $steps.Text=if($s.ready){'已开启远程   ·   中继在线'}else{'已开启远程   ·   等待中继'}
        $note.Text='先在同一 Wi-Fi 打开手机应用，看到「远程已配置 · 中继在线」再关 Wi-Fi 测试。';return
    }
    $steps.Text=if($s.active){'仅局域网   ·   远程未开启'}else{'手机访问已暂停'}
    if($script:requestedRemote){$note.Text='远程未开启。请在「KiteDock - 手机管理」检查组件与远程开关。'}
}
function Update-Step([switch]$ShowCode) {
    if($stage -eq 'relay'){
        $script:checks++
        $s=Desk kitedock-status
        if($s -and $s.route -and $s.ready){Remote-Step $s;return}
        if($s -and $s.trusted -and !$s.route){Remote-Step $s;return}
        if(!$s -or !$s.route -or $checks -ge 16){
            $timer.Stop();$script:stage='done';$steps.Text='中继尚未就绪'
            $note.Text='暂时保留 Wi-Fi，稍后在手机应用或「KiteDock - 手机管理」查看最新连接状态。'
        }
        return
    }
    if($stage -eq 'download'){
        if(!$child -or $child.HasExited){$timer.Stop();$pic.Visible=$false;$note.Text='下载码已失效，可重新生成。'};return
    }
    if($stage -notin 'wait','options','pair'){return}
    $s=Desk kitedock-status
    if(!$s -or $s.ip -ne "$($lan.ip):47882"){
        if($stage -ne 'wait'){Pair-Step};return
    }
    if($s.trusted){
        Remote-Step $s;return
    }
    if($stage -eq 'pair'){
        if(!$s.active -or $s.pin -ne $script:shown){Pair-Step;$note.Text='配对码已失效，请重新生成。'};return
    }
    if(!$s.active){
        $script:stage='options';$steps.Text='电脑已就绪';$go.Text='显示配对码'
        $note.Text='配对后仍可在「手机管理」中更改远程设置。'
        if(!$ShowCode){return}
        $s=Desk on (@{remote=$opt.Checked}|ConvertTo-Json -Compress)
    }
    if(!$s.active -or $s.pin -notmatch '^\d{8}$' -or $s.fingerprint -notmatch '^([0-9A-F]{2}:){31}[0-9A-F]{2}$'){$note.Text='暂未取得配对码。请检查网络或重试。';return}
    $fp=$s.fingerprint.Replace(':','').ToLowerInvariant()
    $script:requestedRemote=$s.remoteOnPair -eq $true
    $opt.Visible=$privacy.Visible=$false
    $script:shown=$s.pin;$script:stage='pair'
    Paint-Code pair "director1|$($lan.ip)|47882|$fp"
    $logo.Visible=$steps.Visible=$false;$pic.Visible=$true;$code.Text=$s.pin.Substring(0,4)+'   '+$s.pin.Substring(4)
    $mode=if($requestedRemote){'配对后自动开启远程。公共中继可见 IP、时间和流量大小。'}else{'仅局域网，不开启远程连接。'}
    $note.Text="应用内扫码并输入上方数字，10 分钟内有效，勿分享。`n$mode"
    $go.Text='取消配对';$timer.Start()
}
function Safe-Step([scriptblock]$job){
    try{& $job}catch{$timer.Stop();Stop-Apk;$note.Text='操作未完成，请检查本机网络和运行库，然后重新打开向导。'}
}
$mutex=[Threading.Mutex]::new($false,('Local\KiteDock.Setup.'+$LayoutTest))
if(!$mutex.WaitOne(0)){return}
try{
    $form=[Windows.Forms.Form]::new();$form.Text='KiteDock   /   手机连接';$form.ClientSize=[Drawing.Size]::new(464,626)
    $form.StartPosition='CenterScreen';$form.BackColor='White';$form.ForeColor='#122B38';$form.MaximizeBox=$false;$form.FormBorderStyle='FixedDialog';$form.AutoScroll=$true
    $form.Icon=[Drawing.Icon]::new("$root\assets\KiteDock.ico")
    $brand=UI Label 24 12 416 30 'K I T E D O C K       /       2.3' 9;$brand.ForeColor='#16756B'
    $head=UI Label 18 43 428 45 '' 17
    $desc=UI Label 28 90 408 55 '' 10
    $pic=UI PictureBox 88 146 288 288 ''
    $logo=UI PictureBox 180 181 104 104 ''
    $logo.Image=[Drawing.Icon]::new("$root\assets\KiteDock.ico",128,128).ToBitmap();$logo.SizeMode='Zoom'
    $steps=UI Label 22 388 420 41 '确认网络     ›     安装应用     ›     扫码配对' 10
    $steps.ForeColor='#16756B'
    $combo=UI ComboBox 36 316 392 34 '' 11;$combo.DropDownStyle='DropDownList'
    $code=UI Label 25 437 414 45 '' 19
    $note=UI Label 28 482 408 68 '' 10;$note.ForeColor='#48616D'
    $go=UI Button 240 560 204 45 '' 10;$go.BackColor='#11645F';$go.ForeColor='White'
    $alt=UI Button 20 560 212 45 '' 10
    $opt=UI CheckBox 126 295 280 32 '配对成功后自动开启远程连接' 11
    $opt.Checked=$true;$opt.Visible=$false;$opt.Cursor='Hand'
    $privacy=UI Label 26 330 412 54 "外出可用手机流量连接，取消勾选则仅限局域网。`n数据端到端加密，公共中继可见 IP、时间和流量大小。" 9
    $privacy.Visible=$false;$privacy.ForeColor='#48616D'
    $timer=[Windows.Forms.Timer]::new();$timer.Interval=1800
    if($LayoutTest){$logo.Visible=$steps.Visible=$combo.Visible=$false;Paint-Code pair 'KiteDock layout test';if($pic.Image.Width -ne 288){throw 'image'}; 'Layout OK';return}
    $timer.Add_Tick({Safe-Step {if($stage -eq 'done'){$form.Close()}else{Update-Step}}})
    $go.Add_Click({Safe-Step {
        switch($stage){
            manage { Start-Process $panel; $form.Close() }
            network {if(Confirm-Lan){Download-Step}}
            download {Pair-Step;Update-Step}
            wait {$timer.Start();Update-Step}
            options {$timer.Start();Update-Step -ShowCode}
            default {$form.Close()}
        }
    }})
    $alt.Add_Click({Safe-Step {
        if($stage -eq 'network'){if(Confirm-Lan){Pair-Step;Update-Step}}
        elseif($stage -eq 'download'){$pic.Visible=$true;Download-Step}
    }})
    $form.Add_FormClosing({
        $timer.Stop();Stop-Apk
        if($stage -eq 'pair'){$s=Desk kitedock-status;if($s -and !$s.trusted -and $s.pin -eq $script:shown){$null=Desk off}}
    })
    $saved=& "$PSScriptRoot\Network.ps1" -Check
    $current=Desk kitedock-status
    if(!$Auto -and $current -and $current.trusted){
        $pic.Visible=$false;$combo.Visible=$false;$alt.Visible=$false
        $steps.Visible=$false;$head.Text='手机已配对';$desc.Text='在本机管理面板检查更新、收发文件、管理访问和远程连接。'
        $code.Text='KiteDock';$note.Text='更换手机时，请先取消原设备信任，再重新打开本向导。'
        $go.Text='打开管理面板';$script:stage='manage'
    }
    elseif($Auto -and $saved){$script:lan=$saved|ConvertFrom-Json;$combo.Visible=$false;Pair-Step}
    else{Select-Lan}
    [void]$form.ShowDialog()
}finally{
    Stop-Apk;if($timer){$timer.Dispose()};if($form){$form.Dispose()};$mutex.ReleaseMutex();$mutex.Dispose()
}
