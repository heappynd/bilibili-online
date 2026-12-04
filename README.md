# 实时在看榜

B 站实时在看人数榜单。数据来自 `/x/web-interface/online/list`，页面展示接口返回的全部条目（当前为 20 条），每 30 秒自动刷新。

## 运行

需要 Node.js 20+，无需安装依赖：

```bash
npm start
# 或 node server.mjs
```

打开 <http://127.0.0.1:3000>。可用 `PORT` 环境变量改端口，例如 `PORT=8080 node server.mjs`。

## 在线地址

<https://bilibili-online.vercel.app>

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

## 说明

这是非官方页面，榜单为接口返回的实时样本，不是全站完整排名。数据与视频版权归哔哩哔哩及相应 UP 主所有。