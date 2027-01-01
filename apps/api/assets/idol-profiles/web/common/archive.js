/*
 * Shared, non-visual helpers for the per-franchise profile pages. Each page
 * keeps its own markup and styles; this file only fetches data and handles
 * bilingual text.
 */
(() => {
  async function requestJson(url, options = {}) {
    const prefix = document.documentElement?.dataset.archivePrefix || "";
    const { timeoutMs = 15000, ...fetchOptions } = options;
    const controller =
      typeof AbortController === "function" && !fetchOptions.signal
        ? new AbortController()
        : null;
    const timer =
      controller && timeoutMs > 0
        ? window.setTimeout(() => controller.abort(), timeoutMs)
        : null;
    try {
      const response = await fetch(prefix + url, {
        ...fetchOptions,
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!response.ok) {
        const error = new Error(`Request failed: ${response.status}`);
        error.status = response.status;
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (error?.name === "AbortError") {
        const timeoutError = new Error("请求超时，请检查网络后重试");
        timeoutError.isTimeout = true;
        throw timeoutError;
      }
      throw error;
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  }

  function safeUrl(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
    try {
      const parsed = new URL(raw, window.location.origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return raw;
      }
      return "";
    } catch {
      return "";
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function outboundNavigationDisabled() {
    return document.documentElement.hasAttribute("data-outbound-navigation-disabled");
  }

  function outboundLinkAttributes(url) {
    const safe = safeUrl(url);
    if (outboundNavigationDisabled() || !safe) {
      return 'role="link" aria-disabled="true"';
    }
    return `href="${escapeHtml(safe)}"`;
  }

  function setOutboundLink(link, url) {
    const safe = safeUrl(url);
    if (outboundNavigationDisabled() || !safe) {
      link.removeAttribute("href");
      link.setAttribute("role", "link");
      link.setAttribute("aria-disabled", "true");
    } else {
      link.removeAttribute("aria-disabled");
      link.removeAttribute("role");
      link.href = safe;
    }
  }

  /**
   * Render a friendly error state with retry and main-site home escape links
   * so network failures or unknown idol IDs never leave the visitor stranded.
   */
  function renderError(target, error, { notFoundText = "没有找到这位偶像" } = {}) {
    if (!target) return;
    const isNotFound = !error || error.status === 404;
    const message = isNotFound
      ? notFoundText
      : error?.isTimeout
        ? "加载超时，请检查网络连接后重试"
        : "资料暂时无法加载，请稍后重试";
    const wrap = el("div", "archive-error-fallback");
    wrap.style.cssText =
      "display:inline-flex;flex-direction:column;align-items:center;gap:12px;text-align:center;max-width:360px;letter-spacing:normal;text-transform:none;";
    const text = el("p", "", message);
    text.style.cssText = "margin:0;line-height:1.6;";
    const actions = el("div", "");
    actions.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;justify-content:center;";
    if (!isNotFound) {
      const retryBtn = el("button", "", "重新加载");
      retryBtn.type = "button";
      retryBtn.style.cssText =
        "padding:7px 14px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;font-size:14px;cursor:pointer;";
      retryBtn.addEventListener("click", () => window.location.reload());
      actions.append(retryBtn);
    }
    const backLink = el("a", "", "返回资讯站");
    setOutboundLink(backLink, infoHomeUrl());
    backLink.style.cssText =
      "display:inline-flex;align-items:center;padding:7px 14px;border-radius:8px;border:1px solid currentColor;color:inherit;text-decoration:none;font-size:14px;";
    actions.append(backLink);
    wrap.append(text, actions);
    target.replaceChildren(wrap);
  }

  function imageBounds(img) {
    const w = 80;
    const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let left = w, top = h, right = -1, bottom = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (data[(y * w + x) * 4 + 3] > 24) {
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
      }
    }
    if (right < 0) return null;
    return { left: left / w, top: top / h, right: (right + 1) / w, bottom: (bottom + 1) / h };
  }

  /** True when "4月3日" / "4月3日生" / [4, 3] is today's date. */
  function isBirthdayToday(value) {
    let month;
    let day;
    if (Array.isArray(value)) [month, day] = value;
    else {
      const match = String(value ?? "").normalize("NFKC").match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
      if (!match) return false;
      month = Number(match[1]);
      day = Number(match[2]);
    }
    const today = new Date();
    return today.getMonth() + 1 === month && today.getDate() === day;
  }

  function queryParam(name, fallback = "") {
    const value = new URLSearchParams(window.location.search).get(name);
    const trimmed = value == null ? "" : value.trim();
    return trimmed || fallback;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  const clean = (value) => String(value ?? "").trim();
  // Stored text marks line breaks with "\n" (the server turns "\N" into it).
  const splitLines = (value) =>
    clean(value).split(/\n/).map((line) => line.trim()).filter(Boolean);
  const charCount = (line) => Array.from(line).length;

  /**
   * Split text into columns (for vertical writing) or lines of at most
   * `maxLength` characters, as even as possible, preferring to break right
   * after punctuation and never starting a piece with closing punctuation.
   * Returns { lines, longest }.
   */
  const BREAK_AFTER = new Set(Array.from("，。！？、…；：,.!?~～」』）)♪"));
  const NO_START = new Set(Array.from("，。！？、…；：,.!?~～」』）)ー♪っ"));
  function columnize(text, maxLength = 16) {
    const segments = splitLines(text);
    if (!segments.length) return { lines: [], longest: 0 };
    const lines = [];
    for (const segment of segments) {
      const chars = Array.from(segment);
      const n = chars.length;
      if (n <= maxLength) {
        lines.push(segment);
        continue;
      }
      const pieces = Math.ceil(n / maxLength);
      const target = Math.ceil(n / pieces);
      const segLines = [];
      let start = 0;
      while (start < n) {
        if (n - start <= maxLength && segLines.length >= pieces - 1) {
          segLines.push(chars.slice(start).join(""));
          break;
        }
        let end = Math.min(start + target, n);
        // Look a few characters either side for a natural break.
        for (let d = 0; d <= 4; d += 1) {
          const after = end + d;
          const before = end - d;
          if (after - start <= maxLength && after < n && BREAK_AFTER.has(chars[after - 1]) && !NO_START.has(chars[after])) { end = after; break; }
          if (before > start + 1 && BREAK_AFTER.has(chars[before - 1]) && !NO_START.has(chars[before])) { end = before; break; }
        }
        // Never start the next piece with closing punctuation: let it hang
        // up to two characters past the limit, as CJK typesetting does.
        while (end < n && end - start < maxLength + 2 && NO_START.has(chars[end])) end += 1;
        segLines.push(chars.slice(start, end).join(""));
        start = end;
      }
      lines.push(...segLines);
    }
    return { lines, longest: Math.max(...lines.map((line) => Array.from(line).length)) };
  }

  /**
   * Bilingual text. Modes: "both" pairs each Chinese line with its smaller
   * Japanese original (对照); "cn" / "jp" show one language. Every bound spot
   * registers a draw function and switching redraws all of them in place.
   *
   *   const language = IdolArchive.createLanguage({ storageKey: "ml-profile-lang" });
   *   language.bindPaired(node, cn, jp);   // lines and copy: paired in 对照
   *   language.bindText(node, cn, jp);     // short fields: one language
   *   language.bindSwitch(container);      // buttons with data-lang="both|cn|jp"
   *
   * Paired output is spans with class "t-main" (normal) and "t-sub"
   * (Japanese in 对照). Pages style those classes in their own CSS.
   */
  function createLanguage({ storageKey, defaultLang = "both", jpScale = 0.56 }) {
    const modes = new Set(["both", "cn", "jp"]);
    const drawers = [];
    let lang = defaultLang;
    try {
      const saved = localStorage.getItem(storageKey);
      if (modes.has(saved)) lang = saved;
    } catch {
      /* storage unavailable: use the default */
    }

    const pick = (cn, jp) =>
      lang === "jp" ? clean(jp) || clean(cn) : clean(cn) || clean(jp);

    function register(draw) {
      drawers.push(draw);
      draw();
    }

    function bindText(target, cn, jp) {
      if (!clean(cn) && !clean(jp)) return false;
      register(() => {
        target.textContent = pick(cn, jp);
        target.lang = lang === "jp" && clean(jp) ? "ja" : "zh-CN";
      });
      return true;
    }

    /** Returns the longest line in Chinese-character widths. */
    function drawPaired(target, cn, jp) {
      const cnLines = splitLines(cn);
      const jpLines = splitLines(jp);
      target.replaceChildren();
      target.dataset.mode = lang;
      const line = (text, className, isJa) => {
        const span = el("span", className, text);
        span.lang = isJa ? "ja" : "zh-CN";
        target.append(span);
      };
      const paired =
        lang === "both" && cnLines.length && jpLines.length && clean(cn) !== clean(jp);
      if (!paired) {
        const useJp = lang === "jp" ? jpLines.length > 0 : !cnLines.length;
        const lines = useJp ? jpLines : cnLines;
        lines.forEach((text) => line(text, "t-main", useJp));
        return Math.max(1, ...lines.map(charCount));
      }
      if (cnLines.length === jpLines.length) {
        cnLines.forEach((text, i) => {
          line(text, "t-main", false);
          line(jpLines[i], "t-sub", true);
        });
      } else {
        cnLines.forEach((text) => line(text, "t-main", false));
        jpLines.forEach((text) => line(text, "t-sub", true));
      }
      return Math.max(
        1,
        ...cnLines.map(charCount),
        ...jpLines.map((text) => Math.ceil(charCount(text) * jpScale))
      );
    }

    /**
     * `onLongest(n)` receives the longest line length after every draw; pages
     * with vertical text use it to size the font so no line wraps.
     */
    function bindPaired(target, cn, jp, onLongest) {
      if (!clean(cn) && !clean(jp)) return false;
      register(() => {
        // Draw first: `onLongest?.(drawPaired(…))` would skip the draw itself
        // whenever no callback is given.
        const longest = drawPaired(target, cn, jp);
        if (onLongest) onLongest(longest);
      });
      return true;
    }

    /** A redraw hook for anything else that depends on the language. */
    function bindCustom(draw) {
      register(draw);
    }

    function setLang(next) {
      if (!modes.has(next)) return;
      lang = next;
      try {
        localStorage.setItem(storageKey, lang);
      } catch {
        /* storage unavailable; the switch still works for this visit */
      }
      for (const button of document.querySelectorAll("[data-lang]")) {
        button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
      }
      drawers.forEach((draw) => draw());
    }

    function bindSwitch(container = document) {
      for (const button of container.querySelectorAll("[data-lang]")) {
        button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
        button.addEventListener("click", () => setLang(button.dataset.lang));
      }
    }

    return {
      get lang() {
        return lang;
      },
      pick,
      bindText,
      bindPaired,
      bindCustom,
      bindSwitch,
      setLang,
    };
  }

  /**
   * Lightbox behaviour for a page-owned dialog. The page supplies the nodes
   * (and styles them); this wires opening, closing, arrows, Escape, swipe,
   * scroll locking and focus return.
   *   const box = createLightbox({ root, img, close, prev, next, count });
   *   box.open([{ src, alt }], startIndex, openerButton);
   */
  function createLightbox({ root, img, close, prev, next, count }) {
    let items = [];
    let index = 0;
    let opener = null;

    function show() {
      const item = items[index];
      img.src = item.src;
      img.alt = item.alt || "";
      const many = items.length > 1;
      if (prev) prev.hidden = !many;
      if (next) next.hidden = !many;
      if (count) count.textContent = many ? `${index + 1} / ${items.length}` : "";
    }

    function step(delta) {
      if (items.length < 2) return;
      index = (index + delta + items.length) % items.length;
      show();
    }

    function hide() {
      root.hidden = true;
      img.removeAttribute("src");
      document.documentElement.style.removeProperty("overflow");
      opener?.focus?.();
    }

    close?.addEventListener("click", hide);
    prev?.addEventListener("click", () => step(-1));
    next?.addEventListener("click", () => step(1));
    root.addEventListener("click", (event) => {
      if (event.target === root) hide();
    });
    document.addEventListener("keydown", (event) => {
      if (root.hidden) return;
      if (event.key === "Escape") hide();
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    });
    let startX = 0;
    root.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
    root.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
    }, { passive: true });

    return {
      open(list, start = 0, from = null) {
        items = list.filter((item) => item.src);
        if (!items.length) return;
        index = Math.min(Math.max(start, 0), items.length - 1);
        opener = from;
        show();
        root.hidden = false;
        document.documentElement.style.overflow = "hidden";
        close?.focus();
      },
    };
  }

  /**
   * Drag-to-swipe for carousels (mouse, pen and touch). While dragging,
   * `onDrag(dx)` follows the pointer; on release `onRelease(dx, width)` lets
   * the page decide where to settle. A click that follows a real drag is
   * swallowed so dragging over a card doesn't also open it.
   */
  function attachSwipe(element, { onStart, onDrag, onRelease }) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let active = false;
    let dragged = false;
    let pointerId = null;

    element.style.touchAction = "pan-y";
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      active = true;
      dragged = false;
      dx = 0;
      startX = event.clientX;
      startY = event.clientY;
      pointerId = event.pointerId;
    });
    element.addEventListener("pointermove", (event) => {
      if (!active || event.pointerId !== pointerId) return;
      const moveX = event.clientX - startX;
      if (!dragged) {
        // Only take over horizontal movement; leave vertical scrolling alone.
        if (Math.abs(moveX) < 6 || Math.abs(moveX) < Math.abs(event.clientY - startY)) return;
        dragged = true;
        try {
          element.setPointerCapture(pointerId);
        } catch {
          /* capture is a nicety; dragging works without it */
        }
        element.classList.add("is-dragging");
        onStart?.();
      }
      dx = moveX;
      onDrag?.(dx);
    });
    const finish = (event) => {
      if (!active || (event && event.pointerId !== pointerId)) return;
      active = false;
      element.classList.remove("is-dragging");
      if (dragged) {
        onRelease?.(dx, element.getBoundingClientRect().width);
        window.setTimeout(() => {
          dragged = false;
        }, 0);
      }
    };
    element.addEventListener("pointerup", finish);
    element.addEventListener("pointercancel", finish);
    element.addEventListener("click", (event) => {
      if (dragged) {
        event.preventDefault();
        event.stopPropagation();
        dragged = false;
      }
    }, true);
  }

  /** Archive path prefix (ARCHIVE_PATH_PREFIX), applied to JS-built URLs. */
  function archivePrefix() {
    return document.documentElement?.dataset.archivePrefix || "";
  }

  /** Main IMSWeb home URL injected by server.py (INFO_HOME_URL). */
  function infoHomeUrl() {
    return safeUrl(document.documentElement?.dataset.infoHomeUrl || "") || `${archivePrefix()}/`;
  }

  /** A profile page: /<page>/idol?id=<idol_id>, with the archive prefix. */
  function profileUrl(page, idolId) {
    return `${archivePrefix()}/${page}/idol?id=${encodeURIComponent(idolId)}`;
  }

  /**
   * Reserved hook for the main site. Every page calls this once its idol is
   * shown. It marks <html data-idol-key="<page>:<idol_id>"> and dispatches
   * `idolarchive:profile` on document with:
   *   { key, page, idolId, name, projectCode, catalogId, namecardUrl,
   *     storyUrl }
   * catalogId / namecardUrl stay null / "" until the server is configured
   * (CATALOG_MAP_PATH, NAMECARD_WALL_URL). Nothing on the pages listens yet:
   * a later integration (namecards, story links) can listen and add its own
   * UI without changing the pages. `IdolArchive.profile` holds the last one.
   */
  let currentProfile = null;
  function announce({ page, idolId, name = "", data = {} }) {
    const key = data.key || `${page}:${idolId}`;
    currentProfile = Object.freeze({
      key,
      page,
      idolId,
      name,
      projectCode: data.project_code ?? "",
      catalogId: data.catalog_id ?? null,
      namecardUrl: data.namecard_url || "",
      storyUrl: data.story_url || "",
    });
    document.documentElement.dataset.idolKey = key;
    document.dispatchEvent(new CustomEvent("idolarchive:profile", { detail: currentProfile }));
    return currentProfile;
  }

  /**
   * The registry entry for a key (links and catalog fields), from
   * /api/registry?key=…, for pages whose data is static (876, 961).
   */
  function lookupProfile(key) {
    return requestJson(`/api/registry?key=${encodeURIComponent(key)}`);
  }

  /**
   * Fill a static page's link buttons from the registry, so deploy-time
   * settings (STORY_DETAIL_BASE_URL / INFO_HOME_URL) apply there too. Shows
   * `storyLink` when there is a story page, and adds one more button of the
   * same class after it for each extra story page.
   */
  async function bindRegistryLinks(key, { storyLink, homeLink } = {}) {
    const profile = await lookupProfile(key).catch(() => null);
    if (!profile) return;
    if (homeLink && profile.info_home_url) setOutboundLink(homeLink, profile.info_home_url);
    if (!storyLink) return;
    if (profile.story_url) {
      setOutboundLink(storyLink, profile.story_url);
      storyLink.hidden = false;
    }
    const parent = storyLink.parentNode;
    if (parent) {
      for (const old of parent.querySelectorAll('[data-extra-story-link="1"]')) {
        old.remove();
      }
    }
    let last = storyLink;
    for (const extra of profile.extra_story_links || []) {
      if (!extra?.url) continue;
      const link = el("a", storyLink.className, extra.label || "剧情页");
      link.dataset.extraStoryLink = "1";
      setOutboundLink(link, extra.url);
      last.after(link);
      last = link;
    }
  }

  const VP_PATTERN = /(……+|——+|[～〜ー]+|[，。、：；]|[！？]{1,2}|[「」『』（）【】])/g;
  function normalizeVertical(text) {
    return String(text ?? "")
      .replace(/“/g, "「")
      .replace(/”/g, "」")
      .replace(/‘/g, "『")
      .replace(/’/g, "』")
      .replace(/!/g, "！")
      .replace(/\?/g, "？")
      .replace(/~/g, "～");
  }
  function verticalPunctClass(match) {
    const ch = match[0];
    if (ch === "…" || ch === "—" || ch === "～" || ch === "〜" || ch === "ー") return "vp-sideways";
    if ("，。、：；".includes(ch)) return "vp-punct";
    if (ch === "！" || ch === "？") return match.length > 1 ? "vp-mark vp-mark--pair" : "vp-mark";
    return "vp-bracket";
  }
  function verticalPunctGlyph(match) {
    if (match[0] === "！" || match[0] === "？") {
      return match.replace(/！/g, "!").replace(/？/g, "?");
    }
    return match;
  }
  /** Escape text and wrap vertical CJK punctuation for centered vertical-rl rendering. */
  function formatVerticalHtml(text) {
    return escapeHtml(normalizeVertical(text)).replace(
      VP_PATTERN,
      (match) => `<em class="${verticalPunctClass(match)}">${verticalPunctGlyph(match)}</em>`
    );
  }
  /** Safe DOM renderer for vertical-rl text with centered punctuation (no innerHTML). */
  function renderVerticalText(target, text) {
    const normalized = normalizeVertical(text);
    const frag = document.createDocumentFragment();
    let last = 0;
    VP_PATTERN.lastIndex = 0;
    let m;
    while ((m = VP_PATTERN.exec(normalized)) !== null) {
      if (m.index > last) frag.append(document.createTextNode(normalized.slice(last, m.index)));
      const em = document.createElement("em");
      em.className = verticalPunctClass(m[0]);
      em.textContent = verticalPunctGlyph(m[0]);
      frag.append(em);
      last = m.index + m[0].length;
    }
    if (last < normalized.length) frag.append(document.createTextNode(normalized.slice(last)));
    target.replaceChildren(frag);
    return target;
  }

  window.IdolArchive = Object.freeze({
    attachSwipe,
    clean,
    columnize,
    createLanguage,
    createLightbox,
    el,
    escapeHtml,
    formatVerticalHtml,
    renderVerticalText,
    outboundLinkAttributes,
    imageBounds,
    announce,
    archivePrefix,
    bindRegistryLinks,
    infoHomeUrl,
    lookupProfile,
    get profile() {
      return currentProfile;
    },
    profileUrl,
    isBirthdayToday,
    queryParam,
    renderError,
    requestJson,
    safeUrl,
    setOutboundLink,
    splitLines,
  });
})();
