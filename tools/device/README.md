# Android 真机采样

独立的开发工具，使用 Node 22.18+ 或 24+ 与 Android 官方 Platform Tools。在仓库根目录执行。只匹配前台横屏的唯一项目测试标签页，不接管其他页面。运行会重置本标签的序幕完成标记、重载场景、点击开始并按现有偏好触发声音和互动。正式基线不启用追踪或截图。确认手机用户已同意操作。

## 连接

先运行 pnpm build，再运行 `pnpm exec vite preview --host 127.0.0.1 --port 4191 --strictPort`。另开 PowerShell 执行以下命令。ADB 不在 PATH 时将第一行改为本机 adb.exe 的路径，勿将路径或端口值写入仓库。

```powershell
$env:ADB = 'adb'
& $env:ADB -d get-state
New-Item -ItemType Directory -Force test-results/g2 | Out-Null
& $env:ADB -d reverse --list
```

只在没有项目映射时运行 `& $env:ADB -d reverse --no-rebind tcp:4191 tcp:4191`。不要覆盖其他映射。手机 Chrome 打开 [本地测试页](http://127.0.0.1:4191/?audit=v31g1)，保持横屏、亮屏，停在序幕。使用系统分配的本地端口。

```powershell
$env:CDP_PORT = (& $env:ADB -d forward tcp:0 localabstract:chrome_devtools_remote).Trim()
Get-NetTCPConnection -State Listen -LocalPort $env:CDP_PORT | Select-Object LocalAddress
```

仅限本机回环监听。若地址不是 127.0.0.1，立即移除本次 forward 并停止。不要修改系统刷新率、数据节省模式或 Chrome 设置。

## 单版本测量

```powershell
node tools/device/refresh.mjs
node tools/device/run.mjs traceSample
node tools/device/run.mjs baseline 5
node tools/device/summary.mjs baseline
```

- refresh 在项目页临时响应无 WebGL 文档，测 300 个回调间隔，记录实际显示模式和回调中位间隔，随后恢复项目页。每次换设备、浏览器、显示模式后重新校准。
- run 的第二个参数为轮数，默认 1。标签以 trace 开头时开启仅本页面的长动画帧记录及 WebGL、Canvas、音频、布局调用跟踪。追踪轮与统计轮分开。测试期间不要打开额外 DevTools、录屏或截图。
- 每轮重载后等待 R3F 绘制和额外 2.2 秒，依次点击开始、重播、G 两次分开开礼、S 三次召唤、D 问候。第二次 G 可能轮换礼物。角色每页仅解锁一次。由 CDP 为触发动作提供手势上下文，未绕过应用条件。点击到序幕卸载的首个采样帧为开场完整窗口。其它窗口为礼物 1.8 s、召唤 3.85 s、问候 1.6 s。未覆盖触摸命中测试。
- summary 每组汇总五轮。长任务为全组总次数与最长时长，worst 为全组最长帧间隔，其他列为轮次中位数。missing 用每个间隔相对无 WebGL 实测预算的四舍五入槽数累计，不代表系统合成漏帧。CDP TaskDuration 包含 ScriptDuration。首帧 first 是检测到渲染器已绘制的时间上界。
- bind 依赖 React 19 与 R3F 9 的调试结构。依赖升级后须重新验证。若页面隐藏或转屏、刷新率或缓存状态改变，停止该组并重测。原始 JSON 在被 Git 忽略的 test-results/g2 下，按试验留档。run 拒绝覆盖已有同名轮次，refresh 和 entry 会更新各自的汇总文件。

## 交替配对

改动前执行 `pnpm exec vite build --outDir test-results/g2/reference`。改动后执行 `pnpm build`。将参考构建缺少的带哈希资源补到本机预览目录。两个版本应使用同一基路径、相同公共文件，确认没有重名异内容的资源。仅用于开发预览。

```powershell
Get-ChildItem test-results/g2/reference/assets -File | ForEach-Object {
  if (!(Test-Path -LiteralPath (Join-Path dist/assets $_.Name))) {
    Copy-Item -LiteralPath $_.FullName -Destination dist/assets
  }
}
node tools/device/entry.mjs
node tools/device/run.mjs paired 5
node tools/device/summary.mjs pairedA pairedB
```

只针对项目文档切换两个构建的 HTML，资源仍经 USB 访问。按 AB、BA、AB、BA、AB 排列，核对每轮的包哈希、DPR、画布大小和温度。entry 单独记录按钮出现及首个大规模实例绘制后下一帧的时刻。它是加载代理指标，场景几何改变后应复查探针。

## 礼物批处理复测

以优化前构建为 A，优化后为 B。按上述步骤准备配对资源，路径中的 g2 换成 g2b。单独执行一次 refresh.mjs，复制最新的校准记录到 g2b。test-results/g2b 中的 paired 文件应提前另存，避免与其他轮次混用。

```powershell
Copy-Item test-results/g2/refresh.json test-results/g2b/refresh.json
node tools/device/run.mjs paired 5 --gifts
node tools/device/giftSummary.mjs
node tools/device/giftTouch.mjs
```

每轮顺序为开场、静止、单指旋转、双指缩放、首次开礼、关闭、再次开礼、召唤、驻场。旋转和缩放各发 36 个触摸移动事件，检查相机实际位移并复位。使用键盘入口触发动画以保持操作一致。汇总脚本校验构建、视口、供电、刷新率及节流状态。长任务数和峰值为整组统计，其他列取各轮指标中位数。矩阵上传诊断不与计时混跑。

giftTouch 在配对结束后重载当前新版，保留已完成序幕的会话。依次从正面与背面投影八个礼盒本体中心，调用 CDP 触摸开始和结束，以真实页面的 pointerdown 和诗歌卡片 giftId 验证结果。仅跟踪三个装饰实例属性的 bufferSubData，并采样第一次开礼的渲染、阴影刷新和卡片时序。数据写入 test-results/g2b/touch.json。调用耗时是浏览器端墙钟时间，不代表 GPU 执行时间。

## 结束

```powershell
& $env:ADB -d forward --remove "tcp:$env:CDP_PORT"
pnpm build
```

重新构建可还原单版本 dist。只有本次新建且已不再需要的 USB 网站映射才可执行 `& $env:ADB -d reverse --remove tcp:4191`。不保存设备序列号、调试目标列表、WebSocket 地址或其他应用数据。
