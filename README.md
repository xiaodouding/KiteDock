<img src="art/KiteDock.png" width="88" alt="KiteDock">

# KiteDock · Windows × Android

KiteDock 是个人开发的第三方实验性工具，非 OpenAI 官方客户端或插件。它通过配套服务，让 Android 手机访问 Windows 电脑上的 Codex 对话、收发文件。

> [!WARNING]
> **下载前必读：项目已暂停开发与维护。Windows 2.3 / Android 1.9.3 不建议用于重要工作。**
>
> 如果你需要完整的中文界面、独立聊天派单、实时进度或可靠的中途干预，建议继续使用官方客户端，不安装本版。

## 已知弊端与使用限制

1. **不能直接连接正常启动的 Codex。** 需先保存工作，完全退出 Codex（含托盘），再从 **KiteDock - Codex** 专用入口启动。
2. **中文界面可能受影响。** 测试类似启动方式时，我们遇到过部分中文菜单变成英文的情况，具体表现可能因 Codex 版本而异。
3. **部分桌面功能可能缺失。** 同类测试中还出现过无法向其他独立聊天派发任务的情况，依赖多聊天协作的用户请特别注意。
4. **手机进度可能滞后或显示错误。** 例如，电脑仍在执行任务，手机却显示任务已中断。
5. **补充指令不一定在当前任务中生效。** 指令可能排到下一轮，也可能发送失败。需要立即纠正或停止任务时，请直接在电脑端操作并核实结果。
6. **重复发送可能导致重复执行。** 网络异常或迟迟没有回执时，请先在电脑上核对消息和执行结果，不要连续重发。
7. **远程连接涉及隐私和安全。** 受信任的手机能访问聊天和附件，还能请求电脑执行操作。新配对默认开启远程连接。仅使用局域网时，请在配对前取消勾选远程连接，不要分享配对码。
8. **不保证后续兼容性。** Codex 更新后，部分功能可能失效。目前没有后续更新或维护计划。

**如何切回官方入口？** 在电脑管理面板取消手机信任并停止手机服务，保存工作，完全退出 Codex（含托盘），再从原来的官方图标打开。**仅卸载 KiteDock 不会自动撤销设备信任。**

## 为什么作者无法解决这些问题？

我开发 KiteDock，是想让大家离开电脑后，仍能用手机查看 Codex 的工作进度、补充指令，继续手头的任务。反复测试后，有几个问题我始终没能解决。

**1. 没找到能直接接入官方桌面当前任务的受支持接口。** 在本项目的验证范围内，我没找到一种受官方支持的方法，能让手机直接接入正常启动的 Codex 桌面客户端，并同步它正在执行的任务。因此，现有版本需要通过专用入口启动。

**2. 没能兼顾手机连接和完整的桌面功能。** 专用入口会启动单独的后台服务。虽然手机可以通过它访问对话，但在类似的启动环境下，中文菜单和独立聊天派单等功能曾出现异常。我没能找到既保留这些功能、又让手机稳定接入的办法。

**3. 能读到聊天记录，不等于能接管正在执行的任务。** 手机能看到之前说过什么，却不一定能确认电脑现在正在做什么，也不一定能把新指令送进当前这一轮。这是进度可能显示错误、补充指令可能排到下一轮的重要原因。

**4. 我不愿以改动原有客户端为代价强行实现。** 我不希望为了让手机连上电脑，就去修改官方客户端程序、破坏原有安装环境，或采用未经支持的侵入式方案，给使用者增加安全风险和维护负担。

## 写在最后

我自己也是 Codex 的使用者。最初做这个工具，是为了方便自己，也希望能方便大家。遗憾的是，受限于目前能用的接口、技术方案和我个人的能力，经过多次尝试，仍然没能达到最初设想的效果。

**我不希望一个原本为了提高工作效率而开发的工具，反而影响大家正常使用 Codex。**

因此，我决定暂停本项目的开发与维护，保留源码和现有版本，仅供学习、研究和自行测试。如果未来有了更合适的官方接入方式，这些问题或许有机会解决，但我不作任何更新承诺。

感谢大家的理解，也很抱歉没能把它做到最初设想的样子。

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

KiteDock is an experimental third-party Android companion for Codex on Windows, not an official OpenAI app or plugin. The interface is primarily in Chinese.

> [!WARNING]
> **Development is paused. Do not rely on Windows 2.3 / Android 1.9.3 for critical work.**
>
> - KiteDock cannot attach to a running official desktop session. Save your work, fully exit Codex (including the tray), and relaunch via **KiteDock - Codex**. Seeing chat history does not mean the phone is following the active task.
> - Progress can be stale or incorrect. Follow-ups may be queued for the next turn or fail. For urgent changes or stops, check the PC directly. Verify delivery before retrying to avoid duplicate actions.
> - In tests with a similar launch setup, some menus switched to English and tools for assigning tasks to separate chats were unavailable. Results may vary by Codex version. Use the official launcher if you need these features or reliable live control.
> - Remote access is enabled by default for new pairings. A trusted phone can access chats and attachments and request actions on the PC. For LAN-only use, disable remote access before pairing. Keep the pairing code private.

**Why development and maintenance are paused:** I could not find a supported way to connect to the active turn of a normally launched Codex desktop session. Reading the same chat history does not provide reliable live status or control. The separate service used by the dedicated launcher let the phone connect, but I could not reliably preserve the full desktop experience. I chose not to modify the official client or risk disrupting users’ installations. The source and existing builds remain available for study and testing. Future compatibility and updates are not guaranteed.

**Switching back:** Revoke phone trust and stop the phone service in the PC control panel. Save your work, fully exit Codex (including the tray), then reopen it from the official icon. Uninstalling KiteDock alone does not revoke trust.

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
