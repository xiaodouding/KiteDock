[CmdletBinding()]
param(
    [ValidateSet('Install','Check','Repair','Uninstall')][string]$Action='Check',
    [string]$LabRoot
)
$ErrorActionPreference='Stop'
$source=Split-Path $PSScriptRoot
$lab=!!$LabRoot
if($lab){
    $parent=(Resolve-Path -LiteralPath $LabRoot).Path
    if(!(Test-Path -LiteralPath "$parent\.kitedock-test" -PathType Leaf)){throw 'Lab marker missing'}
    $base="$parent\Local";$desktop="$parent\Desktop";$startup="$parent\Startup"
}else{
    $base=$env:LOCALAPPDATA
    $desktop=[Environment]::GetFolderPath('DesktopDirectory');$startup=[Environment]::GetFolderPath('Startup')
}
if(!$base -or !$desktop -or !$startup){throw '找不到当前用户的安装目录。'}
$programs=Join-Path $base 'Programs';$dest=Join-Path $programs 'KiteDock'
$links=[ordered]@{
    "$desktop\KiteDock - Codex.lnk"='desktop\Codex.vbs'
    "$desktop\KiteDock - 手机管理.lnk"='scripts\Wizard.vbs'
    "$startup\KiteDock.lnk"='desktop\Background.vbs'
}
$sh=New-Object -ComObject WScript.Shell
$wscript="$env:SystemRoot\System32\wscript.exe"
function File-Map($folder){
    $table=@{}
    foreach($line in Get-Content -LiteralPath "$folder\SHA256SUMS" -Encoding UTF8){
        if($line -notmatch '^([0-9a-f]{64})  ((?:assets/|desktop/|scripts/|mobile/)?[A-Za-z0-9_-][A-Za-z0-9._-]*)$'){throw '文件清单格式错误。'}
        $file=$Matches[2].Replace('/','\');$table.Add($file,$Matches[1])
    }
    $apk=if($folder -eq $source -or $table.ContainsKey('mobile\KiteDock-1.9.3.apk')){'mobile\KiteDock-1.9.3.apk'}elseif($table.ContainsKey('mobile\KiteDock-1.9.2.apk')){'mobile\KiteDock-1.9.2.apk'}else{'mobile\KiteDock-1.9.1.apk'}
    foreach($file in @('scripts\Setup.ps1','desktop\Launch.ps1',$apk,'SKILL.md')){
        if(!$table.ContainsKey($file)){throw '安装包不完整。'}
    }
    return $table
}
function Verify($folder,$map){
    foreach($file in $map.Keys){
        if((Get-FileHash -LiteralPath "$folder\$file" -Algorithm SHA256).Hash -ne $map[$file]){throw "文件校验失败：$file"}
    }
}
function Known-Directory($folder){
    $entry=Get-Item -LiteralPath $folder -Force
    if(!$entry.PSIsContainer -or ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "不操作链接或外部目录：$folder"}
    $table=File-Map $folder
    foreach($entry in Get-ChildItem -Force -LiteralPath $folder){
        if($entry.Attributes -band [IO.FileAttributes]::ReparsePoint){throw '发现链接，已停止。'}
        if($entry.PSIsContainer){
            if($entry.Name -notin 'scripts','desktop','mobile','assets'){throw '发现额外目录，已保留。'}
            foreach($f in Get-ChildItem -Force -LiteralPath $entry.FullName){
                if($f.PSIsContainer -or ($f.Attributes -band [IO.FileAttributes]::ReparsePoint) -or !$table.ContainsKey("$($entry.Name)\$($f.Name)")){throw "发现额外文件，已保留：$($f.Name)"}
            }
        }elseif($entry.Name -ne 'SHA256SUMS' -and !$table.ContainsKey($entry.Name)){throw "发现额外文件，已保留：$($entry.Name)"}
    }
    return $table
}
function Clear-Owned($folder,$map){
    if((Split-Path $folder) -ne $programs -or (Split-Path $folder -Leaf) -notmatch '^KiteDock(\.(new|old)\.[a-f0-9]{32})?$'){throw '安装路径不正确。'}
    foreach($file in @($map.Keys)+@('SHA256SUMS')){[IO.File]::Delete("$folder\$file")}
    foreach($sub in 'assets','desktop','scripts','mobile',''){
        $path="$folder\$sub";if([IO.Directory]::Exists($path)){[IO.Directory]::Delete($path,$false)}
    }
}
function Check-Link($path){
    if(!(Test-Path -LiteralPath $path)){return $false}
    $link=$sh.CreateShortcut($path)
    if($link.TargetPath -ne $wscript -or $link.Arguments -ne ('"'+$dest+'\'+$links[$path]+'"')){throw "同名快捷方式不属于 KiteDock，未覆盖：$path"}
    return $true
}
$installed=Test-Path -LiteralPath $dest
$missing=@($links.Keys|Where-Object {!(Check-Link $_)})
if($installed){$old=Known-Directory $dest}
if($Action -ne 'Uninstall'){
    $map=File-Map $source;Verify $source $map
    if($env:PROCESSOR_ARCHITECTURE -ne 'AMD64'){throw '仅支持 Windows x64。'}
    if(!(Test-Path -LiteralPath $wscript)){throw 'Windows Script Host 不可用。'}
    & "$source\desktop\Launch.ps1" -CheckOnly
}
$legacy=@(Get-ChildItem -LiteralPath $startup -Filter '*.lnk' -ErrorAction SilentlyContinue|Where-Object {$_.Name -match '总监随行|StudioDirectorMobile|Codex.*手机'})
$busy=!$lab -and @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()|Where-Object {$_.Port -in 47871,47881,47882}).Count -gt 0
if($legacy.Count){Write-Warning '发现旧版手机启动项，请先自行确认切换，勿同时运行。'}
if($busy){Write-Warning '旧版或手机服务端口正在使用，未停止任何进程。'}
if($Action -eq 'Check'){
    if($installed){Verify $dest $old;"已安装，缺失快捷方式：$($missing.Count)"}else{'安装包验证成功，尚未安装。'}
    return
}
if($busy -or ($legacy.Count -and $Action -ne 'Uninstall')){throw '请先处理版本冲突。安装器不会关闭 Codex 或修改旧版启动项。'}
if($Action -eq 'Uninstall'){
    if($installed){Verify $dest $old}
    foreach($path in $links.Keys){if(Check-Link $path){[IO.File]::Delete($path)}}
    if($installed){Clear-Owned $dest $old}
    '已卸载 KiteDock 程序和专用快捷方式。保留手机信任、配置及文件。';return
}
if($source -eq $dest){throw '请从单独解压的安装包安装或修复。'}
if($installed -and $Action -ne 'Repair'){Verify $dest $old}
foreach($folder in $desktop,$startup,$programs){[void][IO.Directory]::CreateDirectory($folder)}
$tag=[guid]::NewGuid().ToString('N');$stage="$dest.new.$tag";$backup="$dest.old.$tag"
$swapped=$false;$moved=$false;$created=@()
try{
    foreach($file in @($map.Keys)+@('SHA256SUMS')){
        [void][IO.Directory]::CreateDirectory((Split-Path "$stage\$file"))
        [IO.File]::Copy("$source\$file","$stage\$file")
    }
    Verify $stage $map
    if($installed){[IO.Directory]::Move($dest,$backup);$moved=$true}
    [IO.Directory]::Move($stage,$dest);$swapped=$true
    foreach($path in $missing){
        $link=$sh.CreateShortcut($path);$link.TargetPath=$wscript;$link.Arguments='"'+$dest+'\'+$links[$path]+'"'
        $link.WorkingDirectory=$dest;$link.IconLocation="$dest\assets\KiteDock.ico,0";$link.Description='KiteDock · 手机连接';$link.Save()
        $created+=$path
        if(!(Check-Link $path)){throw '创建快捷方式失败。'}
    }
}catch{
    foreach($path in $created){[IO.File]::Delete($path)}
    if($swapped){Clear-Owned $dest $map}
    if($moved){[IO.Directory]::Move($backup,$dest)}
    if(Test-Path -LiteralPath $stage){Clear-Owned $stage $map}
    throw
}
if($moved){Clear-Owned $backup $old}
"KiteDock 2.3 已安装：$dest"
if(!$lab){
    Start-Process -FilePath $wscript -ArgumentList ('"'+$dest+'\desktop\Background.vbs"') -WindowStyle Hidden
    Start-Process -FilePath $wscript -ArgumentList ('"'+$dest+'\scripts\Wizard.vbs"') -WindowStyle Hidden
    '在弹窗中确认局域网。若已打开 Codex，保存工作并完全退出，再用 KiteDock - Codex 启动。'
}
