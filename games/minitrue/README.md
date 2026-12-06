> 这是 [minitrue-public-source](https://github.com/letianhu18-web/minitrue-public-source) 仓库的前端副本，放进 Koscher游戏集合（`/minitrue/`）。光荣榜仍连 truth-office.vercel.app 的 `/api/scores`；接口代码和更新题库的工具都在原仓库，改题库请在原仓库改，再复制过来。

# 真理部办公室 3D

这个私有归档保存了 [线上部署](https://minitrue-topaz.vercel.app/) 在 2026-11-29 提供给浏览器的前端文件。`index.html` 是网页入口。

归档包含 13 个原站文件。原作者的 Git 历史及 Supabase 后端实现未收录。

## 本地优化（2026-11-29）

为了在 Google / cdnjs 不稳定的网络下也能打开：

- `three.js` r128 和 `html2canvas` 1.4.1 放进 `vendor/`，不再依赖 cdnjs。
- `html2canvas` 只在点「保存鉴定书」时才加载，首屏少下载约 200KB。
- Google Fonts 改为异步加载，打不开时不会卡住页面；所有字体都加上了本机中文字体后备（苹方、微软雅黑、宋体）。

## 本地版改动

- 删除了捐款（Ko-fi）和投稿（谷歌表单）的所有按钮、打赏文案和赞助者广播，滚动屏只滚口号。
- 口号可以在 `data/config.js` 里改。

## 完全独立，不依赖原作者

原作者的服务器（Supabase）出问题、改数据或关掉，都不会影响这个版本：

- 游戏只读仓库里的 `data/questions.js`，不会在玩的时候去原作者服务器下载题。
- 光荣榜用你自己的服务器（见下）；你的服务器也连不上时，自动退回「本机榜」。
- 游玩记录已关闭，不向原作者发送任何数据。
- 唯一的外部请求是 Google 字体，加载失败也不影响游戏，会自动用本机中文字体。

## 从原作者那里更新题库

双击 `更新题库.bat`（需要装 Node.js）。它会：

- 从原作者题库拉取，**只新增**你这里没有的句子，不删、不改你已有的题；
- 跳过格式不对的题（比如违禁词根本不在句子里）；
- 原作者服务器连不上、出错或返回的题太少时，什么都不改；
- 改之前把旧文件备份为 `data/questions.backup.js`。

确认没问题后推送到 GitHub，网站自动更新。只想看看有多少新题：`node tools/update-questions.js --dry-run`。

## 你自己的光荣榜服务器

接口在 `api/scores.js`，跑在你自己的 Vercel 项目里，数据存在你自己的 Upstash Redis（免费档）。

- 同一署名只保留最佳成绩；今日榜按中国时间分天，总榜看全部。
- 拒收用时少于 5 秒的成绩；同一 IP 每分钟最多提交 10 次。
- 没连数据库时接口返回 503，游戏自动用本机榜。

### 十里山路的排行榜也在这里

`api/wheat.js` 是「十里山路 · 扛麦挑战」（放在 GitHub Pages 的 `-` 仓库）的排行榜，和真理部共用同一个数据库（key 前缀不同）。

- 只允许 `letianhu18-web.github.io` 和本站跨域调用。
- 同名只留最高分，同分用时短者优先，显示前 50 名。
- 服务器按游戏规则核对成绩：总分必须等于路程分 + 包子分 + 成就分，包子数、成就分、通关标记、用时（不能比最快速度还快）都要对得上，否则拒收。
- 两个接口共用的数据库代码在 `api/_lib/redis.js`。

## 线上地址

https://truth-office.vercel.app （Vercel，推送到 main 自动更新）

## 本地运行

双击 `启动游戏.bat`（需要装 Python），浏览器会自动打开 http://localhost:8000 。关掉黑色窗口就停止。

也可以在仓库目录手动运行 `python -m http.server 8000`。
