# 圣诞奇境 · Christmas Wonderland

圣诞奇境（Christmas Wonderland）是一个可自由漫步的 3D 冬日小世界。沿着雪地小径走进亮着灯的村庄，摇响铃铛，拆开藏着三语诗句的礼物。如果看到一串小脚印，记得跟上去。❄️

Christmas Wonderland is a little 3D winter world you can explore at your own pace. Follow the snowy path into a village lit by lanterns, ring the bells, and unwrap gifts to find poems in English, Simplified Chinese, and Hong Kong Traditional Chinese. If you spot a trail of tiny footprints, follow it. ❄️

适合在电脑浏览器里体验。点击开始后，可用 WASD 在雪地里走走；手机建议横屏。支持简体中文、香港繁体中文和英文。

## 效果图 / Screenshots

![亮着灯的圣诞树和雪夜村庄 / The lit Christmas tree and snowy village](docs/screenshots/winter-village.jpg)

| 序幕 / Prologue | 礼物里的诗 / A poem inside a gift |
| :---: | :---: |
| ![星光序幕 / Starlit prologue](docs/screenshots/welcome.jpg) | ![星光礼物的诗卡 / Starlight gift poem](docs/screenshots/gift-poem.jpg) |

## 本地运行

需要 Node.js 22.18+（22.x）或 24+，以及 pnpm 11。

    pnpm install --frozen-lockfile
    pnpm dev

运行 pnpm check 检查类型，pnpm test 运行单元测试，pnpm build 生成 dist/。浏览器回归测试需先运行开发服务器，再执行 pnpm test:browser；可用 CHROME_PATH 指定 Chrome。

## 关于公开版

公开版保留第九份礼物，用三语祝福替代原来的邀请内容。没有确认再分发授权的插画以占位素材代替。

项目自有代码使用 MIT 许可证。字体、音乐和其他素材见 [素材说明](ASSET_CREDITS.md)。
