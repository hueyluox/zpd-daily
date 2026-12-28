(function () {
  "use strict";

  const STORE_KEY = "zpd_daily_v1";
  const LETTERS = ["A", "B", "C", "D"];
  const RATES = [1, 1.25, 1.5, 1.75, 2];
  const PBKDF2_ITERS = 210000;
  const episodes = Array.isArray(window.ZPD_EPISODES) ? window.ZPD_EPISODES.slice() : [];

  function isPlainObject(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const safe = isPlainObject(parsed) ? parsed : {};
      const rateNum = Number(safe.rate);
      return {
        theme: safe.theme === "dark" ? "dark" : "light",
        size: safe.size === "lg" ? "lg" : "normal",
        answers: isPlainObject(safe.answers) ? safe.answers : {},
        read: isPlainObject(safe.read) ? safe.read : {},
        audioKey: typeof safe.audioKey === "string" ? safe.audioKey : "",
        rate: RATES.includes(rateNum) ? rateNum : 1,
        audioPos: isPlainObject(safe.audioPos) ? safe.audioPos : {}
      };
    } catch (_) {
      return { theme: "light", size: "normal", answers: {}, read: {}, audioKey: "", rate: 1, audioPos: {} };
    }
  }

  function saveStore(s) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(s));
    } catch (_) {
      // 隐私浏览模式忽略存储异常
    }
  }

  const store = loadStore();

  function applyPrefs() {
    document.documentElement.setAttribute("data-theme", store.theme);
    document.documentElement.setAttribute("data-size", store.size);
    const themeBtn = document.getElementById("theme-btn");
    const sizeBtn = document.getElementById("size-btn");
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (themeBtn) {
      themeBtn.textContent = store.theme === "dark" ? "日间" : "夜读";
      themeBtn.classList.toggle("is-active", store.theme === "dark");
    }
    if (sizeBtn) {
      sizeBtn.textContent = store.size === "lg" ? "标准" : "大字";
      sizeBtn.classList.toggle("is-active", store.size === "lg");
    }
    if (metaTheme) {
      metaTheme.setAttribute("content", store.theme === "dark" ? "#171513" : "#efeae2");
    }
  }

  // 安全轻量富文本：仅支持 **加粗** 与 *斜体*
  function appendRichText(parent, text) {
    const src = String(text || "");
    const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
    let last = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
      if (m.index > last) {
        parent.appendChild(document.createTextNode(src.slice(last, m.index)));
      }
      const token = m[0];
      if (token.startsWith("**")) {
        const el = document.createElement("strong");
        el.textContent = token.slice(2, -2);
        parent.appendChild(el);
      } else {
        const el = document.createElement("em");
        el.textContent = token.slice(1, -1);
        parent.appendChild(el);
      }
      last = re.lastIndex;
    }
    if (last < src.length) {
      parent.appendChild(document.createTextNode(src.slice(last)));
    }
  }

  function isEpisodePassed(ep) {
    const epAns = store.answers[ep.id] || {};
    if (!ep.quiz || !ep.quiz.length) return false;
    return ep.quiz.every((item, idx) => epAns[idx] === item.answer);
  }

  function getCorrectCount(ep) {
    const epAns = store.answers[ep.id] || {};
    if (!ep.quiz) return 0;
    return ep.quiz.reduce((acc, item, idx) => acc + (epAns[idx] === item.answer ? 1 : 0), 0);
  }

  function getLocalTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getDefaultEpisode() {
    if (!episodes.length) return null;
    const today = getLocalTodayISO();
    const due = episodes.find(e => String(e.date || "") <= today);
    return due || episodes[episodes.length - 1];
  }

  function resolveEpisode() {
    if (!episodes.length) return null;
    let hashId = (window.location.hash || "").replace(/^#/, "");
    try {
      hashId = decodeURIComponent(hashId);
    } catch (_) {
      // 忽略非法编码 hash
    }
    hashId = hashId.trim();
    if (hashId) {
      const found = episodes.find(e => e.id === hashId);
      if (found) return found;
    }
    return getDefaultEpisode();
  }

  function setEpisode(id) {
    if (window.location.hash !== "#" + id) {
      window.location.hash = "#" + id;
    } else {
      render();
    }
    closeDrawer();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderDrawer() {
    const list = document.getElementById("episode-list");
    const summary = document.getElementById("drawer-summary");
    if (!list) return;
    list.innerHTML = "";
    const current = resolveEpisode();
    const today = getLocalTodayISO();
    let passedTotal = 0;

    episodes.forEach(ep => {
      const passed = isEpisodePassed(ep);
      if (passed) passedTotal++;
      const read = Boolean(store.read[ep.id]);

      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "episode-item" + (current && current.id === ep.id ? " is-current" : "");
      btn.addEventListener("click", () => setEpisode(ep.id));

      const row = document.createElement("div");
      row.className = "ep-row";
      const left = document.createElement("span");
      left.textContent = `第 ${ep.id} 期 · ${ep.date} · ${ep.topic}`;
      const badge = document.createElement("span");
      badge.className = "ep-badge" + (passed ? " is-done" : "");
      const statusText = passed ? "已通关" : (read ? "已读" : "未读");
      const dateTag = ep.date === today ? "今日" : (String(ep.date || "") > today ? "预排" : "");
      badge.textContent = dateTag ? `${dateTag} · ${statusText}` : statusText;
      row.appendChild(left);
      row.appendChild(badge);

      const title = document.createElement("div");
      title.className = "ep-item-title";
      title.textContent = ep.title;

      btn.appendChild(row);
      btn.appendChild(title);
      li.appendChild(btn);
      list.appendChild(li);
    });

    if (summary) {
      summary.textContent = `共 ${episodes.length} 期 · 已通关 ${passedTotal} 期`;
    }
  }

  function renderQuiz(ep, container) {
    if (!ep.quiz || !ep.quiz.length) return;
    const section = document.createElement("section");
    section.className = "quiz-section";
    section.setAttribute("aria-label", "三个小问题");

    const head = document.createElement("div");
    head.className = "quiz-head";
    const h2 = document.createElement("h2");
    h2.textContent = "三个小问题";
    const prog = document.createElement("span");
    const updateProg = () => {
      const ok = getCorrectCount(ep);
      const total = ep.quiz.length;
      const done = ok === total;
      prog.className = "quiz-progress" + (done ? " is-done" : "");
      prog.textContent = done ? `本期已通关 (${ok}/${total})` : `已答对 ${ok}/${total}`;
    };
    updateProg();
    head.appendChild(h2);
    head.appendChild(prog);
    section.appendChild(head);

    if (!isPlainObject(store.answers[ep.id])) store.answers[ep.id] = {};

    ep.quiz.forEach((item, qIdx) => {
      const wrap = document.createElement("div");
      wrap.className = "quiz-item";

      const qEl = document.createElement("p");
      qEl.className = "quiz-q";
      qEl.appendChild(document.createTextNode(`${qIdx + 1}. `));
      appendRichText(qEl, item.q);
      wrap.appendChild(qEl);

      const optsWrap = document.createElement("div");
      optsWrap.className = "quiz-options";
      const explainEl = document.createElement("div");
      explainEl.setAttribute("aria-live", "polite");
      explainEl.hidden = true;

      const syncQuestionUI = () => {
        const picked = store.answers[ep.id][qIdx];
        const hasPicked = typeof picked === "number";
        optsWrap.querySelectorAll(".opt-btn").forEach((b, oIdx) => {
          b.classList.remove("is-correct", "is-wrong");
          b.setAttribute("aria-pressed", hasPicked && oIdx === picked ? "true" : "false");
          if (hasPicked) {
            if (oIdx === item.answer) b.classList.add("is-correct");
            else if (oIdx === picked) b.classList.add("is-wrong");
          }
        });
        if (hasPicked) {
          const right = picked === item.answer;
          explainEl.hidden = false;
          explainEl.className = "quiz-explain " + (right ? "is-ok" : "is-err");
          explainEl.textContent = (right ? "答对了。" : `再看一眼，正确是 ${LETTERS[item.answer]}。`) + item.explain;
        } else {
          explainEl.hidden = true;
        }
        updateProg();
      };

      item.options.forEach((optText, oIdx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "opt-btn";
        btn.setAttribute("data-q", String(qIdx));
        btn.setAttribute("data-opt", String(oIdx));

        const letter = document.createElement("span");
        letter.className = "opt-letter";
        letter.textContent = LETTERS[oIdx] + ".";
        const label = document.createElement("span");
        label.textContent = optText;

        btn.appendChild(letter);
        btn.appendChild(label);
        btn.addEventListener("click", () => {
          store.answers[ep.id][qIdx] = oIdx;
          saveStore(store);
          syncQuestionUI();
          renderDrawer();
        });
        optsWrap.appendChild(btn);
      });

      wrap.appendChild(optsWrap);
      wrap.appendChild(explainEl);
      section.appendChild(wrap);
      syncQuestionUI();
    });

    container.appendChild(section);
  }

  function consumeUnlockHash() {
    const rawHash = (window.location.hash || "").replace(/^#/, "");
    if (!rawHash || rawHash.indexOf("unlock=") === -1) return false;
    const parts = rawHash.split("&").filter(Boolean);
    let foundKey = "";
    const kept = [];
    for (const part of parts) {
      if (part.startsWith("unlock=")) {
        try {
          foundKey = decodeURIComponent(part.slice(7)).trim();
        } catch (_) {
          foundKey = part.slice(7).trim();
        }
      } else {
        kept.push(part);
      }
    }
    const nextUrl = kept.length
      ? window.location.pathname + window.location.search + "#" + kept.join("&")
      : window.location.pathname + window.location.search;
    try {
      history.replaceState(null, "", nextUrl);
    } catch (_) {
      // 忽略受限环境
    }
    if (foundKey) {
      store.audioKey = foundKey;
      saveStore(store);
      audioErrorMsg = "";
      audioUnlockOpen = false;
      return true;
    }
    return false;
  }

  // 单例音频播放器状态（避免切期内存泄漏）
  const audioEl = new Audio();
  audioEl.preload = "none";
  audioEl.playsInline = true;
  let currentAudioEp = null;
  let currentBlobUrl = null;
  let decryptAbortCtrl = null;
  let audioLoadGen = 0;
  let audioBusy = false;
  let audioLoadPct = 0;
  let audioErrorMsg = "";
  let audioStatusMsg = "";
  let audioUnlockOpen = false;
  let audioPendingSeekEpId = null;
  let lastPosSavedAt = 0;
  let audioUI = null;
  let primingAudio = false;
  let audioGesturePrimed = false;
  // 50ms 合法 8kHz 8-bit 静音 WAV，用于 iOS/WKWebView 点击手势同步预热
  const SILENT_WAV_URI = "data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";
  const AUDIO_CACHE_NAME = "zpd-audio-bin-v2";
  const CDN_BASES = [
    { label: "加速线路", base: "https://cdn.jsdelivr.net/gh/hueyluox/zpd-daily@main/media/" },
    { label: "源站线路", base: "./media/" },
    { label: "备用线路", base: "https://fastly.jsdelivr.net/gh/hueyluox/zpd-daily@main/media/" }
  ];

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function applyPlaybackRate() {
    const r = RATES.includes(store.rate) ? store.rate : 1;
    audioEl.defaultPlaybackRate = r;
    audioEl.playbackRate = r;
    if ("preservesPitch" in audioEl) audioEl.preservesPitch = true;
    if ("webkitPreservesPitch" in audioEl) audioEl.webkitPreservesPitch = true;
    if (audioUI && audioUI.rateBtns) {
      audioUI.rateBtns.forEach(btn => {
        const active = Number(btn.getAttribute("data-rate")) === r;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
  }

  function saveCurrentAudioPos(force) {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    if (audioPendingSeekEpId === currentAudioEp.id) return;
    const now = Date.now();
    if (!force && now - lastPosSavedAt < 3000) return;
    const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : 0;
    const cur = Number.isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
    if (dur > 0 && cur >= dur - 2) {
      delete store.audioPos[currentAudioEp.id];
    } else if (cur > 2) {
      store.audioPos[currentAudioEp.id] = Math.floor(cur);
    } else {
      delete store.audioPos[currentAudioEp.id];
    }
    lastPosSavedAt = now;
    saveStore(store);
  }

  function clearMediaSession() {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = "none";
      ["play", "pause", "seekbackward", "seekforward", "seekto"].forEach(a => {
        navigator.mediaSession.setActionHandler(a, null);
      });
    } catch (_) {
      // 忽略受限浏览器
    }
  }

  function releaseAudio() {
    if (decryptAbortCtrl) {
      decryptAbortCtrl.abort();
      decryptAbortCtrl = null;
    }
    audioLoadGen++;
    saveCurrentAudioPos(true);
    primingAudio = false;
    audioEl.pause();
    audioEl.removeAttribute("src");
    audioEl.load();
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
    }
    currentAudioEp = null;
    audioPendingSeekEpId = null;
    audioBusy = false;
    audioLoadPct = 0;
    audioStatusMsg = "";
    clearMediaSession();
  }

  function updateMediaSession(ep) {
    if (!("mediaSession" in navigator) || !ep) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: ep.title,
        artist: "认知日课",
        album: `第 ${ep.id} 期`
      });
      navigator.mediaSession.setActionHandler("play", () => {
        audioEl.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        audioEl.pause();
      });
      navigator.mediaSession.setActionHandler("seekbackward", () => {
        audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 15);
      });
      navigator.mediaSession.setActionHandler("seekforward", () => {
        const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : 0;
        if (dur > 0) audioEl.currentTime = Math.min(dur, (audioEl.currentTime || 0) + 15);
      });
      navigator.mediaSession.setActionHandler("seekto", details => {
        const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : 0;
        if (details && Number.isFinite(details.seekTime)) {
          const t = Math.max(0, details.seekTime);
          audioEl.currentTime = dur > 0 ? Math.min(dur, t) : t;
        }
      });
    } catch (_) {
      // 忽略旧版浏览器不支持的 mediaSession 动作
    }
  }

  function isValidEncryptedBin(buf, expectedBytes) {
    if (!buf || buf.byteLength < 48) return false;
    if (expectedBytes && Number(expectedBytes) > 0 && buf.byteLength !== Number(expectedBytes)) return false;
    const v = new Uint8Array(buf, 0, 4);
    return v[0] === 90 && v[1] === 80 && v[2] === 68 && v[3] === 49; // "ZPD1"
  }

  function buildAudioSources(audioMeta) {
    const file = audioMeta && audioMeta.file ? String(audioMeta.file) : "";
    const localUrl = audioMeta && audioMeta.url ? String(audioMeta.url) : "";
    const isOnlinePages = window.location.hostname === "hueyluox.github.io";
    const isContentHashed = /^\d{3}\.[0-9a-f]{8}\.bin$/i.test(file);
    if (!file || !isOnlinePages || !isContentHashed) {
      return [{ label: "源站", url: localUrl }];
    }
    return CDN_BASES.map(item => ({
      label: item.label,
      url: item.base === "./media/" ? localUrl : (item.base + encodeURIComponent(file))
    }));
  }

  async function pruneOldAudioCacheBuckets() {
    if (!("caches" in window)) return;
    try {
      const names = await caches.keys();
      for (const name of names) {
        if (name.startsWith("zpd-audio-bin-") && name !== AUDIO_CACHE_NAME) {
          caches.delete(name).catch(() => {});
        }
      }
    } catch (_) {}
  }

  async function readCachedBin(cacheKey, expectedBytes) {
    if (!("caches" in window)) return null;
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const hit = await cache.match(cacheKey);
      if (!hit || !hit.ok) return null;
      const buf = await hit.arrayBuffer();
      if (!isValidEncryptedBin(buf, expectedBytes)) {
        cache.delete(cacheKey).catch(() => {});
        return null;
      }
      return buf;
    } catch (_) {
      return null;
    }
  }

  async function writeCachedBin(cacheKey, buf, epId) {
    if (!("caches" in window)) return;
    try {
      pruneOldAudioCacheBuckets();
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const keys = await cache.keys();
      const prefix = new URL(`./media/${epId}.`, window.location.href).href;
      for (const req of keys) {
        if (req.url.startsWith(prefix) && req.url !== cacheKey) {
          cache.delete(req).catch(() => {});
        }
      }
      await cache.put(cacheKey, new Response(buf.slice(0), {
        headers: { "Content-Type": "application/octet-stream" }
      }));
    } catch (_) {
      // 隐私浏览或配额不足时忽略缓存写入
    }
  }

  function formatMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(1);
  }

  async function fetchOneSourceWithProgress(url, expectedBytes, outerSignal, onProgress) {
    const ctrl = new AbortController();
    let timedOut = false;
    let stallTimer = null;
    let totalTimer = null;
    let activeReader = null;
    const abortAll = (isTimeout) => {
      if (isTimeout) timedOut = true;
      if (activeReader) {
        activeReader.cancel().catch(() => {});
        activeReader = null;
      }
      ctrl.abort();
    };
    const armStall = (ms) => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => abortAll(true), ms);
    };
    const onOuterAbort = () => abortAll(false);
    if (outerSignal) {
      if (outerSignal.aborted) {
        const e = new Error("ABORTED");
        e.name = "AbortError";
        throw e;
      }
      outerSignal.addEventListener("abort", onOuterAbort, { once: true });
    }
    try {
      // 单源总超时 45 秒（防慢滴流无限挂死），响应头最多等 6 秒
      totalTimer = setTimeout(() => abortAll(true), 45000);
      armStall(6000);
      const resp = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!resp.ok) {
        throw new Error("HTTP_" + resp.status);
      }
      const cl = Number(resp.headers.get("content-length") || 0);
      const total = cl > 0 ? cl : (Number(expectedBytes) || 0);
      if (!resp.body || typeof resp.body.getReader !== "function") {
        armStall(20000);
        const buf = await resp.arrayBuffer();
        if (onProgress) onProgress(buf.byteLength, total || buf.byteLength);
        return buf;
      }
      const reader = resp.body.getReader();
      activeReader = reader;
      const chunks = [];
      let received = 0;
      let lastReportAt = 0;
      armStall(9000);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength) {
          chunks.push(value);
          received += value.byteLength;
          armStall(9000);
          const now = Date.now();
          if (onProgress && (now - lastReportAt >= 120 || (total > 0 && received >= total))) {
            lastReportAt = now;
            onProgress(received, total);
          }
        }
      }
      activeReader = null;
      const out = new Uint8Array(received);
      let offset = 0;
      for (const c of chunks) {
        out.set(c, offset);
        offset += c.byteLength;
      }
      return out.buffer;
    } catch (err) {
      if (outerSignal && outerSignal.aborted) {
        const e = new Error("ABORTED");
        e.name = "AbortError";
        throw e;
      }
      if (timedOut) {
        throw new Error("SOURCE_TIMEOUT");
      }
      throw err;
    } finally {
      if (stallTimer) clearTimeout(stallTimer);
      if (totalTimer) clearTimeout(totalTimer);
      if (activeReader) activeReader.cancel().catch(() => {});
      if (outerSignal) outerSignal.removeEventListener("abort", onOuterAbort);
    }
  }

  async function decryptAudioBlob(ep, passcode, signal, onStatus) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("NO_WEB_CRYPTO");
    }
    const audioMeta = ep.audio;
    const expectedBytes = Number(audioMeta.bytes || 0);
    const cacheKey = new URL(audioMeta.url, window.location.href).href;
    let buf = await readCachedBin(cacheKey, expectedBytes);
    if (buf) {
      if (onStatus) onStatus("已命中本地缓存，正在解密…", 96);
    } else {
      const sources = buildAudioSources(audioMeta);
      let lastErr = null;
      for (let i = 0; i < sources.length; i++) {
        const src = sources[i];
        if (onStatus) onStatus(`正在连接${src.label}…`, 4);
        try {
          const cand = await fetchOneSourceWithProgress(src.url, expectedBytes, signal, (got, total) => {
            if (!onStatus) return;
            if (total > 0) {
              const pct = Math.min(95, Math.max(5, Math.round((got / total) * 95)));
              onStatus(`下载中 ${Math.min(100, Math.round((got / total) * 100))}%（${formatMB(got)}/${formatMB(total)} MB）`, pct);
            } else {
              onStatus(`下载中 ${formatMB(got)} MB…`, 35);
            }
          });
          if (!isValidEncryptedBin(cand, expectedBytes)) {
            throw new Error("BAD_PAYLOAD");
          }
          buf = cand;
          writeCachedBin(cacheKey, buf, ep.id);
          break;
        } catch (err) {
          if (err && err.name === "AbortError") throw err;
          lastErr = err;
          if (i < sources.length - 1 && onStatus) {
            onStatus(`${src.label}较慢，自动切换${sources[i + 1].label}…`, 8);
          }
        }
      }
      if (!buf) {
        throw lastErr || new Error("FETCH_FAILED");
      }
    }

    if (onStatus) onStatus("下载完成，正在解密音频…", 97);
    // 用短 timer 替代纯 rAF，防止手机息屏或切后台时永远卡住解密
    await new Promise(r => setTimeout(r, 20));
    if (signal && signal.aborted) {
      const e = new Error("ABORTED");
      e.name = "AbortError";
      throw e;
    }
    const salt = new Uint8Array(buf, 4, 16);
    const iv = new Uint8Array(buf, 20, 12);
    const data = new Uint8Array(buf, 32);
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(passcode),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const aesKey = await window.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: PBKDF2_ITERS, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    let plain;
    try {
      plain = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, data);
    } catch (_) {
      throw new Error("DECRYPT_FAILED");
    }
    if (onStatus) onStatus("准备起播…", 100);
    return new Blob([plain], { type: "audio/mpeg" });
  }

  function syncAudioUI(ep) {
    if (!audioUI || !ep || audioUI.epId !== ep.id) return;
    const isLoaded = currentAudioEp && currentAudioEp.id === ep.id && Boolean(currentBlobUrl);
    const playing = isLoaded && !audioEl.paused;
    if (audioUI.playBtn) {
      audioUI.playBtn.disabled = false;
      audioUI.playBtn.classList.toggle("is-busy", audioBusy);
      audioUI.playBtn.textContent = audioBusy ? "✕" : (playing ? "❚❚" : "▶");
      audioUI.playBtn.setAttribute("aria-label", audioBusy ? "取消加载" : (playing ? "暂停播放" : "开始播放"));
    }
    if (audioUI.loadTrack && audioUI.loadFill) {
      audioUI.loadTrack.hidden = !audioBusy;
      audioUI.loadFill.style.width = `${Math.max(0, Math.min(100, audioLoadPct))}%`;
    }
    const dur = isLoaded && Number.isFinite(audioEl.duration) && audioEl.duration > 0
      ? audioEl.duration
      : Number(ep.audio && ep.audio.duration ? ep.audio.duration : 0);
    const cur = isLoaded
      ? (Number.isFinite(audioEl.currentTime) && audioEl.currentTime > 0
        ? audioEl.currentTime
        : Number(store.audioPos[ep.id] || 0))
      : Number(store.audioPos[ep.id] || 0);
    if (audioUI.timeEl) {
      audioUI.timeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
    }
    if (audioUI.rangeEl && !audioUI.dragging) {
      audioUI.rangeEl.max = String(Math.max(1, Math.floor(dur)));
      audioUI.rangeEl.value = String(Math.min(Math.floor(dur || 1), Math.floor(cur)));
    }
    if (audioUI.statusEl) {
      if (audioBusy) audioUI.statusEl.textContent = audioStatusMsg || "正在解密加载音频…";
      else if (playing) audioUI.statusEl.textContent = `正在播放 · ${store.rate}x`;
      else if (isLoaded) audioUI.statusEl.textContent = "已就绪，点击继续收听";
      else if (store.audioPos[ep.id] > 3) audioUI.statusEl.textContent = `上次听到 ${formatTime(store.audioPos[ep.id])}`;
      else audioUI.statusEl.textContent = "有声日课";
    }
    if (audioUI.errEl) {
      if (audioErrorMsg && !playing && !audioBusy) {
        audioUI.errEl.textContent = audioErrorMsg;
        audioUI.errEl.hidden = false;
      } else {
        audioUI.errEl.textContent = "";
        audioUI.errEl.hidden = true;
      }
    }
    applyPlaybackRate();
  }

  async function ensureAndPlayEpisodeAudio(ep, autoPlay) {
    if (!ep || !ep.audio || !ep.audio.url || !store.audioKey) return;
    if (audioBusy && currentAudioEp && currentAudioEp.id === ep.id) {
      // 加载中再点一次按钮可随时取消，不再死锁
      releaseAudio();
      audioErrorMsg = "已取消加载，随时可再点 ▶ 重试";
      syncAudioUI(ep);
      return;
    }
    if (currentAudioEp && currentAudioEp.id === ep.id && currentBlobUrl) {
      if (autoPlay) {
        if (audioEl.paused) {
          audioErrorMsg = "";
          applyPlaybackRate();
          const playGen = audioLoadGen;
          try {
            await audioEl.play();
          } catch (err) {
            if (playGen !== audioLoadGen || (err && err.name === "AbortError")) return;
            audioErrorMsg = "浏览器拦截了播放，请再点一次";
          }
        } else {
          audioEl.pause();
        }
      }
      syncAudioUI(ep);
      return;
    }

    releaseAudio();
    const myGen = audioLoadGen;
    currentAudioEp = ep;
    audioPendingSeekEpId = ep.id;
    audioBusy = true;
    audioLoadPct = 3;
    audioErrorMsg = "";
    audioStatusMsg = "正在连接音频源…";
    syncAudioUI(ep);

    // 在点击手势同步栈内静音预热一次 audioEl，防止 iOS Safari / 飞书内置浏览器异步下载完后拦截自动起播
    if (autoPlay && !audioGesturePrimed) {
      try {
        primingAudio = true;
        audioEl.src = SILENT_WAV_URI;
        const p = audioEl.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            audioGesturePrimed = true;
            if (myGen === audioLoadGen && primingAudio && !currentBlobUrl) {
              audioEl.pause();
            }
            if (myGen === audioLoadGen) primingAudio = false;
          }).catch(() => {
            if (myGen === audioLoadGen) primingAudio = false;
          });
        } else {
          primingAudio = false;
        }
      } catch (_) {
        primingAudio = false;
      }
    }

    const ctrl = new AbortController();
    decryptAbortCtrl = ctrl;
    try {
      const blob = await decryptAudioBlob(ep, store.audioKey, ctrl.signal, (msg, pct) => {
        if (myGen !== audioLoadGen) return;
        audioStatusMsg = msg;
        audioLoadPct = pct;
        syncAudioUI(ep);
      });
      if (myGen !== audioLoadGen) return;
      const blobUrl = URL.createObjectURL(blob);
      primingAudio = false;
      currentBlobUrl = blobUrl;
      audioEl.src = blobUrl;
      applyPlaybackRate();
      updateMediaSession(ep);
      audioBusy = false;
      audioLoadPct = 0;
      audioStatusMsg = "";
      syncAudioUI(ep);
      if (autoPlay) {
        try {
          applyPlaybackRate();
          await audioEl.play();
        } catch (err) {
          if (myGen !== audioLoadGen || (err && err.name === "AbortError")) return;
          if (err && err.name === "NotAllowedError") {
            audioErrorMsg = "解密好了，再点一下播放键开始听";
          } else {
            audioErrorMsg = "当前浏览器未能自动起播，请再点一下";
          }
        }
      }
      if (myGen === audioLoadGen) syncAudioUI(ep);
    } catch (err) {
      if (myGen !== audioLoadGen) return;
      if (err && err.name === "AbortError") return;
      primingAudio = false;
      audioBusy = false;
      audioLoadPct = 0;
      audioStatusMsg = "";
      currentAudioEp = null;
      audioPendingSeekEpId = null;
      if (err && err.message === "NO_WEB_CRYPTO") {
        audioErrorMsg = "请用 HTTPS 或现代浏览器打开以解密音频";
      } else if (err && err.message === "DECRYPT_FAILED") {
        // 仅在真正 AES-GCM 解密失败时才清除口令并弹回解锁框
        store.audioKey = "";
        saveStore(store);
        audioUnlockOpen = true;
        audioErrorMsg = "口令不对，请核对后再试";
        renderAudioBox(ep, audioUI && audioUI.mount);
        return;
      } else if (err && (err.message === "BAD_PAYLOAD" || err.message === "BAD_MAGIC")) {
        audioErrorMsg = "音频文件校验异常，请刷新重试";
      } else {
        audioErrorMsg = "网络波动导致加载失败，请再点一次重试";
      }
      syncAudioUI(ep);
    } finally {
      if (decryptAbortCtrl === ctrl) decryptAbortCtrl = null;
    }
  }

  function applyPendingSeek() {
    if (primingAudio || !currentAudioEp || !currentBlobUrl || audioPendingSeekEpId !== currentAudioEp.id) return;
    if (!Number.isFinite(audioEl.duration) || audioEl.duration <= 0) return;
    const saved = Number(store.audioPos[currentAudioEp.id] || 0);
    if (saved > 2 && saved < audioEl.duration - 2) {
      if (!audioEl.seekable || audioEl.seekable.length === 0) return;
      try {
        audioEl.currentTime = saved;
      } catch (_) {
        return;
      }
    }
    audioPendingSeekEpId = null;
  }

  audioEl.addEventListener("loadedmetadata", () => {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    applyPlaybackRate();
    applyPendingSeek();
    syncAudioUI(currentAudioEp);
  });
  audioEl.addEventListener("canplay", () => {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    applyPendingSeek();
    syncAudioUI(currentAudioEp);
  });
  audioEl.addEventListener("play", () => {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    audioGesturePrimed = true;
    audioErrorMsg = "";
    applyPlaybackRate();
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.playbackState = "playing"; } catch (_) {}
    }
    syncAudioUI(currentAudioEp);
  });
  audioEl.addEventListener("pause", () => {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    saveCurrentAudioPos(true);
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.playbackState = "paused"; } catch (_) {}
    }
    syncAudioUI(currentAudioEp);
  });
  audioEl.addEventListener("timeupdate", () => {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    saveCurrentAudioPos(false);
    syncAudioUI(currentAudioEp);
  });
  audioEl.addEventListener("ended", () => {
    if (primingAudio || !currentAudioEp || !currentBlobUrl) return;
    delete store.audioPos[currentAudioEp.id];
    saveStore(store);
    syncAudioUI(currentAudioEp);
  });
  audioEl.addEventListener("error", () => {
    if (primingAudio) {
      primingAudio = false;
      return;
    }
    if (!currentAudioEp || !currentBlobUrl) return;
    const failedEp = currentAudioEp;
    releaseAudio();
    audioErrorMsg = "音频解码异常，请再点一次播放重试";
    syncAudioUI(failedEp);
  });
  window.addEventListener("pagehide", () => saveCurrentAudioPos(true));
  window.addEventListener("beforeunload", () => saveCurrentAudioPos(true));

  function renderAudioBox(ep, mountEl) {
    if (!mountEl) return;
    mountEl.innerHTML = "";
    if (!ep.audio || !ep.audio.url) {
      mountEl.hidden = true;
      audioUI = null;
      return;
    }
    mountEl.hidden = false;

    const mins = Math.max(1, Math.round(Number(ep.audio.duration || 0) / 60));

    if (!store.audioKey) {
      audioUI = { epId: ep.id, mount: mountEl };
      const row = document.createElement("div");
      row.className = "audio-lock-row";
      const label = document.createElement("span");
      label.className = "audio-label";
      label.textContent = mins > 1 ? `有声日课 · 约 ${mins} 分钟` : "有声日课";
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "pill-btn";
      toggleBtn.textContent = audioUnlockOpen ? "收起" : "输入口令听课";
      toggleBtn.addEventListener("click", () => {
        audioUnlockOpen = !audioUnlockOpen;
        if (!audioUnlockOpen) audioErrorMsg = "";
        renderAudioBox(ep, mountEl);
      });
      row.append(label, toggleBtn);
      mountEl.appendChild(row);

      if (audioUnlockOpen) {
        const form = document.createElement("form");
        form.className = "audio-unlock-form";
        const input = document.createElement("input");
        input.type = "password";
        input.className = "audio-input";
        input.placeholder = "请输入听课口令";
        input.autocomplete = "current-password";
        const submit = document.createElement("button");
        submit.type = "submit";
        submit.className = "pill-btn is-active";
        submit.textContent = "解锁";
        form.append(input, submit);
        form.addEventListener("submit", e => {
          e.preventDefault();
          const val = (input.value || "").trim();
          if (!val) {
            audioErrorMsg = "请先输入口令";
            renderAudioBox(ep, mountEl);
            return;
          }
          store.audioKey = val;
          saveStore(store);
          audioUnlockOpen = false;
          audioErrorMsg = "";
          renderAudioBox(ep, mountEl);
          ensureAndPlayEpisodeAudio(ep, true);
        });
        mountEl.appendChild(form);
      }

      if (audioErrorMsg) {
        const errEl = document.createElement("div");
        errEl.className = "audio-err";
        errEl.setAttribute("aria-live", "polite");
        errEl.textContent = audioErrorMsg;
        mountEl.appendChild(errEl);
      }
      return;
    }

    const mainRow = document.createElement("div");
    mainRow.className = "audio-main-row";

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "audio-play-btn";
    playBtn.addEventListener("click", () => {
      ensureAndPlayEpisodeAudio(ep, true);
    });

    const progCol = document.createElement("div");
    progCol.className = "audio-progress-col";
    const statusRow = document.createElement("div");
    statusRow.className = "audio-status-row";
    const statusEl = document.createElement("span");
    statusEl.className = "audio-status-text";
    const timeEl = document.createElement("span");
    timeEl.className = "audio-time";
    statusRow.append(statusEl, timeEl);

    const rangeEl = document.createElement("input");
    rangeEl.type = "range";
    rangeEl.className = "audio-range";
    rangeEl.min = "0";
    rangeEl.step = "1";
    rangeEl.setAttribute("aria-label", "播放进度");
    rangeEl.addEventListener("pointerdown", () => { if (audioUI) audioUI.dragging = true; });
    rangeEl.addEventListener("input", () => {
      const target = Number(rangeEl.value || 0);
      if (audioUI && audioUI.timeEl) {
        const dur = (currentAudioEp && currentAudioEp.id === ep.id && Number.isFinite(audioEl.duration))
          ? audioEl.duration
          : Number(ep.audio.duration || 0);
        audioUI.timeEl.textContent = `${formatTime(target)} / ${formatTime(dur)}`;
      }
    });
    const finishSeek = () => {
      const target = Number(rangeEl.value || 0);
      if (audioUI) audioUI.dragging = false;
      if (currentAudioEp && currentAudioEp.id === ep.id && currentBlobUrl) {
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          audioEl.currentTime = Math.max(0, Math.min(audioEl.duration, target));
          saveCurrentAudioPos(true);
        } else {
          store.audioPos[ep.id] = target;
          saveStore(store);
        }
      } else {
        if (target > 2) store.audioPos[ep.id] = target;
        else delete store.audioPos[ep.id];
        saveStore(store);
      }
      syncAudioUI(ep);
    };
    rangeEl.addEventListener("change", finishSeek);
    rangeEl.addEventListener("pointerup", () => { if (audioUI) audioUI.dragging = false; });
    rangeEl.addEventListener("pointercancel", () => { if (audioUI) audioUI.dragging = false; syncAudioUI(ep); });

    progCol.append(statusRow, rangeEl);
    mainRow.append(playBtn, progCol);
    mountEl.appendChild(mainRow);

    const loadTrack = document.createElement("div");
    loadTrack.className = "audio-load-track";
    loadTrack.hidden = true;
    const loadFill = document.createElement("div");
    loadFill.className = "audio-load-fill";
    loadTrack.appendChild(loadFill);
    mountEl.appendChild(loadTrack);

    const errEl = document.createElement("div");
    errEl.className = "audio-err";
    errEl.setAttribute("aria-live", "polite");
    errEl.hidden = true;
    mountEl.appendChild(errEl);

    const ctrlRow = document.createElement("div");
    ctrlRow.className = "audio-controls-row";

    const seekGroup = document.createElement("div");
    seekGroup.className = "audio-seek-group";
    const makeSeekBtn = (label, delta) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "audio-mini-btn";
      b.textContent = label;
      b.addEventListener("click", () => {
        const knownDur = (currentAudioEp && currentAudioEp.id === ep.id && Number.isFinite(audioEl.duration) && audioEl.duration > 0)
          ? audioEl.duration
          : Number(ep.audio.duration || 0);
        if (currentAudioEp && currentAudioEp.id === ep.id && currentBlobUrl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          const next = Math.max(0, Math.min(knownDur, (audioEl.currentTime || 0) + delta));
          audioEl.currentTime = next;
          saveCurrentAudioPos(true);
        } else {
          const base = Number(store.audioPos[ep.id] || 0);
          const next = knownDur > 0 ? Math.max(0, Math.min(knownDur, base + delta)) : Math.max(0, base + delta);
          if (next > 2) store.audioPos[ep.id] = Math.floor(next);
          else delete store.audioPos[ep.id];
          saveStore(store);
        }
        syncAudioUI(ep);
      });
      return b;
    };
    seekGroup.append(makeSeekBtn("-15s", -15), makeSeekBtn("+15s", 15));

    const rateGroup = document.createElement("div");
    rateGroup.className = "audio-rate-group";
    rateGroup.setAttribute("role", "group");
    rateGroup.setAttribute("aria-label", "播放倍速");
    const rateBtns = RATES.map(r => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "audio-mini-btn";
      b.setAttribute("data-rate", String(r));
      b.textContent = r === 1 ? "1x" : (r === 2 ? "2x" : `${r}x`);
      b.addEventListener("click", () => {
        store.rate = r;
        saveStore(store);
        applyPlaybackRate();
        if (currentAudioEp && currentAudioEp.id === ep.id) syncAudioUI(ep);
      });
      rateGroup.appendChild(b);
      return b;
    });

    ctrlRow.append(seekGroup, rateGroup);
    mountEl.appendChild(ctrlRow);

    audioUI = {
      epId: ep.id,
      mount: mountEl,
      playBtn,
      statusEl,
      loadTrack,
      loadFill,
      errEl,
      timeEl,
      rangeEl,
      rateBtns,
      dragging: false
    };
    syncAudioUI(ep);
  }

  function render() {
    const main = document.getElementById("app-main");
    const brandMeta = document.getElementById("brand-meta");
    if (!main) return;

    const ep = resolveEpisode();
    if (!ep) {
      main.innerHTML = "<p>暂无已发布日课。</p>";
      return;
    }

    if (audioUI && audioUI.epId !== ep.id) {
      audioErrorMsg = "";
    }
    if (currentAudioEp && currentAudioEp.id !== ep.id) {
      releaseAudio();
      audioErrorMsg = "";
    }

    store.read[ep.id] = true;
    saveStore(store);

    if (brandMeta) {
      brandMeta.textContent = `第 ${ep.id} 期`;
    }
    document.title = `第 ${ep.id} 期 · ${ep.title}｜认知日课`;

    main.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "article-wrap";

    const card = document.createElement("article");
    card.className = "article-card";

    const meta = document.createElement("div");
    meta.className = "article-meta";
    const tag = document.createElement("span");
    tag.className = "meta-tag";
    tag.textContent = `第 ${ep.id} 期`;
    const dateSpan = document.createElement("span");
    dateSpan.textContent = ep.date;
    const topicSpan = document.createElement("span");
    topicSpan.textContent = ep.topic;
    const timeSpan = document.createElement("span");
    timeSpan.textContent = ep.readTime || "约 5 分钟";
    meta.append(tag, dateSpan, topicSpan, timeSpan);
    card.appendChild(meta);

    const h1 = document.createElement("h1");
    h1.className = "article-title";
    h1.textContent = ep.title;
    card.appendChild(h1);

    if (ep.subtitle) {
      const sub = document.createElement("p");
      sub.className = "article-subtitle";
      sub.textContent = ep.subtitle;
      card.appendChild(sub);
    }

    if (ep.audio && ep.audio.url) {
      const audioMount = document.createElement("div");
      audioMount.className = "audio-card";
      audioMount.id = "audio-card";
      card.appendChild(audioMount);
      renderAudioBox(ep, audioMount);
    } else {
      audioUI = null;
    }

    const body = document.createElement("div");
    body.className = "article-body";
    (ep.blocks || []).forEach(block => {
      if (block.type === "sep") {
        const sep = document.createElement("div");
        sep.className = "section-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "✵";
        body.appendChild(sep);
      } else if (block.type === "callout") {
        const box = document.createElement("div");
        box.className = "callout";
        appendRichText(box, block.text);
        body.appendChild(box);
      } else if (block.type === "ul") {
        const ul = document.createElement("ul");
        (block.items || []).forEach(it => {
          const li = document.createElement("li");
          appendRichText(li, it);
          ul.appendChild(li);
        });
        body.appendChild(ul);
      } else {
        const p = document.createElement("p");
        appendRichText(p, block.text);
        body.appendChild(p);
      }
    });
    card.appendChild(body);

    if (ep.sources && ep.sources.length) {
      const srcSec = document.createElement("section");
      srcSec.className = "sources-section";
      const srcHead = document.createElement("h3");
      srcHead.className = "sub-heading";
      srcHead.textContent = "参考来源";
      const ol = document.createElement("ol");
      ol.className = "sources-list";
      ep.sources.forEach(s => {
        const li = document.createElement("li");
        li.appendChild(document.createTextNode(s.label + " "));
        if (s.url && /^https?:\/\//i.test(s.url)) {
          const a = document.createElement("a");
          a.href = s.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          const stripped = s.url.replace(/^https?:\/\//i, "");
          a.textContent = stripped.length > 42 ? stripped.slice(0, 42) + "…" : stripped;
          li.appendChild(a);
        }
        ol.appendChild(li);
      });
      srcSec.appendChild(srcHead);
      srcSec.appendChild(ol);
      card.appendChild(srcSec);
    }

    wrap.appendChild(card);

    renderQuiz(ep, wrap);

    // 上一期（更旧）/ 下一期（更新）
    const idx = episodes.findIndex(e => e.id === ep.id);
    const prevEp = idx < episodes.length - 1 ? episodes[idx + 1] : null; // 倒序数组：往后是更旧
    const nextEp = idx > 0 ? episodes[idx - 1] : null;

    const pager = document.createElement("nav");
    pager.className = "pager";
    pager.setAttribute("aria-label", "期数切换");

    const makeBtn = (target, label, isNext) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pager-btn" + (isNext ? " is-next" : "");
      if (!target) {
        b.disabled = true;
      } else {
        b.addEventListener("click", () => setEpisode(target.id));
      }
      const k = document.createElement("span");
      k.className = "pager-kicker";
      k.textContent = label;
      const t = document.createElement("span");
      t.className = "pager-title";
      t.textContent = target ? `第 ${target.id} 期 · ${target.title}` : "没有了";
      b.append(k, t);
      return b;
    };

    pager.append(
      makeBtn(prevEp, "上一期", false),
      makeBtn(nextEp, "下一期", true)
    );
    wrap.appendChild(pager);

    const footer = document.createElement("footer");
    footer.className = "site-footer";
    footer.textContent = "每日一篇 · 进度与作答记录仅保存在当前设备";
    wrap.appendChild(footer);

    main.appendChild(wrap);
    renderDrawer();
    updateProgressBar();
  }

  let lastDrawerOpener = null;

  function openDrawer() {
    const bd = document.getElementById("drawer-backdrop");
    if (!bd) return;
    const active = document.activeElement;
    lastDrawerOpener = (active && active !== document.body && active !== document.documentElement)
      ? active
      : document.getElementById("catalog-btn");
    const shell = document.querySelector(".shell");
    if (shell) shell.setAttribute("inert", "");
    bd.setAttribute("aria-hidden", "false");
    bd.classList.add("is-open");
    document.body.style.overflow = "hidden";
    const closeBtn = document.getElementById("drawer-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeDrawer() {
    const bd = document.getElementById("drawer-backdrop");
    if (!bd || !bd.classList.contains("is-open")) return;
    const shell = document.querySelector(".shell");
    if (shell) shell.removeAttribute("inert");
    bd.classList.remove("is-open");
    bd.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastDrawerOpener && typeof lastDrawerOpener.focus === "function") {
      lastDrawerOpener.focus();
      lastDrawerOpener = null;
    }
  }

  function updateProgressBar() {
    const bar = document.getElementById("progress-bar");
    if (!bar) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) {
      bar.style.width = "100%";
      return;
    }
    const pct = Math.max(0, Math.min(100, (window.scrollY / max) * 100));
    bar.style.width = pct.toFixed(1) + "%";
  }

  document.getElementById("brand-btn").addEventListener("click", () => {
    const def = getDefaultEpisode();
    if (def) setEpisode(def.id);
  });
  document.getElementById("catalog-btn").addEventListener("click", openDrawer);
  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", e => {
    if (e.target.id === "drawer-backdrop") closeDrawer();
  });
  document.getElementById("theme-btn").addEventListener("click", () => {
    store.theme = store.theme === "dark" ? "light" : "dark";
    saveStore(store);
    applyPrefs();
  });
  document.getElementById("size-btn").addEventListener("click", () => {
    store.size = store.size === "lg" ? "normal" : "lg";
    saveStore(store);
    applyPrefs();
  });
  window.addEventListener("hashchange", () => {
    consumeUnlockHash();
    closeDrawer();
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  window.addEventListener("scroll", updateProgressBar, { passive: true });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeDrawer();
  });

  consumeUnlockHash();
  applyPrefs();
  render();
})();
