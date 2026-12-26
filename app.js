(function () {
  "use strict";

  const STORE_KEY = "zpd_daily_v1";
  const LETTERS = ["A", "B", "C", "D"];
  const episodes = Array.isArray(window.ZPD_EPISODES) ? window.ZPD_EPISODES.slice() : [];

  function isPlainObject(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const safe = isPlainObject(parsed) ? parsed : {};
      return {
        theme: safe.theme === "dark" ? "dark" : "light",
        size: safe.size === "lg" ? "lg" : "normal",
        answers: isPlainObject(safe.answers) ? safe.answers : {},
        read: isPlainObject(safe.read) ? safe.read : {}
      };
    } catch (_) {
      return { theme: "light", size: "normal", answers: {}, read: {} };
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

  function render() {
    const main = document.getElementById("app-main");
    const brandMeta = document.getElementById("brand-meta");
    if (!main) return;

    const ep = resolveEpisode();
    if (!ep) {
      main.innerHTML = "<p>暂无已发布日课。</p>";
      return;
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
    closeDrawer();
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  window.addEventListener("scroll", updateProgressBar, { passive: true });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeDrawer();
  });

  applyPrefs();
  render();
})();
