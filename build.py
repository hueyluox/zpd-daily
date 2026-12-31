#!/usr/bin/env python3
"""从 episodes/*.json 构建带 SHA256 指纹的静态日课网站。"""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EP_DIR = ROOT / "episodes"
OUT_JS = ROOT / "assets" / "episodes.js"
INDEX_HTML = ROOT / "index.html"


def sha8(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:8]


def main() -> None:
    files = sorted(EP_DIR.glob("*.json"))
    if not files:
        raise SystemExit("未找到 episodes/*.json")

    media_dir = ROOT / "media"
    dur_path = media_dir / "durations.json"
    durations = json.loads(dur_path.read_text(encoding="utf-8")) if dur_path.exists() else {}

    import re
    date_re = re.compile(r"^\d{4}-\d{2}-\d{2}$")
    seen_ids = set()
    episodes = []
    for f in files:
        data = json.loads(f.read_text(encoding="utf-8"))
        for key in ("id", "date", "topic", "title", "blocks", "quiz"):
            if key not in data:
                raise SystemExit(f"{f.name} 缺少必填字段: {key}")
        if not isinstance(data["topic"], str) or not data["topic"].strip():
            raise SystemExit(f"{f.name} topic 须为非空字符串")
        if not isinstance(data["blocks"], list) or not data["blocks"]:
            raise SystemExit(f"{f.name} blocks 不能为空")
        ep_id = str(data["id"])
        if not re.match(r"^[0-9]{3}$", ep_id):
            raise SystemExit(f"{f.name} 期号格式非法（须 3 位数字）: {ep_id}")
        if ep_id in seen_ids:
            raise SystemExit(f"{f.name} 期号重复: {ep_id}")
        seen_ids.add(ep_id)
        if not date_re.match(str(data["date"])):
            raise SystemExit(f"{f.name} date 格式非法（须 YYYY-MM-DD）: {data['date']}")
        for q_idx, q_item in enumerate(data["quiz"]):
            if not isinstance(q_item.get("q"), str) or not q_item["q"].strip():
                raise SystemExit(f"{f.name} quiz[{q_idx}] 缺少题干 q")
            if not isinstance(q_item.get("explain"), str) or not q_item["explain"].strip():
                raise SystemExit(f"{f.name} quiz[{q_idx}] 缺少解析 explain")
            opts = q_item.get("options") or []
            ans = q_item.get("answer")
            if not (1 <= len(opts) <= 4) or any(not isinstance(o, str) or not o.strip() for o in opts):
                raise SystemExit(f"{f.name} quiz[{q_idx}] options 数量须在 1–4 之间且非空字符串")
            if isinstance(ans, bool) or not isinstance(ans, int) or not (0 <= ans < len(opts)):
                raise SystemExit(f"{f.name} quiz[{q_idx}] answer 越界: {ans}")
        meta_entry = durations.get(ep_id)
        audio_path = None
        dur_sec = 0
        all_mp3s = sorted(media_dir.glob(f"{ep_id}.*.mp3"))
        legacy_mp3 = media_dir / f"{ep_id}.mp3"
        if legacy_mp3.exists():
            all_mp3s.append(legacy_mp3)
        if len(all_mp3s) > 1:
            raise SystemExit(f"{f.name} 在 media/ 下存在多个同期 MP3 文件，请先清理脏文件: {[b.name for b in all_mp3s]}")
        if isinstance(meta_entry, dict):
            dur_sec = int(meta_entry.get("duration", 0))
            cand_file = meta_entry.get("file")
            if cand_file and cand_file.endswith(".mp3") and (media_dir / cand_file).exists():
                audio_path = media_dir / cand_file
        elif meta_entry is not None:
            dur_sec = int(meta_entry)
        if audio_path is None and len(all_mp3s) == 1:
            audio_path = all_mp3s[0]
        if audio_path is not None and audio_path.exists():
            raw_head = audio_path.read_bytes()[:4]
            is_id3 = raw_head[:3] == b"ID3"
            is_mpeg_sync = len(raw_head) >= 2 and raw_head[0] == 0xFF and (raw_head[1] & 0xE0) == 0xE0
            if audio_path.stat().st_size < 1024 or not (is_id3 or is_mpeg_sync):
                raise SystemExit(f"{f.name} 对应 MP3 头校验失败: {audio_path.name}")
            audio_name = audio_path.name
            audio_hash = sha8(audio_path)
            data["audio"] = {
                "url": f"./media/{audio_name}?v={audio_hash}",
                "file": audio_name,
                "bytes": audio_path.stat().st_size,
                "duration": dur_sec,
            }
        else:
            data.pop("audio", None)
        episodes.append(data)

    # 最新期排在最前
    episodes.sort(key=lambda x: (str(x.get("date", "")), str(x.get("id", ""))), reverse=True)

    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    payload = "window.ZPD_EPISODES = " + json.dumps(episodes, ensure_ascii=False, indent=2) + ";\n"
    OUT_JS.write_text(payload, encoding="utf-8")

    css_v = sha8(ROOT / "site.css")
    ep_v = sha8(OUT_JS)
    app_v = sha8(ROOT / "app.js")
    svg_v = sha8(ROOT / "icon.svg")
    ico_v = sha8(ROOT / "icon-180.png") if (ROOT / "icon-180.png").exists() else svg_v
    man_v = sha8(ROOT / "manifest.webmanifest")
    latest = episodes[0]

    html = f"""<!DOCTYPE html>
<html lang="zh-CN" data-theme="light" data-size="normal">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#efeae2">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="认知日课">
<meta name="description" content="每天一篇，拓展认知边界的短篇日课。">
<title>认知日课</title>
<link rel="icon" type="image/svg+xml" href="./icon.svg?v={svg_v}">
<link rel="apple-touch-icon" sizes="180x180" href="./icon-180.png?v={ico_v}">
<link rel="manifest" href="./manifest.webmanifest?v={man_v}">
<link rel="stylesheet" href="./site.css?v={css_v}">
</head>
<body>
  <div class="progress-track" aria-hidden="true"><div class="progress-bar" id="progress-bar"></div></div>

  <div class="shell">
    <header class="topbar">
      <button type="button" class="brand-btn" id="brand-btn" aria-label="回到今日日课">
        <span class="brand-name">认知日课</span>
        <span class="brand-meta" id="brand-meta">每日一篇</span>
      </button>
      <div class="nav-actions">
        <button type="button" class="pill-btn" id="catalog-btn">目录</button>
        <button type="button" class="pill-btn" id="size-btn">大字</button>
        <button type="button" class="pill-btn" id="theme-btn">夜读</button>
      </div>
    </header>

    <main id="app-main">
      <noscript><p>请启用 JavaScript 以浏览认知日课。</p></noscript>
    </main>
  </div>

  <div class="drawer-backdrop" id="drawer-backdrop" role="dialog" aria-modal="true" aria-hidden="true" aria-label="日课目录">
    <div class="drawer">
      <div class="drawer-head">
        <div>
          <h2 class="drawer-title">日课目录</h2>
          <div class="drawer-summary" id="drawer-summary"></div>
        </div>
        <button type="button" class="pill-btn" id="drawer-close">关闭</button>
      </div>
      <ul class="episode-list" id="episode-list"></ul>
    </div>
  </div>

  <script src="./assets/episodes.js?v={ep_v}"></script>
  <script src="./app.js?v={app_v}"></script>
</body>
</html>
"""
    INDEX_HTML.write_text(html, encoding="utf-8")
    print(f"构建完成：{len(episodes)} 期（最新 #{latest['id']}） | css={css_v} ep={ep_v} app={app_v}")


if __name__ == "__main__":
    main()
