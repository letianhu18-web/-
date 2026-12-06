# 游戏接入与检查标准

Koscher游戏集合（https://koscher.vercel.app）里的每一款游戏，新增或修改时都按本标准接入和检查。本标准参考 [Yaozhai61/taopao-game-hall](https://github.com/Yaozhai61/taopao-game-hall) 的 `GAME-DEVELOPMENT.md`，只规定接入方式和检查方法，不规定游戏玩法。

## 1. 需求边界

只实现已经明确的需求，不顺手加模式、关卡、存档、排行榜、账户等功能，也不建占位文件或假数据。修改一款游戏时不改动其他游戏的行为；已有的存档键、网址保持不变，不能让玩家的旧存档失效。

## 2. 代码放在哪里

| 内容 | 位置 |
|---|---|
| 游戏本身 | `games/<游戏目录>/`，入口是 `index.html`，路径一律用相对路径 |
| 首页卡片 | `portal/index.html` 里的 `ITEMS` 清单，每款游戏一项 |
| 网址对应哪个文件夹 | 只在 `scripts/build-site.sh` 登记 |
| 地区限制与免责声明 | `lib/region.js`（规则）、`middleware.js`（每个请求先过这里）、`api/region.js`（检查接口）、`portal/shared/`（浏览器端检查和弹窗） |
| 出处与许可 | 首页底部「外部资源与许可」，第三方代码或素材必须写明来源 |
| 测试 | 站点测试在 `tests/`；游戏自己的规则测试在 `games/<游戏目录>/tests/` |

## 3. 地区限制与免责声明

- 整个网站不向中国大陆、香港和澳门开放（台湾不在其内）。
- **服务器先看 IP**：`middleware.js` 读 Vercel 给出的 IP 国家。是 CN、HK、MO，或国家未知的，所有页面都返回 403 和「暂未在你所在的地区开放」。
- **浏览器再查一遍，查出 VPN**：首页把这些 VPN 改不了的信息交给 `/api/region`，服务器结合连接信息判断：
  - 设备时区，以及设备时钟和 IP 所在时区是否一致；
  - WebRTC 看到的公网地址；
  - 访问三个大陆网站的往返时间。
- **判断结果写进签名 Cookie**：
  - 通过时发放 7 天通行证，绑定当时的国家和时区，换网络后失效；
  - 判定受限的发 30 天拒绝标记。
- **失败即拒绝**：没有通行证时，游戏页面先跳回首页检查，游戏文件返回 403；检查做不完或服务器问不到，一律按不开放处理。
- **免责声明**：打开网站时弹出，每个浏览器会话一次，必须点「我知道了，进入」才能进入游戏。直接打开某个游戏页面时（书签、分享链接），游戏页面自己也会弹出。
- 新游戏不用做任何事：`scripts/build-site.sh` 会自动给每个游戏页面加上 `/_shared/game-notice.js`。
- 线上需要在 Vercel 项目里设置 `REGION_SECRET`（签名密钥）。没有它，所有人都被拒绝。`PROXYCHECK_KEY` 可选：设置后会再向 proxycheck.io 查一次 VPN 和代理。
- 在自己的浏览器上预览拒绝页面：在控制台运行 `localStorage.setItem("koscher-region-preview", "restricted")`。

## 4. 新增一款游戏

1. 把游戏放进 `games/<游戏目录>/`。
2. 在 `scripts/build-site.sh` 里登记它要发布的文件。
3. 在 `portal/index.html` 的 `ITEMS` 里加一张卡片。
4. 有第三方来源的，在首页「外部资源与许可」里写清楚。
5. 运行下面第 5 节的检查，全部通过后再发布。

漏了第 2、3 步，检查会直接失败。

## 5. 检查（每次发布前都要全部通过）

```bash
npm run check
```

依次做三件事：

1. `scripts/build-site.sh` 生成网站到 `_site/`。
2. `npm test`：地区限制的规则测试（`tests/region.test.mjs`），以及各游戏原有的规则测试。
3. `scripts/check-site.mjs`：在本地用真实的 `middleware.js` 和 `api/region.js` 架起网站，用真实浏览器检查：
   - 每个游戏目录都登记在首页和构建脚本里，每个游戏页面都带着弹窗脚本；
   - 海外访客：游戏链接先经过首页，免责声明弹出，未同意前游戏锁着，同意后自动进入游戏；
   - 电脑和手机两种尺寸下，打开每款游戏都没有缺文件、请求失败、脚本报错或横向溢出；
   - 新会话直接打开游戏页面会弹免责声明；
   - CN、HK、MO 的 IP 打开任何页面都被拒绝；
   - 国外 IP 但设备在中国时区（VPN）：显示地区提示，游戏打不开。

GitHub Actions（`.github/workflows/check.yml`）在每次推送时自动运行同样的检查。Vercel 构建时也会先跑 `npm test`，测试不过就不会上线。

只记录真正运行并通过的检查。

## 6. 发布

推送到 `main` 后，Vercel 自动部署到 koscher.vercel.app。旧地址 `letianhu18-web.github.io/-/` 只做跳转：GitHub Pages 无法执行地区限制。
