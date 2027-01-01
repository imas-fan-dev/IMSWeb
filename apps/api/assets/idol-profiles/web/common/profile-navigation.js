(() => {
  const THEME_KEY = "idol-profile-theme-pref";
  const LEGACY_THEME_KEY = "idol-profile-theme";
  const root = document.documentElement;
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const isFixedDark = /\/961(?:\/|$)/.test(window.location.pathname);

  // 清理旧版两态缓存，确保升级后默认回到「跟随系统」。
  try {
    localStorage.removeItem(LEGACY_THEME_KEY);
  } catch {
    // ignore storage errors
  }

  function ensureColorSchemeMeta(content) {
    let meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "color-scheme";
      document.head?.append(meta);
    }
    meta.content = content;
  }

  function readPreference() {
    if (isFixedDark) return "dark";
    try {
      const value = localStorage.getItem(THEME_KEY);
      return value === "dark" || value === "light" || value === "auto" ? value : "auto";
    } catch {
      return "auto";
    }
  }

  function resolveMode(pref) {
    if (isFixedDark) return "dark";
    if (pref === "dark" || pref === "light") return pref;
    return darkQuery.matches ? "dark" : "light";
  }

  let themeButton = null;

  function renderButton(pref, mode) {
    if (!themeButton) return;
    const labels = {
      auto: { icon: "◐\uFE0E", text: "自动", title: `主题：跟随系统（当前${mode === "dark" ? "黑夜" : "日间"}），点击切日间` },
      light: { icon: "☀\uFE0E", text: "日间", title: "主题：日间模式，点击切黑夜" },
      dark: { icon: "☾\uFE0E", text: "黑夜", title: "主题：黑夜模式，点击切跟随系统" },
    };
    const info = labels[pref] || labels.auto;
    themeButton.dataset.pref = pref;
    themeButton.setAttribute("aria-label", info.title);
    themeButton.title = info.title;
    themeButton.innerHTML = `<span class="profile-theme-toggle__icon" aria-hidden="true">${info.icon}</span><span class="profile-theme-toggle__label">${info.text}</span>`;
  }

  function applyPreference(pref = readPreference()) {
    const normalizedPref = isFixedDark ? "dark" : pref === "dark" || pref === "light" ? pref : "auto";
    const mode = resolveMode(normalizedPref);
    // 白天模式声明 only light，明确告知手机浏览器禁止算法强制反色（避免高光白点变黑）。
    const scheme = mode === "dark" ? "dark" : "only light";
    root.dataset.themePref = normalizedPref;
    root.dataset.theme = mode;
    root.style.colorScheme = scheme;
    ensureColorSchemeMeta(scheme);
    renderButton(normalizedPref, mode);
    window.dispatchEvent(
      new CustomEvent("idol-profile-theme-change", { detail: { pref: normalizedPref, theme: mode } }),
    );
  }

  function setPreference(pref) {
    const normalized = pref === "dark" || pref === "light" ? pref : "auto";
    try {
      if (normalized === "auto") {
        localStorage.removeItem(THEME_KEY);
      } else {
        localStorage.setItem(THEME_KEY, normalized);
      }
    } catch {
      // ignore storage errors
    }
    applyPreference(normalized);
  }

  function cyclePreference() {
    const current = readPreference();
    const next = current === "auto" ? "light" : current === "light" ? "dark" : "auto";
    setPreference(next);
  }

  applyPreference();

  darkQuery.addEventListener?.("change", () => {
    if (readPreference() === "auto") applyPreference("auto");
  });

  window.IdolProfileTheme = {
    get: () => root.dataset.theme || resolveMode(readPreference()),
    getPreference: readPreference,
    set: setPreference,
    cycle: cyclePreference,
    apply: () => applyPreference(),
  };

  // 876 页面自带 #dayNight 房间日夜开关；961 天生暗色黑金主题；其余页面在语言开关里加一个三态主题按钮。
  const hasNativeDayNight = Boolean(document.getElementById("dayNight"));
  if (!isFixedDark && !hasNativeDayNight) {
    themeButton = document.createElement("button");
    themeButton.type = "button";
    themeButton.className = "profile-theme-toggle";
    themeButton.addEventListener("click", cyclePreference);
    document.querySelector(".lang-switch")?.append(themeButton);
    renderButton(readPreference(), root.dataset.theme || resolveMode(readPreference()));
  }

  const language = document.querySelector(".lang-switch");
  const backToTop = document.createElement("button");
  backToTop.type = "button";
  backToTop.className = "profile-back-top";
  backToTop.hidden = true;
  backToTop.setAttribute("aria-label", "回到顶部");
  backToTop.title = "回到顶部";
  backToTop.textContent = "↑";
  document.body.append(backToTop);

  function updateVisibility() {
    backToTop.hidden = window.scrollY <= 64;
  }

  // Tuck the fixed tools away while reading down; see profile-navigation.css.
  let lastY = window.scrollY;
  function updateTools() {
    const y = Math.max(0, window.scrollY);
    if (y > 160 && Math.abs(y - lastY) < 8) return;
    const tucked = y > 160 && y > lastY;
    const atEnd = y + window.innerHeight >= root.scrollHeight - 80;
    root.toggleAttribute("data-tools-tucked", tucked);
    backToTop.toggleAttribute("data-tucked", tucked && !atEnd);
    lastY = y;
  }

  backToTop.addEventListener("click", () => {
    root.removeAttribute("data-tools-tucked");
    language?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  });

  window.addEventListener("scroll", () => {
    updateVisibility();
    updateTools();
  }, { passive: true });
  window.addEventListener("pageshow", async (event) => {
    lastY = window.scrollY;
    root.removeAttribute("data-tools-tucked");
    applyPreference();
    updateVisibility();
    updateTools();
    if (!event.persisted) return;
    try {
      const curLink = document.querySelector('link[rel="stylesheet"][href*="site.css"]');
      const curVer = curLink?.getAttribute("href")?.match(/[?&]v=([^&]+)/)?.[1] || "";
      if (!curVer) return;
      const res = await fetch(window.location.href, { cache: "no-store", headers: { Accept: "text/html" } });
      if (!res.ok) return;
      const html = await res.text();
      const latestVer = html.match(/site\.css\?v=([^"'&\s]+)/)?.[1] || "";
      if (latestVer && latestVer !== curVer) {
        window.location.reload();
      }
    } catch {}
  });
  updateVisibility();
})();
