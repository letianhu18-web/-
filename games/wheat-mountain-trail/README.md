# 十里山路 · 扛麦挑战

这是网站 [wheat-mountain-trail.o414120915.chatgpt.site](https://wheat-mountain-trail.o414120915.chatgpt.site) 的完整静态源码副本。

## 本次修改

- 每次开始或重新开始游戏时重新随机生成包子。
- 包子的前后距离、左中右车道和每段出现数量都会变化。
- 包子仍会避开障碍物附近及终点区域。

## 排行榜

- 排行榜接口在你自己的服务器：`https://truth-office.vercel.app/api/wheat`（代码在 `minitrue-public-source` 仓库的 `api/wheat.js`）。
- 游戏结束后提交：总分、路程、包子数、成就分、是否通关、用时；服务器按游戏规则核对，对不上就拒收。
- 服务器连不上时只是不能上榜，游戏照常玩。
- 原来那套“服务器重放整局操作”的校验需要每局路线固定，和随机包子冲突，所以没有沿用；`replay.mjs` 留着没用。

## 改代码后要重新打包

网页加载的是 `game.bundle.mjs`。改了任何 `.mjs` 源码后，在本文件夹运行：

```
npx esbuild game.mjs --bundle --format=esm --minify --outfile=game.bundle.mjs
```

直接打开 `index.html`，或通过静态网站服务器运行。
