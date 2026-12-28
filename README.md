<img src="art/KiteDock.png" width="88" alt="KiteDock">

# KiteDock · Windows × Android

电脑留在桌上，手机接着聊。KiteDock 让你在 Android 上接续 Windows 电脑里的 Codex 对话，查看任务进度，补充指令，发送图片、文件和语音。**独立第三方项目，非 OpenAI 官方客户端。**

[下载安装包](https://github.com/xiaodouding/KiteDock/releases/tag/v2.3) · [夸克网盘（提取码 bLBn）](https://pan.quark.cn/s/2faf5f100753?pwd=bLBn) · [详细安装与卸载](windows/README.md) · [English](#english) · [Build](#build)

## 下载

| 文件 | 用途 |
| --- | --- |
| [KiteDock-V2.3.zip](https://github.com/xiaodouding/KiteDock/releases/download/v2.3/KiteDock-V2.3.zip) | Windows x64 完整包，已含手机安装包 |
| [KiteDock-1.9.3.apk](https://github.com/xiaodouding/KiteDock/releases/download/v2.3/KiteDock-1.9.3.apk) | Android 8.0+，仅需单独安装或更新手机时下载 |
| [SHA256SUMS.txt](https://github.com/xiaodouding/KiteDock/releases/download/v2.3/SHA256SUMS.txt) | GitHub 发布文件校验值。用 PowerShell 的 `Get-FileHash 文件名` 比对 |

不要把 GitHub 自动生成的 **Source code** 当作安装包。夸克版 `KiteDock-V2.3-Quark.zip` 的说明和许可文件与 GitHub 版不同，SHA-256 为 `b4ac138835d556dd4da701044ef8c8162b3ff56d411e601cbf582727f965809e`。两者内置同一签名 APK。

## 首次使用

1. 电脑需要 Windows x64、PowerShell 5.1、Windows Script Host、已安装的 Codex 与兼容的 Primary Runtime。手机和电脑先连入同一个可信的专用局域网。
2. 核对文件后，把完整 ZIP 交给电脑上的 Codex，并明确告诉它：

   > 请解压 KiteDock，按 kitedock/SKILL.md 检查并安装。允许创建当前用户的桌面入口、登录时启动后台助手并显示扫码向导。不要修改防火墙、退出或自动启动 Codex，遇到冲突请停下。

3. 手机安装 APK。保存电脑工作，完全退出原客户端（含托盘），再手动打开 **KiteDock - Codex**。用手机应用扫描向导中的配对码，输入 8 位数字。只用局域网时，在配对前取消勾选远程连接。
4. 外出前等远程配置同步完成，再切换手机流量测试。电脑应保持唤醒、联网且应用正在运行。公共中继和不同运营商的连通性不保证。夸克入口不是自动升级服务。

**配对意味着手机可以访问当前账号的聊天、附件并请求在电脑上执行操作。** 只配对你自己的设备，不分享配对码。新配对默认启用远程连接；中继可看到网络地址、时间和流量大小。更换账号、交出设备或手机丢失时，请在电脑管理面板取消信任。不要将管理端口映射到公网。

## English

KiteDock is an independent Android companion for Codex on Windows, not an official OpenAI app. Continue chats, follow progress, send follow-up instructions, share files, photos and voice messages, and receive notifications. The UI is primarily Chinese.

1. Download the Windows ZIP from [Releases](https://github.com/xiaodouding/KiteDock/releases/tag/v2.3), verify the SHA-256 and extract it. A compatible Windows x64 Codex installation, Primary Runtime, PowerShell 5.1 and Windows Script Host are required.
2. Review `kitedock/SKILL.md` and the installer. Ask Codex to follow that file to install for the current user, create shortcuts, start the sign-in helper and open the pairing wizard. Install the included APK on Android 8+.
3. Save your work, exit Codex including the tray, then start **KiteDock - Codex** manually. Pair on a trusted private LAN using the app scanner and the eight-digit code. Keep the PC awake and online.

Pairing grants broad access to chats, files and actions under your account. Only pair your own phone. Remote connectivity is selected by default for new pairings. Uncheck it before pairing for LAN-only use. Relays may observe network metadata. Revoke trust before handing over a device. Do not expose local management ports. Client updates may affect compatibility.

## Build

Windows x64 · Python 3.10+ · JDK 17 (`JAVA_HOME`) · Android SDK platform 35 and Build Tools 35.0.0 (`ANDROID_HOME`) · Windows `tar.exe`. Use a fresh checkout. `dependencies.json` pins Maven, D8 and npm downloads with SHA-256. Build outputs and signing keys are not part of this repository.

```powershell
python build.py fetch
.\build-android.ps1
# Replace the example paths. Sign with your own key outside this checkout.
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" sign --ks C:\keys\your.jks --out build\signed.apk build\GUID\aligned.apk
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" verify --verbose build\signed.apk
python build.py pack build\signed.apk
# Optional offline tests with a recent Node.js (22+)
node tests/updates.mjs windows
```

`build-android.ps1` prints the actual path to `aligned.apk`. A different signing key cannot update the published APK in place. Test your own build on a separate device. `build.py pack` writes `build/KiteDock-V2.3.zip` using `pack-files.txt` and clears upstream download settings for a different APK. The icon sources in `art/` use Pillow, NumPy and a local Windows font for the optional preview. No icon regeneration is required.

自编译请使用自己的签名密钥，不能覆盖安装发布者签名版。公开版更新了第三方许可说明，原签名 APK 保持不变。仓库不包含账号、签名密钥、官方客户端或可选的离线语音服务。

## License

[MIT](LICENSE) for KiteDock source. Third-party components retain their own licenses. See [notices](windows/NOTICE.txt) and the [Apache 2.0 text](windows/ZXing-LICENSE.txt).
