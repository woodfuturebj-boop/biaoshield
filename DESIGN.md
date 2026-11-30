# DESIGN.md — 标盾安检台（BiaoShield）视觉世界与工艺规范

## 1. Visual World：精密法务审计案卷（Archival Editorial Precision）
彻底抛弃廉价的 Tailwind AI 模板（圆角灰白卡片套卡片、标题上方的圆角药丸标签、6 格小图标卡片矩阵、塑料阴影与蓝紫渐变）。
整套界面以**顶级建筑事务所出版物 + 精密公证与红圈审计案卷**为视觉世界：
- **材质**：温润档案宣纸象牙底（`#F4F2EC`）与纯棉纸工作面（`#FDFCF9`），靠 1px 极细墨线（`#DCD7CC`）与宽阔留白组织秩序，绝不使用堆砌圆角盒和模糊投影。
- **主墨与反差段**：浓墨炭黑（`#151412`）作为核心文字、主按钮与深色定价对比带（`dark-band`），次级暖灰墨（`#5B574E`）严格保持 ≥ 4.5:1 对比度。
- **印泥语义色（克制而神圣）**：
  - **朱砂印泥红 (`#B42318`)**：仅用于品牌方印、致命废标红灯与一票否决警示；
  - **松石验讫绿 (`#135B44`)**：仅用于物理断网认证、暗雷归零与安全通过印记；
  - **鎏金琥珀 (`#9A6216`)**：仅用于中危提醒与解锁强调。
- **几何纪律（Sharp Radius）**：全局锐利 0px～2px 极简倒角（`--radius-sharp: 2px`），如法律文书与工程蓝图般锋利可靠。

## 2. Typography & Scale
- **Display Serif**：自托管 `Newsreader` + `"Noto Serif SC", "Songti SC", "STSong", serif` —— 400/500 中细字重、收紧字距（`-0.03em`），靠字号落差和宋体风骨建立权威，严禁滥用 800 傻粗体。
- **Body Sans**：`"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`，舒展 1.7 行高，65ch 舒适阅读宽度。
- **Evidence & Figures Mono**：自托管 `IBM Plex Mono` + `tabular-nums`，专用于金额、差额、安检单号、XML 底层节点证据与安全分刻度。

## 3. Anti-Slop Hard Bans（严格落实 `impeccable/craft-floor.md` & `tasteskill 2.5`）
- 严禁在 H1/H2 标题上方放置任何圆角药丸眉毛标签（Kicker / Eyebrow）。
- 严禁 6 个同等大小「小图标 + 标题 + 两行字」的 AI 模板卡片网格；改用 1px 细墨线瑞士规格索引表。
- 严禁卡片嵌套卡片、严禁渐变文字、严禁单侧彩条圆角框、严禁滥用 Emoji 替代统一线宽矢量图标。
- 全面定制浏览器原生界面细节：`::selection`、`caret-color`、极细滚动条、高对比 `:focus-visible` 键盘框。
- 克制而精准的物理微动效（`cubic-bezier(0.16, 1, 0.3, 1)`），按钮按压有真实阻尼，严禁滚动淡入抖动与花哨弹跳。
