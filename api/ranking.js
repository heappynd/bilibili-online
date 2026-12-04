const RANKING_URL = "https://api.bilibili.com/x/web-interface/online/list";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const UPSTREAM_HEADERS = {
  "User-Agent": UA,
  Referer: "https://www.bilibili.com/",
  Origin: "https://www.bilibili.com",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
};

let cache = { at: 0, payload: null };

async function getRanking(force) {
  if (!force && cache.payload && Date.now() - cache.at < 5_000) {
    return cache.payload;
  }

  const upstream = await fetch(RANKING_URL, {
    headers: UPSTREAM_HEADERS,
    signal: AbortSignal.timeout(12_000),
  });

  if (!upstream.ok) {
    throw new Error(`Bilibili 返回 HTTP ${upstream.status}`);
  }

  const payload = await upstream.json();
  if (!payload || payload.code !== 0) {
    throw new Error(payload?.message || "Bilibili 接口返回异常");
  }

  cache = { at: Date.now(), payload };
  return payload;
}

export default async function handler(request, response) {
  if (request.method === "OPTIONS") {
    response.setHeader("Allow", "GET, HEAD, OPTIONS");
    response.status(204).end();
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD, OPTIONS");
    response.status(405).json({ code: 405, message: "Method not allowed" });
    return;
  }

  try {
    const payload = await getRanking(request.query?.force === "1");
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json(payload);
  } catch (error) {
    response.status(502).json({
      code: 502,
      message: error instanceof Error ? error.message : "上游接口请求失败",
    });
  }
}