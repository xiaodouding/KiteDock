param([string]$BuildTools="$env:ANDROID_HOME/build-tools/35.0.0", [string]$Platform="$env:ANDROID_HOME/platforms/android-35/android.jar")
$ErrorActionPreference='Stop'
$bin=(Resolve-Path "$env:JAVA_HOME/bin").Path
$bt=(Resolve-Path $BuildTools).Path
$platform=(Resolve-Path $Platform).Path
$iroh="$PSScriptRoot/.cache"
$zxing="$iroh/core.jar"
$w="$PSScriptRoot/build/$([guid]::NewGuid().ToString('N'))"
function run($exe){ & $exe @args; if($LASTEXITCODE -ne 0){throw "Build failed: $exe ($LASTEXITCODE)"} }
New-Item -ItemType Directory -Path $w,"$w/classes","$w/gen","$w/dex","$w/assets"|Out-Null
Copy-Item "$PSScriptRoot/android" "$w/android" -Recurse
Copy-Item "$PSScriptRoot/windows/ZXing-LICENSE.txt" "$w/assets/ZXing-LICENSE.txt"
Copy-Item "$PSScriptRoot/windows/NOTICE.txt" "$w/assets/NOTICE.txt"
foreach($name in 'iroh-android','jna'){
 New-Item -ItemType Directory -Path "$w/$name"|Out-Null
 run tar.exe -xf "$iroh/android/$name.aar" -C "$w/$name"
}
$deps=@($zxing,"$w/iroh-android/classes.jar","$w/jna/classes.jar")+@('iroh','annotations','kotlin-stdlib','kotlinx-coroutines-core-jvm' | ForEach-Object {"$iroh/app/$_.jar"})
$cp=$deps -join ';'
run "$bin/java.exe" -cp "$iroh/compiler/*;$iroh/app/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -jvm-target 1.8 -classpath $cp -d "$w/tunnel.jar" "$w/android/Tunnel.kt"
$deps+="$w/tunnel.jar"
$cp=$deps -join ';'
Push-Location $w
try {
 run "$bt/aapt2.exe" compile --dir android/res -o res.zip
 run "$bt/aapt2.exe" link --manifest android/AndroidManifest.xml -I $platform -A assets -o raw.apk --java gen res.zip
 run "$bin/javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform;$bt/core-lambda-stubs.jar" -classpath $cp -d classes android/Main.java android/UpdateCheck.java android/ChatService.java android/Alerts.java android/CaptureProvider.java android/Capture.java android/VoiceClip.java android/ChatState.java android/Link.java android/Scanner.java android/Trust.java gen/studio/director/mobile/R.java
 run "$bin/jar.exe" cf classes.jar -C classes .
 run "$bin/java.exe" -cp "$iroh/r8.jar" com.android.tools.r8.D8 --lib $platform --min-api 26 --output dex classes.jar @deps
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $zip=[System.IO.Compression.ZipFile]::Open("$w/raw.apk",'Update')
 try{
  foreach($d in Get-ChildItem "$w/dex/*.dex"){[void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$d.FullName,$d.Name)}
  foreach($abi in 'arm64-v8a','armeabi-v7a','x86','x86_64'){
   foreach($lib in 'iroh-android/jni','jna/jni'){
    $so=Get-Item "$w/$lib/$abi/*.so"
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$so.FullName,"lib/$abi/$($so.Name)")
   }
  }
 }finally{$zip.Dispose()}
 run "$bt/zipalign.exe" -f 4 raw.apk aligned.apk
 run "$bt/zipalign.exe" -c 4 aligned.apk
 Write-Output "Unsigned APK: $w/aligned.apk"
}finally{Pop-Location}
