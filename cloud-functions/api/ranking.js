const RANKING_URL = "https://api.bilibili.com/x/web-interface/online/list";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// Bilibili's public endpoint is the same one the website calls. It returns a
// fixed, already-descending sample of live videos; there is no pagination.
const UPSTREAM_HEADERS = {
  "User-Agent": UA,
  Referer: "https://www.bilibili.com/",
  Origin: "https://www.bilibili.com",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
};

// Warm function instances keep this module in memory, so a short cache keeps
// Bilibili happy when many visitors refresh at once. It is not shared across
// instances and never outlives a cold start.
let cache = { at: 0, payload: null };

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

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

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const force = url.searchParams.get("force") === "1";

  try {
    return json(await getRanking(force));
  } catch (error) {
    return json(
      {
        code: 502,
        message: error instanceof Error ? error.message : "上游接口请求失败",
      },
      502,
    );
  }
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      Allow: "GET, HEAD, OPTIONS",
      "Cache-Control": "no-store",
    },
  });
}