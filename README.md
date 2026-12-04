# B站实时在看人数排行榜 · Bilibili Live Index

[![Vercel](https://img.shields.io/badge/Vercel-Live-black?logo=vercel)](https://bilibili-online.vercel.app)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js)](https://nodejs.org)

B 站实时在看人数排行榜。每 30 秒读取 Bilibili `/x/web-interface/online/list`，按 `online_count` 从高到低展示接口返回的全部条目（当前 20 条），包含视频封面、UP 主、播放量、在线人数与数据分布条。

**在线访问：<https://bilibili-online.vercel.app>**

![B站实时在看人数排行榜截图](assets/preview.jpg)

## 功能

- 展示接口返回的全部条目，不做 Top 10 截断
- 每 30 秒自动刷新，也支持手动刷新
- 刷新失败时保留上一次数据，并显示「同步失败」
- 视频封面直连 B 站 HTTPS CDN，`referrerpolicy="no-referrer"` 避免防盗链
- 桌面端与移动端响应式布局，带骨架屏、数据信号条和入场动画
- 服务端代理 B 站接口，避免浏览器 CORS

## 运行

需要 Node.js 20+，无需安装依赖：

```bash
npm start
# 或 node server.mjs
```

打开 <http://127.0.0.1:3000>。可用 `PORT` 环境变量改端口，例如 `PORT=8080 node server.mjs`。

## 部署到 Vercel

项目使用 Vercel 静态托管 + `api/ranking.js` Serverless Function。`vercel.json` 将根目录作为静态输出，并把 `/api/ranking` 交给函数处理。

```bash
npm install -g vercel
vercel login
vercel deploy --prod
```

## 部署到 EdgeOne Makers（备选）

项目同时包含 `cloud-functions/api/ranking.js`，由 EdgeOne 在 `/api/ranking` 提供榜单接口；静态页面从仓库根目录发布。

```bash
npm install -g edgeone@1.7.7
edgeone makers deploy --platform skill-unknown
```

注意：EdgeOne 默认项目域名在大陆访问时需要系统生成的预览链接，链接约 3 小时后失效并返回 401；长期公开访问需要绑定自定义域名，大陆加速通常还需要 ICP 备案。

## 实现

- `api/ranking.js` 在 Vercel 上代理 B 站榜单接口；`cloud-functions/api/ranking.js` 是 EdgeOne 版本；本地 `server.mjs` 提供同名接口用于预览。
- 榜单按 `online_count` 从高到低排列；接口返回多少条就渲染多少条，不做 Top 10 截断。
- 封面直接使用 B 站 HTTPS CDN 地址，`<img>` 带 `referrerpolicy="no-referrer"`，避免防盗链和混合内容。
- 首次进入有骨架屏与错峰入场动画；手动刷新和 30 秒自动刷新都不会重播入场动画。
- 刷新失败时保留上一次数据，并在顶栏标记「同步失败」。

## 关键词

B站实时在看、Bilibili 在线人数、B站直播人气排行、B站热度榜、实时排行榜、Bilibili API、Vercel Serverless、Node.js、视频在线观看人数。

## 说明

这是非官方页面，榜单为接口返回的实时样本，不是全站完整排名。数据与视频版权归哔哩哔哩及相应 UP 主所有。