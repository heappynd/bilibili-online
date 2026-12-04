import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const REFERER = "https://www.bilibili.com/";
const RANKING_URL = "https://api.bilibili.com/x/web-interface/online/list";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

let rankingCache = { at: 0, payload: null };
const coverCache = new Map();

function sendJson(response, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  });
  response.end(body);
}

function sendError(response, status, message) {
  sendJson(response, status, { code: status, message });
}

function allowedImageHost(hostname) {
  return ["hdslb.com", "bilibili.com", "biliimg.com"].some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

function isAllowedImage(value) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      allowedImageHost(url.hostname)
    );
  } catch {
    return false;
  }
}

async function getRanking(force) {
  if (!force && rankingCache.payload && Date.now() - rankingCache.at < 5_000) {
    return rankingCache.payload;
  }

  const upstream = await fetch(RANKING_URL, {
    headers: {
      "User-Agent": UA,
      Referer: REFERER,
      Accept: "application/json, text/plain, */*",
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (!upstream.ok) {
    throw new Error(`Bilibili 返回 HTTP ${upstream.status}`);
  }

  const payload = await upstream.json();
  if (!payload || payload.code !== 0) {
    throw new Error(payload?.message || "Bilibili 接口返回异常");
  }

  rankingCache = { at: Date.now(), payload };
  return payload;
}

function rememberCover(key, entry) {
  if (coverCache.size >= 80) {
    const oldest = coverCache.keys().next().value;
    if (oldest) coverCache.delete(oldest);
  }
  coverCache.set(key, entry);
}

async function proxyCover(response, target) {
  const cached = coverCache.get(target);
  if (cached && Date.now() - cached.at < 3_600_000) {
    response.writeHead(200, {
      "Content-Type": cached.contentType,
      "Content-Length": cached.buffer.length,
      "Cache-Control": "public, max-age=3600",
    });
    response.end(cached.buffer);
    return;
  }

  const upstream = await fetch(target, {
    headers: {
      "User-Agent": UA,
      Referer: REFERER,
      Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (!upstream.ok) {
    throw new Error(`封面返回 HTTP ${upstream.status}`);
  }

  const contentType = upstream.headers.get("content-type") || "image/jpeg";
  if (!contentType.startsWith("image/")) {
    throw new Error("封面地址没有返回图片");
  }

  const buffer = Buffer.from(await upstream.arrayBuffer());
  if (buffer.length > 8 * 1024 * 1024) {
    throw new Error("封面文件过大");
  }

  rememberCover(target, { at: Date.now(), buffer, contentType });
  response.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": buffer.length,
    "Cache-Control": "public, max-age=3600",
  });
  response.end(buffer);
}

async function serveStatic(response, pathname) {
  let relativePath;
  try {
    relativePath = decodeURIComponent(pathname);
  } catch {
    return sendError(response, 400, "Invalid path");
  }

  if (relativePath === "/") relativePath = "/index.html";

  const filePath = path.resolve(ROOT, `.${relativePath}`);
  if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
    return sendError(response, 403, "Forbidden");
  }

  let body;
  try {
    body = await readFile(filePath);
  } catch {
    return sendError(response, 404, "Not found");
  }

  const extension = path.extname(filePath).toLowerCase();
  response.writeHead(200, {
    "Content-Type": MIME[extension] || "application/octet-stream",
    "Content-Length": body.length,
    "Cache-Control": "no-cache",
  });
  response.end(body);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  try {
    if (url.pathname === "/api/ranking") {
      const payload = await getRanking(url.searchParams.get("force") === "1");
      return sendJson(response, 200, payload);
    }

    if (url.pathname === "/api/cover") {
      const target = url.searchParams.get("url");
      if (!target || !isAllowedImage(target)) {
        return sendError(response, 400, "Invalid cover URL");
      }
      return await proxyCover(response, target);
    }

    if (url.pathname === "/api/health") {
      return sendJson(response, 200, { ok: true, uptime: process.uptime() });
    }

    return await serveStatic(response, url.pathname);
  } catch (error) {
    console.error("[live-index]", error);
    if (!response.headersSent) {
      sendError(response, 502, error instanceof Error ? error.message : "Upstream failed");
    } else {
      response.destroy();
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Live index running at http://${HOST}:${PORT}`);
});