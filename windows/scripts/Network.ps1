param([switch]$Check)
$ErrorActionPreference='Stop'
function Networks {
    $cards=@(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
    foreach($profile in @(Get-NetConnectionProfile -ErrorAction SilentlyContinue)){
        if($profile.NetworkCategory -ne 'Private'){continue}
        $card=$cards|Where-Object ifIndex -eq $profile.InterfaceIndex|Select-Object -First 1
        if(!$card){continue}
        foreach($addr in @(Get-NetIPAddress -InterfaceIndex $card.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue)){
            if($addr.AddressState -ne 'Preferred' -or $addr.SkipAsSource){continue}
            $ip=$addr.IPAddress; $bits=[int]$addr.PrefixLength
            if($bits -gt 30){continue}
            if(!(($ip -like '10.*' -and $bits -ge 8) -or ($ip -like '192.168.*' -and $bits -ge 16) -or ($ip -match '^172\.(1[6-9]|2[0-9]|3[01])\.' -and $bits -ge 12))){continue}
            $key=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("$($card.InterfaceGuid)|$($profile.Name)"))
            [pscustomobject]@{ip=$ip;bits=$bits;key=$key;label="$($profile.Name)   ·   $ip/$bits"}
        }
    }
}
if(!$Check){Networks;return}
$file=Join-Path $env:LOCALAPPDATA 'KiteDock\network.json'
if(Test-Path -LiteralPath $file){
    $cfg=Get-Content -LiteralPath $file -Raw -Encoding UTF8|ConvertFrom-Json
    foreach($n in Networks){
        if($cfg.ip -eq $n.ip -and $cfg.bits -eq $n.bits -and $cfg.key -ceq $n.key){
            $n|Select-Object ip,bits,key|ConvertTo-Json -Compress;return
        }
    }
}
