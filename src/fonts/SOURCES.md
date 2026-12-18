# 本地字体来源

Inter 和 Noto Serif / Sans SC 来自 Google Fonts。香港字体从 Adobe 发布的思源宋体 HK Medium 与思源黑体 HK 可变字体裁剪而来，分别命名为 Wonderland Serif HK 与 Wonderland Sans HK。对应 SIL Open Font License 1.1 文本位于 `public/font-licenses/`，构建时一并分发。Cormorant Garamond 沿用现有 Fontsource 包。

- [Inter](https://github.com/google/fonts/tree/main/ofl/inter)
- [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) 与 [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc)
- [Adobe 思源宋体 HK](https://github.com/adobe-fonts/source-han-serif/tree/release/SubsetOTF/HK) 与 [Adobe 思源黑体 HK](https://github.com/adobe-fonts/source-han-sans/tree/release/Variable/TTF/Subset)

Inter 使用拉丁字集，中文字体覆盖目前的界面文案，语言选择用独立的双字小字集。修改简中文案后可联网执行 `node scripts/subset-fonts.mjs`。更新香港子集时，从 `src/i18n.ts` 的 `zh-HK` 文案提取字形，用 FontTools 制作 WOFF2，并保留许可证和 Wonderland 字体名。正常访问页面时字体均从项目本地读取，系统字体提供回退。
