# 开发交接说明（给换电脑后的 WorkBuddy / 开发者）

> 换机器后请先读本文件 + `src/README.md`，再看 `git log --oneline -15`。
> 这个仓库就是项目唯一的"长期记忆"：聊天记录不会跨设备同步，但代码、提交历史和本文件会。

## 1. 项目是什么

- 名称：人生进度条（Life Progress Bar），本地优先的单文件 PWA。
- 核心文件：**`src/workbench-desktop.html`**（HTML + CSS + JS 全内嵌）。
- 线上地址：`https://nonolooking.github.io/personal-workbench/src/workbench-desktop.html`
  （GitHub Pages 从仓库根目录发布，整个 `src/` 是部署单元）。
- 仓库：`https://github.com/nonolooking/personal-workbench`（公开，main 分支）。

## 2. 本地运行

```bash
node _server.js
# 打开 http://localhost:8642/workbench-desktop.html
```

`_server.js` 已改用相对路径（`path.join(__dirname,"src")`），任意目录都能跑。

## 3. 当前状态

- 版本号：**v39**（`app-version` 文本、更新判断里的 `"39"`、`src/sw.js` 的 `CACHE="wb-v39"`，三处必须同步）。
- 云同步合并（`sync.mergeData`）：本机默认设置（`DEFAULT_SETTINGS` 的 `life`/`cycle`）不得覆盖云端值；同键数组元素按子对象并集合并（避免习惯 `log` 打卡记录互相覆盖）；全新设备首次拉取直接采用云端快照，不把示例种子并入并推回云端。
- PWA 启动地址：`src/manifest.webmanifest` 的 `start_url` 与 `src/sw.js` 的 `ASSETS` 必须显式指向 `./workbench-desktop.html`，**不要改回 `./`**——GitHub Pages 在 `src/` 目录渲染的是 `src/README.md`，装到主屏幕/Dock 后打开会看不到应用（或根目录 404）。
- 表面无待办阻塞项。
- Supabase Edge Function `calendar-ics` **已部署且 ACTIVE（version 2，2026-12-10）**，不需要再部署。
  实测：不带 token → `400 missing token`；假 token → `404 invalid token`；逻辑与 `supabase/functions/calendar-ics/index.ts` 一致。
  （本机未装 Docker，若以后要改函数再部署，需先装 Docker Desktop 并启动。）

## 4. 硬约束 / 已定设计决策（不要回退）

1. **导航结构**：首页 / 复盘 / 日历 / 设置 固定；其余模块最多置顶 4 个；笔记、习惯等入口在设置里。
2. **待办与习惯没有独立一级页面**：
   - 待办：清单、增删改在**首页**；
   - 习惯：打卡在**首页**，新建/编辑/删除与周月目标在**设置 → 模块规则 · 习惯**，连续/最长连续在**复盘**。
   - 深链 `go('todo')`、`go('habits')`、`go('checkin')` 应回到首页。
3. **复盘（insight）是固定导航项**，不占 4 个置顶名额；设置页「模块与导航」里复盘行标「导航常驻」且无置顶勾选。
4. **移动端设置页输入框 computed font-size 必须是 16px**（iOS Safari 聚焦 <16px 会自动放大）。
   方案：全局 `font-size:16px !important` 覆盖 `.set-input/.set-textarea/.cal-sub-box input`，窄屏用 `transform:scale(.85)` 视觉缩小。**不要改回小字号直接写。**
5. **已取消，不要恢复**：iOS widget、Apple Reminders、日历月/年视图、日历新建待办入口、首页「本月复盘」卡（复盘只在复盘页展示）。
6. **设置页视觉规范（v36 建立，v37 收紧）**：
   - 标准行 `.set-row` 固定 64px；表单块 `.set-block` 固定 140px；
   - 复合行 `.set-row-duo`（模块行、习惯条目）高度随内容自适应（桌面约 100–101px，移动最多 137px），不要再写死大 min-height；
   - 图标槽 32px，按钮 30px，输入框 30px，开关 46×30；保存提示槽固定 78px；
   - 分隔线用 `box-shadow: inset 0 -1px 0`，不要改回 border（避免末行 1px 差）；
   - 副标题 `.set-s` 单行省略号，文案需控制在移动端不超宽（超宽就改短文案）。
   - **根设置页无大标题**（底部导航已有「设置」）；二级页无大标题，只保留 `.set-backbar` 返回条（`‹ 设置` / `‹ 模块规则`），页面名由分组标题承担。

## 5. 设置页结构（`renderSettings()`，约 3223 行起）

- panes：`root` / `modules` / `rules` / `habits` / `timetable` / `money` / `invest` / `intimate`。
- 构件：`ic()` `srow()` `saveRow()` `linkRow()` `backbar()` `settingsGroup()`。
- 关键 id（样式/脚本依赖，改结构时别丢）：
  `set-auth` `set-export` `set-import` `cal-copy` `cal-dl` `cal-sub-url` `btn-check-update`
  `app-version` `ver-status` `set-hide-empty` `pin-note` `set-habit-new` `set-habits-save` `set-habits-tip`
  `set-tt-save` `set-tt-tip` `tt-p-*` `set-week-anchor` `set-money-save` `set-money-tip` `set-money-cats`
  `set-budget-*` `set-budget-total` `set-inv-*` `set-inv-tip` `set-cy-*` `set-cy-tip`。
- `renderSettingsLegacy()`（约 3490 行起）是**死代码，无调用方**，别被它误导。

## 6. 发版流程（每次改动）

1. 改 `src/workbench-desktop.html`（必要时同步 `src/README.md`）。
2. 版本号三处：`app-version` 文本、`ver!=="<N>"`、`sw.js` 的 `CACHE="wb-v<N>"`。
3. 本地验证：`node _server.js` 打开页面；重点看无 JS 报错、无横向溢出、设置各页行高一致。
4. 提交并推送：
   ```bash
   git add -A && git commit -m "..." && git push origin main
   ```
5. GitHub Pages 约 1 分钟后生效，可刷新线上地址核对版本号。

> 网络提示：若 git 走代理失败，先确认当前代理端口（看 `$env:HTTPS_PROXY`），再执行
> `git config --local http.proxy $env:HTTPS_PROXY`；不要写死旧端口。

## 7. 已知外部问题（非本项目 bug）

- 东方财富行情接口 `push2.eastmoney.com` 经常 `net::ERR_EMPTY_RESPONSE`，行情由腾讯接口兜底，属外部网络问题。
- 控制台里 `Failed to load resource: net::ERR_EMPTY_RESPONSE` 若来自上述域名，可忽略。

## 8. 换机器后的推荐开场白

```
请先读 DEV_NOTES.md、src/README.md，并看 git log --oneline -10 了解现状。
这是「人生进度条」单文件 PWA，当前 v39。
继续之前，先确认本地能 `node _server.js` 跑起来并打开
http://localhost:8642/workbench-desktop.html。
我的下一个需求是：______
```
