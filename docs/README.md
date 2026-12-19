# Chess Nook · UI/UX 1.0

**请先将整个 ZIP 解压到同一个目录，再打开 [Gallery.html](Gallery.html)。** 画廊无需安装依赖或启动服务器。点击画面可看原尺寸 PNG。每张图下方都有可编辑 SVG 和对应的交互场景入口。

| 入口 | 用途 |
| --- | --- |
| [中文设计说明](UI-UX-zh-CN.md) | 产品评审、配色、布局、操作与验收 |
| [UI and interaction design](UI-UX-Design.md) | Detailed British English implementation specification |
| [交互目录](preview/index.html#catalogue) | 按场景浏览，或按 Escape 清除选中、关闭弹框，之后再按 Escape 返回目录 |
| [产品需求](Chess-Nook-PRD-v1.0-zh-CN.md) · [技术设计](TDD.md) | 两份原始基线文档，原样收录 |
| [素材清单](ASSETS.md) | 文件用途、字体授权、SVG 链接及生产使用说明 |
| [配色板](screens/palette.png) · [JSON](design/tokens.json) · [CSS](design/tokens.css) · [对比度](design/contrast.csv) | 设计与开发共用的样式资源 |

**演示路径。** 打开交互目录，选择 Home → Play Computer → Start Game，依次试走 e2–e4、g1–f3、f1–c4、c2–c3。电脑回应采用固定棋谱。可以从目录单独进入升变、悔棋、将军、历史和存档失败等场景。若浏览器限制本地脚本，直接通过画廊查看 PNG。

画板使用矢量绘制并导出 PNG。样稿是设计演示，布局会随窗口改变，局面和分数均为示例。完整规则、AI、持久化、声音、拖放及生产级辅助技术支持仍需在正式项目实现。已检查脚本场景、资源路径、SVG、Markdown 和压缩包。尚未完成真实浏览器、真机和用户测试。

**For engineering.** Extract the whole directory and start with [Gallery.html](Gallery.html). The source artwork in design/frames uses linked assets. Keep the folder layout intact. See [the English specification](UI-UX-Design.md) and [asset notes](ASSETS.md) before integrating the files. Do not deploy the handover folder as the game.
