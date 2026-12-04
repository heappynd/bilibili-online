const REFRESH_MS = 30_000;
const API_URL = "/api/ranking";

const $ = (selector, root = document) => root.querySelector(selector);

const els = {
  status: $("#live-status"),
  statusText: $("#status-text"),
  updatedAt: $("#updated-at"),
  refresh: $("#refresh"),
  progress: $("#load-progress"),
  total: $("#total-viewers"),
  count: $("#item-count"),
  signal: $("#signal"),
  signalCaption: $(".signal-caption"),
  skeleton: $("#skeleton"),
  content: $("#content"),
  error: $("#error"),
  errorMessage: $("#error-message"),
  errorRetry: $("#error-retry"),
  champion: $("#champion"),
  runners: $("#runners"),
  rankList: $("#rank-list"),
  rest: $(".rest"),
  runnerTemplate: $("#runner-template"),
  rowTemplate: $("#row-template"),
  liveRegion: $("#status-region"),
};

const state = {
  items: [],
  lastUpdated: null,
  timer: null,
  raf: null,
  inflight: null,
  hasRendered: false,
};

const numberFormatter = new Intl.NumberFormat("zh-CN");
const timeFormatter = new Intl.DateTimeFormat("zh-CN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function formatNumber(value) {
  return numberFormatter.format(Math.max(0, Math.round(Number(value) || 0)));
}

function formatCompact(value) {
  const number = Number(value) || 0;
  if (number >= 100_000_000) {
    return `${(number / 100_000_000).toFixed(1).replace(/\.0$/, "")}亿`;
  }
  if (number >= 10_000) {
    return `${(number / 10_000).toFixed(1).replace(/\.0$/, "")}万`;
  }
  return formatNumber(number);
}

function padRank(value) {
  return String(value).padStart(2, "0");
}

function getLink(item) {
  const redirect = item.redirect_url;
  if (
    typeof redirect === "string" &&
    /^https:\/\/(?:www\.)?bilibili\.com\//.test(redirect)
  ) {
    return redirect;
  }
  if (item.bvid) {
    return `https://www.bilibili.com/video/${encodeURIComponent(item.bvid)}`;
  }
  if (item.aid) {
    return `https://www.bilibili.com/video/av${encodeURIComponent(item.aid)}`;
  }
  return "https://www.bilibili.com/";
}

function setStatus(text, status) {
  els.status.dataset.state = status;
  els.statusText.textContent = text;
}

function setCover(image, item, eager = false) {
  const cover = image.closest(".cover");
  if (!cover) return;

  cover.classList.remove("is-fallback");
  image.hidden = false;
  image.classList.remove("is-loaded");
  image.alt = "";
  image.loading = eager ? "eager" : "lazy";
  image.onload = () => image.classList.add("is-loaded");
  image.onerror = () => {
    cover.classList.add("is-fallback");
    image.hidden = true;
  };

  const picture = typeof item.pic === "string" ? item.pic : "";
  if (!picture) {
    cover.classList.add("is-fallback");
    image.hidden = true;
    return;
  }

  // Bilibili's CDN serves images over HTTPS when no Referer is sent. Every
  // cover <img> carries referrerpolicy="no-referrer", so load directly instead
  // of routing image bytes through a serverless function.
  const direct = picture.startsWith("//")
    ? `https:${picture}`
    : picture.replace(/^http:\/\//i, "https://");
  image.src = direct;
  if (image.complete && image.naturalWidth > 0) {
    image.classList.add("is-loaded");
  }
}

function fillChampion(item, maxOnline) {
  const champion = els.champion;
  const title = item.title || "未命名视频";
  const owner = item.owner?.name || "未知 UP 主";
  const online = Number(item.online_count) || 0;

  champion.href = getLink(item);

  setCover($("img", champion), item, true);
  $(".champion-title", champion).textContent = title;
  $(".champion-title", champion).title = title;
  $(".champion-up", champion).textContent = owner;
  $(".champion-up", champion).title = owner;
  $(".champion-rank", champion).textContent = "01";
  $(".champion-metric strong", champion).textContent = formatNumber(online);
  $(".champion-views", champion).textContent = formatCompact(item.stat?.view);
  $(".champion-share i", champion).style.setProperty(
    "--w",
    `${maxOnline ? Math.max(4, (online / maxOnline) * 100) : 100}%`,
  );
}

function buildRunner(item, rank, maxOnline) {
  const node = els.runnerTemplate.content.firstElementChild.cloneNode(true);
  const title = item.title || "未命名视频";
  const owner = item.owner?.name || "未知 UP 主";
  const online = Number(item.online_count) || 0;

  node.href = getLink(item);
  node.style.setProperty("--i", rank - 2);
  $(".runner-sr", node).textContent = `第 ${rank} 名，`;
  $(".runner-rank", node).textContent = padRank(rank);
  $(".runner-title", node).textContent = title;
  $(".runner-title", node).title = title;
  $(".runner-up", node).textContent = owner;
  $(".runner-up", node).title = owner;
  $(".runner-bottom strong", node).textContent = formatNumber(online);
  setCover($("img", node), item, true);

  const share = document.createElement("span");
  share.className = "share runner-share";
  share.setAttribute("aria-hidden", "true");
  const fill = document.createElement("i");
  fill.style.setProperty(
    "--w",
    `${maxOnline ? Math.max(4, (online / maxOnline) * 100) : 100}%`,
  );
  share.append(fill);
  $(".runner-body", node).append(share);

  return node;
}

function buildRow(item, rank, maxOnline) {
  const node = els.rowTemplate.content.firstElementChild.cloneNode(true);
  const title = item.title || "未命名视频";
  const owner = item.owner?.name || "未知 UP 主";
  const online = Number(item.online_count) || 0;

  const link = $("a", node);
  link.href = getLink(item);
  link.style.setProperty("--i", rank - 4);
  $(".row-sr", node).textContent = `第 ${rank} 名，`;

  $(".row-rank", node).textContent = padRank(rank);
  $(".row-title", node).textContent = title;
  $(".row-title", node).title = title;
  $(".row-up", node).textContent = owner;
  $(".row-up", node).title = owner;
  $(".row-views strong", node).textContent = formatCompact(item.stat?.view);
  $(".row-online", node).textContent = formatNumber(online);
  $(".row-share i", node).style.setProperty(
    "--w",
    `${maxOnline ? Math.max(4, (online / maxOnline) * 100) : 100}%`,
  );
  setCover($("img", node), item, false);

  return node;
}

function renderSignal(items) {
  if (!items.length) return;
  const max = Math.max(...items.map((item) => Number(item.online_count) || 0), 1);
  els.signal.replaceChildren();

  items.forEach((item, index) => {
    const bar = document.createElement("i");
    const online = Number(item.online_count) || 0;
    bar.style.setProperty("--h", String(Math.max(6, Math.round((online / max) * 100))));
    bar.style.setProperty("--i", String(index));
    els.signal.append(bar);
  });

  if (els.signalCaption) {
    els.signalCaption.textContent = `${items.length} 条样本 · 在线人数分布`;
  }
}

function updateMeta(items) {
  const total = items.reduce((sum, item) => sum + (Number(item.online_count) || 0), 0);
  const now = new Date();

  els.total.textContent = formatCompact(total);
  els.count.textContent = items.length;
  els.updatedAt.textContent = timeFormatter.format(now);
  els.updatedAt.dateTime = now.toISOString();
  els.liveRegion.textContent = `已更新，共 ${items.length} 条，榜内合计 ${formatCompact(total)} 人在看`;
}

function render(items) {
  const [first, second, third] = items;
  if (!first) return;

  const animate = !state.hasRendered;
  els.content.classList.toggle("is-fresh", animate);
  state.hasRendered = true;

  fillChampion(first, Number(first.online_count) || 0);

  els.runners.replaceChildren();
  [second, third].filter(Boolean).forEach((item, index) => {
    els.runners.append(buildRunner(item, index + 2, Number(first.online_count) || 0));
  });

  els.rankList.replaceChildren();
  items.slice(3).forEach((item, index) => {
    els.rankList.append(buildRow(item, index + 4, Number(first.online_count) || 0));
  });

  els.rest.hidden = items.length <= 3;
  renderSignal(items);
}

function startCountdown() {
  cancelAnimationFrame(state.raf);
  const start = performance.now();

  const tick = (now) => {
    const remaining = Math.max(0, 1 - (now - start) / REFRESH_MS);
    els.progress.style.transform = `scaleX(${remaining})`;
    if (remaining > 0) {
      state.raf = requestAnimationFrame(tick);
    }
  };

  state.raf = requestAnimationFrame(tick);
}

function scheduleRefresh() {
  clearTimeout(state.timer);
  state.timer = setTimeout(() => load(), REFRESH_MS);
  startCountdown();
}

function showLoading() {
  setStatus("正在同步", "loading");
  els.refresh.disabled = true;
  els.refresh.classList.add("is-spinning");
  els.error.hidden = true;

  if (!state.items.length) {
    els.skeleton.hidden = false;
    els.content.hidden = true;
  }
}

function showError(message) {
  if (!state.items.length) {
    els.skeleton.hidden = true;
    els.content.hidden = true;
    els.error.hidden = false;
    els.errorMessage.textContent = `接口请求失败：${message}。请检查网络后重试。`;
    setStatus("连接失败", "error");
    els.liveRegion.textContent = `连接失败：${message}`;
  } else {
    setStatus("同步失败", "error");
    els.liveRegion.textContent = `同步失败，保留上一次数据：${message}`;
  }
}

async function load({ force = false } = {}) {
  if (state.inflight) return state.inflight;

  showLoading();

  const request = (async () => {
    const response = await fetch(`${API_URL}${force ? "?force=1" : ""}`, {
      cache: "no-store",
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(payload?.message || `HTTP ${response.status}`);
    }
    if (!payload || payload.code !== 0 || !Array.isArray(payload.data)) {
      throw new Error(payload?.message || "接口返回格式异常");
    }

    const items = payload.data
      .filter(
        (item) =>
          item &&
          Number.isFinite(Number(item.online_count)),
      )
      .sort((a, b) => Number(b.online_count) - Number(a.online_count));

    if (!items.length) {
      throw new Error("接口没有返回可显示的条目");
    }

    state.items = items;
    state.lastUpdated = new Date();

    render(items);
    updateMeta(items);
    els.skeleton.hidden = true;
    els.content.hidden = false;
    els.error.hidden = true;
    setStatus("已同步", "ok");
    scheduleRefresh();

    return items;
  })();

  state.inflight = request;

  try {
    return await request;
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    console.error("[live-index]", error);
    showError(message);
    scheduleRefresh();
    return null;
  } finally {
    state.inflight = null;
    els.refresh.disabled = false;
    els.refresh.classList.remove("is-spinning");
  }
}

els.refresh.addEventListener("click", () => load({ force: true }));
els.errorRetry.addEventListener("click", () => load({ force: true }));

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearTimeout(state.timer);
    cancelAnimationFrame(state.raf);
    return;
  }

  if (!state.items.length) {
    load();
    return;
  }

  if (state.items.length) {
    const age = state.lastUpdated ? Date.now() - state.lastUpdated.getTime() : Infinity;
    if (age >= REFRESH_MS) {
      load();
    } else {
      scheduleRefresh();
    }
  }
});

load();