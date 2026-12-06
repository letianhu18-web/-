# Web Projects｜网页项目合集

网页游戏源码集中在 [games](./games/)，其他互动项目放在 [agent](./agent/)。[任务](./%E4%BB%BB%E5%8A%A1/) 预留给后续任务。

最近整理的三个游戏：**合成大默茨最新版、十里山路·扛麦挑战、超级马里奥·真人主角版**。

## 游戏合集

| 项目 | 说明 | 代码 |
|---|---|---|
| 合成大默茨 · MERZVERSE（最新版） | 11 个等级，含啤酒垫、Mr. Burns、Rambo Zambo 等经典梗图；图鉴、落点预览和单步撤销 | [merge-merz](./games/merge-merz/) |
| 十里山路·扛麦挑战（中文版） | 包子和石头每局随机生成，游戏不会自动暂停 | [wheat-mountain-trail](./games/wheat-mountain-trail/) |
| 超级马里奥·真人主角版（中文版） | 真人脸部主角，4 个可选关卡，支持手机触屏和键盘 | [super-mario-photo-hero](./games/super-mario-photo-hero/) |
| 合成不可说 · 优化版 | 暂停、下一颗预览、单步撤销；手机触控及物理修复 | [suika-the-politician](./games/suika-the-politician/) |
| 奶蛙奶茶铺 | 奶茶店经营游戏 | [naiwa-tea](./games/naiwa-tea/) |
| 今天也要平安下班 | 校园选择游戏 | [safe-after-school](./games/safe-after-school/) |
| 今天也要平安放学 | 校园选择游戏，可选初三或高三学生（复制自独立仓库 student-school-day） | [student-school-day](./games/student-school-day/) |

## agent

| 项目 | 说明 | 代码 |
|---|---|---|
| 手势控制颗粒圣诞树 | 金色 3D 粒子圣诞树：握拳聚合、张开手掌散开成星河、捏合抓取照片；可上传照片、换音乐、调粒子和雪花 | [christmas-tree](./agent/christmas-tree/) |
| 母亲节互动花园 | 包含花瓣动画、祝福文字和互动花园效果 | [mothers-day-flower-garden](./agent/mothers-day-flower-garden/) |

## 在线入口

**[打开 Koscher游戏集合（全部游戏一个入口）](https://koscher.vercel.app/)**

网站部署在 Vercel（项目名 koscher），推送到 `main` 后自动更新。

[打开《合成大默茨》最新版](https://letianhu18-web.github.io/-/merge-merz/)

[打开《手势控制颗粒圣诞树》](https://letianhu18-web.github.io/-/christmas-tree/)

[打开《母亲节互动花园》](https://letianhu18-web.github.io/-/mothers-day-flower-garden/)

[打开《十里山路·扛麦挑战》](https://wheat-mountain-trail-random.huheinz.chatgpt.site)

[打开《超级马里奥·真人主角版》](https://mario-photo-hero.huheinz.chatgpt.site)

## Koscher游戏集合网站

- 首页源码在 [portal/index.html](./portal/index.html)。新增游戏时，在文件里的 `ITEMS` 清单加一项即可。
- 哪个网址对应哪个文件夹，只在 [scripts/build-site.sh](./scripts/build-site.sh) 里登记；GitHub Actions 用它生成网站。
- 本地预览：`bash scripts/build-site.sh`，再运行 `python3 -m http.server -d _site`。
- 检查：`node scripts/check-site.mjs`，会用真实浏览器打开大厅和每个站内游戏，发现缺文件、请求失败或脚本报错就失败。
- 奶蛙奶茶铺的地址从网站根路径改为 `/-/naiwa-tea/`；同一网站下浏览器存档不受影响。

## 技术

- HTML、CSS、JavaScript
- Three.js
- MediaPipe Hands（圣诞树手势识别）
- 响应式手机与电脑布局
