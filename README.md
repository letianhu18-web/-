# Web Projects｜网页项目合集

网页游戏源码集中在 [games](./games/)，其他互动项目放在 [agent](./agent/)（不在网站上发布）。[任务](./%E4%BB%BB%E5%8A%A1/) 预留给后续任务。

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
| 真理部办公室 3D | 3D 办公室里审查句子、找违禁词，有光荣榜（原站前端的归档副本） | [minitrue](./games/minitrue/) |
| 今天也要平安放学 | 校园选择游戏，可选初三或高三学生（复制自独立仓库 student-school-day） | [student-school-day](./games/student-school-day/) |

## agent

| 项目 | 说明 | 代码 |
|---|---|---|
| 手势控制颗粒圣诞树 | 金色 3D 粒子圣诞树：握拳聚合、张开手掌散开成星河、捏合抓取照片；可上传照片、换音乐、调粒子和雪花 | [christmas-tree](./agent/christmas-tree/) |
| 母亲节互动花园 | 包含花瓣动画、祝福文字和互动花园效果 | [mothers-day-flower-garden](./agent/mothers-day-flower-garden/) |

## 在线入口

**[打开 Koscher游戏集合（全部游戏一个入口）](https://koscher.vercel.app/)**

## Koscher游戏集合网站

- 网址：https://koscher.vercel.app （推送到 `main` 后 Vercel 自动更新）。旧地址 `letianhu18-web.github.io/-/` 会自动跳转到新地址。
- 整个网站不向中国大陆、香港和澳门开放，打开时会弹出免责声明。做法见 [GAME-DEVELOPMENT.md](./GAME-DEVELOPMENT.md) 第 3 节。
- **新增或修改游戏前先读 [GAME-DEVELOPMENT.md](./GAME-DEVELOPMENT.md)。** 每次发布前运行 `npm run check`，全部通过才能上线。
- 首页源码：[portal/index.html](./portal/index.html)。网址对应哪个文件夹，只在 [scripts/build-site.sh](./scripts/build-site.sh) 里登记。

## 技术

- HTML、CSS、JavaScript
- Three.js
- MediaPipe Hands（圣诞树手势识别）
- 响应式手机与电脑布局
