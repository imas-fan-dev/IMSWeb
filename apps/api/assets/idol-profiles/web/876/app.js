/*
 * 876 PRODUCTION / Dearly Stars profile page.
 * Data: /idols/876/api/idol?id=…
 * The page is a Nintendo DS: it switches on to the title screen, then shows
 * her visual and her (translated) talent profile card; the touch screen and
 * the A / B / X buttons play scenes from the game. Her lines are typed out in
 * the game's message window. Text is written with textContent only.
 */
const { createLanguage, el, isBirthdayToday, queryParam, requestJson, setOutboundLink } = window.IdolArchive;

const $ = (id) => document.getElementById(id);
const language = createLanguage({ storageKey: "876-profile-lang" });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Under ARCHIVE_PATH_PREFIX the server rewrites HTML/CSS paths, not JS ones.
const prefix = document.documentElement.dataset.archivePrefix || "";
const asset = (path) => {
  if (!path) return "";
  if (prefix && (path === prefix || path.startsWith(`${prefix}/`))) return path;
  return `${prefix}${path}`;
};

// Keep strong references to preloaded Image instances so decoded bitmaps stay warm in memory.
const preloadedImages = new Map();

function preloadImage(url) {
  if (!url) return null;
  const cached = preloadedImages.get(url);
  if (cached) return cached;
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  if (typeof img.decode === "function") {
    img.decode().catch(() => {});
  }
  preloadedImages.set(url, img);
  return img;
}

function renderHeadline(id, idol) {
  document.title = `${idol.name.cn} | 876 PRODUCTION`;
  document.body.style.setProperty("--c", idol.color || "#f0508c");
  document.body.dataset.idol = id;

  const portrait = $("portrait");
  const markLoaded = () => portrait.classList.add("is-loaded");
  portrait.addEventListener("load", markLoaded, { once: true });
  portrait.addEventListener("error", markLoaded, { once: true });
  portrait.src = asset(`/images/876/${id}/portrait.webp`);
  if (portrait.complete && portrait.naturalWidth) markLoaded();
  portrait.alt = idol.name.cn;
  $("stageRomaji").textContent = (idol.romaji || "").split(" ")[0];

  $("nameRead").textContent = idol.read || "";
  $("nameRomaji").textContent = idol.romaji || "";
  language.bindText($("nameMain"), idol.name.cn, idol.name.jp);
  language.bindText($("cvText"), idol.cv.cn, idol.cv.jp);
  if (isBirthdayToday(idol.birthday)) {
    $("birthday").hidden = false;
    language.bindText($("birthday"), `今天是${idol.name.cn}的生日`, `今日は${idol.name.jp}の誕生日`);
  }

  const storyLink = $("storyLink");
  if (idol.story_url) {
    setOutboundLink(storyLink, idol.story_url);
    storyLink.hidden = false;
  } else {
    storyLink.hidden = true;
  }
  const blogLink = $("blogLink");
  const blogUrl = idol.blog_url || idol.blog || (id === "eri" ? "https://ds.idolmaster.top/" : "");
  if (blogLink && blogUrl) {
    blogLink.href = blogUrl;
    blogLink.hidden = false;
  } else if (blogLink) {
    blogLink.removeAttribute("href");
    blogLink.hidden = true;
  }
  const moegirlLink = $("moegirlLink");
  if (idol.moegirl_url) {
    moegirlLink.href = idol.moegirl_url;
    moegirlLink.hidden = false;
  } else {
    moegirlLink.hidden = true;
  }
  setOutboundLink($("infoHomeLink"), idol.info_home_url || "/");
}

/* Her room from the game behind the page, by day or by night. */
function renderRoom(id) {
  const room = $("room");
  const button = $("dayNight");
  const set = (night, persist = false) => {
    room.style.backgroundImage = `url("${asset(`/images/876/${id}/${night ? "room-night" : "room"}.webp`)}")`;
    button.setAttribute("aria-pressed", String(night));
    document.body.classList.toggle("is-night", night);
    if (persist && window.IdolProfileTheme) {
      window.IdolProfileTheme.set(night ? "dark" : "light");
    }
  };
  button.addEventListener("click", () => set(button.getAttribute("aria-pressed") !== "true", true));
  const initialNight =
    document.documentElement.dataset.theme === "dark" ||
    (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  set(initialNight, false);
  window.addEventListener("idol-profile-theme-change", (event) => {
    const nextNight = event?.detail?.theme === "dark";
    if (document.body.classList.contains("is-night") !== nextNight) {
      set(nextNight, false);
    }
  });
}

/* The DS. Page 0: visual above, profile card below; pages 1…n: scenes, whose
   two halves fill the two screens. `onInput` hears every button press
   ("up", "down", "left", "right", "a", "b", "x") for the secret code. */
function renderDs(id, idol, onInput, talk) {
  const ds = $("ds");
  const top = $("screenTop");
  const bottom = $("screenBottom");
  const status = $("dsStatus");
  const hinge = $("dsHinge");
  const total = idol.shots;
  let page = 0;
  let on = false;
  let shut = ds.classList.contains("is-shut");

  // Preload initial DS screens immediately so power-on and room switching never flicker.
  preloadImage(asset(idol.top_screen));
  preloadImage(asset(`/images/876/${id}/card-cn.webp`));
  preloadImage(asset(`/images/876/${id}/room.webp`));
  preloadImage(asset(`/images/876/${id}/room-night.webp`));

  let preloaded = false;
  const preload = () => {
    if (preloaded) return;
    preloaded = true;
    for (let n = 1; n <= total; n += 1) {
      preloadImage(asset(`/images/876/${id}/ds-${String(n).padStart(2, "0")}.webp`));
    }
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => preload(), { timeout: 1200 });
  } else {
    window.setTimeout(preload, 500);
  }

  const blink = () => {
    ds.classList.remove("is-press");
    void ds.offsetWidth;
    ds.classList.add("is-press");
  };

  function show(next) {
    page = (next + total + 1) % (total + 1);
    const scene = page > 0;
    top.classList.toggle("is-scene", scene);
    bottom.classList.toggle("is-scene", scene);
    top.classList.toggle("is-visual", !scene);
    bottom.classList.toggle("is-card", !scene);
    if (!scene) {
      top.style.backgroundImage = `url("${asset(idol.top_screen)}")`;
      bottom.style.backgroundImage = `url("${asset(`/images/876/${id}/card-cn.webp`)}")`;
      top.setAttribute("aria-label", `${idol.name.cn} 官方形象`);
      status.textContent = "PROFILE";
    } else {
      const src = `url("${asset(`/images/876/${id}/ds-${String(page).padStart(2, "0")}.webp`)}")`;
      top.style.backgroundImage = src;
      bottom.style.backgroundImage = src;
      top.setAttribute("aria-label", `《Dearly Stars》游戏画面 ${page}`);
      status.textContent = `MEMORY ${String(page).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    }
    blink();
  }

  // Switch-on: dark screens, then the title screen, then her profile.
  function powerOn() {
    if (on) return;
    on = true;
    ds.classList.remove("is-off", "is-title");
    show(0);
  }

  // The lid folds shut over the buttons (screens off, the power light
  // blinking slowly) and opens again — by the hinge, or by touching the
  // closed DS anywhere.
  function setShut(next) {
    shut = next;
    ds.classList.toggle("is-shut", next);
    hinge.setAttribute("aria-pressed", String(next));
    hinge.setAttribute("aria-label", next ? "打开 DS" : "合上 DS");
    if (!next && on) blink();
  }
  hinge.addEventListener("click", (event) => {
    event.stopPropagation();
    setShut(!shut);
  });
  ds.addEventListener("click", (event) => {
    if (!shut) return;
    event.stopPropagation();
    event.preventDefault();
    setShut(false);
  }, true);

  for (const button of ds.querySelectorAll("[data-step]")) {
    button.addEventListener("click", () => {
      onInput(button.dataset.key);
      if (!on) return powerOn();
      preload();
      const step = Number(button.dataset.step);
      show(step === 0 ? 0 : page + step);
    });
  }
  // ↑ / ↓ page through her lines in the message window.
  for (const button of ds.querySelectorAll("[data-dir]")) {
    button.addEventListener("click", () => {
      onInput(button.dataset.dir);
      talk.step(button.dataset.dir === "up" ? -1 : 1);
    });
  }

  // The cross rocks towards whichever arm is pressed.
  const pad = ds.querySelector(".ds__pad");
  let tiltTimer = 0;
  for (const button of pad.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      const dir = button.dataset.dir || button.dataset.key;
      pad.dataset.tilt = dir;
      window.clearTimeout(tiltTimer);
      tiltTimer = window.setTimeout(() => delete pad.dataset.tilt, 160);
    });
  }

  // Y: a random scene from the game (never the one already showing).
  const y = ds.querySelector(".ds__key.is-y");
  y.addEventListener("click", () => {
    onInput("y");
    if (!on) return powerOn();
    preload();
    let next = page;
    while (total > 1 && next === page) next = 1 + Math.floor(Math.random() * total);
    show(next);
  });

  // The upper screen isn't a touch screen on a real DS, but here a click on
  // it moves on too.
  top.addEventListener("click", () => {
    if (!on) return powerOn();
    preload();
    show(page + 1);
  });

  // The touch screen: a ripple where it was touched, then the next scene.
  bottom.addEventListener("click", (event) => {
    if (!on) return powerOn();
    preload();
    if (!reduceMotion && event.clientX) {
      const box = bottom.getBoundingClientRect();
      const ripple = el("i", "touch");
      ripple.style.left = `${event.clientX - box.left}px`;
      ripple.style.top = `${event.clientY - box.top}px`;
      bottom.append(ripple);
      ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
    }
    show(page + 1);
  });

  // The keyboard works the DS too: the arrows (d-pad), A / B / X. The
  // on-screen button is pressed in, then clicked.
  const keys = {
    ArrowLeft: ".ds__dir.is-left", ArrowRight: ".ds__dir.is-right",
    ArrowUp: ".ds__dir.is-up", ArrowDown: ".ds__dir.is-down",
    a: ".ds__key.is-a", b: ".ds__key.is-b", x: ".ds__key.is-x", y: ".ds__key.is-y",
  };
  const desktopStageQuery = window.matchMedia("(min-width: 1100px) and (min-height: 620px) and (min-aspect-ratio: 5/4)");
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const keyName = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const selector = keys[keyName];
    if (!selector) return;
    // On scrollable narrow/mobile layouts, keep ArrowUp/ArrowDown free for page scrolling unless DS has focus.
    if ((keyName === "ArrowUp" || keyName === "ArrowDown") && !desktopStageQuery.matches && !ds.contains(document.activeElement)) {
      return;
    }
    const button = ds.querySelector(selector);
    event.preventDefault();
    button.classList.add("is-pressed");
    window.setTimeout(() => button.classList.remove("is-pressed"), 140);
    button.click();
  });

  // Start shut; the lid opens, the title screen, then her profile.
  if (reduceMotion) {
    setShut(false);
    powerOn();
  } else {
    window.setTimeout(() => setShut(false), 300);
    window.setTimeout(() => !on && ds.classList.replace("is-off", "is-title"), 1000);
    window.setTimeout(powerOn, 3000);
  }
}

/* Secret: ↑↑↓↓←→←→BA (keyboard or the DS's own buttons) dresses her in
   her THE IDOLM@STER Offer art; the code again changes her back. */
function renderSecret(id, idol) {
  const CODE = ["up", "up", "down", "down", "left", "right", "left", "right", "b", "a"];
  const portrait = $("portrait");
  const figure = $("figure");
  const usual = portrait.src;
  const offer = asset(`/images/876/${id}/offer.webp`);
  // Preload & decode the Offer costume art immediately on page entry so the secret swap is instant.
  preloadImage(usual);
  preloadImage(offer);
  const recent = [];
  let dressed = false;
  let swapToken = 0;
  let flashTimer = 0;
  let cleanupTimer = 0;

  function swap() {
    const targetDressed = !dressed;
    const next = targetDressed ? offer : usual;
    const token = ++swapToken;
    window.clearTimeout(flashTimer);
    window.clearTimeout(cleanupTimer);

    const apply = () => {
      if (token !== swapToken) return;
      dressed = targetDressed;
      portrait.src = next;
      portrait.alt = dressed ? `${idol.name.cn}（Offer 立绘）` : idol.name.cn;
      document.body.classList.toggle("is-offer", dressed);
    };

    const runFlash = () => {
      if (token !== swapToken) return;
      if (reduceMotion) {
        apply();
        return;
      }
      figure.classList.remove("is-flash");
      void figure.offsetWidth;
      figure.classList.add("is-flash");
      flashTimer = window.setTimeout(apply, 260);
      cleanupTimer = window.setTimeout(() => {
        if (token === swapToken) figure.classList.remove("is-flash");
      }, 860);
    };

    const img = preloadImage(next);
    if (img && img.complete && img.naturalWidth > 0) {
      runFlash();
      return;
    }
    if (img) {
      img.addEventListener("load", runFlash, { once: true });
      img.addEventListener("error", () => {
        if (token !== swapToken) return;
        figure.classList.remove("is-flash");
        document.body.classList.toggle("is-offer", dressed);
      }, { once: true });
    } else {
      runFlash();
    }
  }

  return (key) => {
    if (!key) return;
    recent.push(key);
    if (recent.length > CODE.length) recent.shift();
    if (recent.join() === CODE.join()) {
      recent.length = 0;
      swap();
    }
  };
}

/* Her lines in the message window: typed out, tap for the next. */
function renderTalk(idol) {
  const lines = [idol.quote, idol.appeal].filter(
    (line, index, all) => all.findIndex((other) => other.jp === line.jp) === index,
  );
  const text = $("msgText");
  const sub = $("msgSub");
  let index = 0;
  let timer = 0;
  let typing = false;
  let full = "";

  language.bindText($("msgName"), idol.name.cn, idol.name.jp);

  function type() {
    const line = lines[index];
    const jp = language.lang === "jp";
    full = (jp ? line.jp : line.cn).replace(/\n/g, "");
    sub.textContent = language.lang === "both" ? line.jp.replace(/\n/g, "") : "";
    sub.lang = "ja";
    text.lang = jp ? "ja" : "zh-CN";
    sub.classList.remove("is-shown");
    window.clearInterval(timer);
    if (reduceMotion) {
      text.textContent = full;
      sub.classList.add("is-shown");
      typing = false;
      return;
    }
    let shown = 0;
    typing = true;
    text.textContent = "";
    timer = window.setInterval(() => {
      shown += 1;
      text.textContent = Array.from(full).slice(0, shown).join("");
      if (shown >= Array.from(full).length) {
        window.clearInterval(timer);
        typing = false;
        sub.classList.add("is-shown");
      }
    }, 45);
  }

  // A tap (or the d-pad's ↓) finishes the line being typed, then moves on;
  // ↑ goes back a line.
  function step(delta) {
    if (typing) {
      window.clearInterval(timer);
      text.textContent = full;
      sub.classList.add("is-shown");
      typing = false;
      return;
    }
    index = (index + delta + lines.length) % lines.length;
    type();
  }

  $("msg").addEventListener("click", () => step(1));
  language.bindCustom(type);
  return { step };
}

/* 秋月涼 only: what came after — his debut as himself at 315 PRODUCTION. */
function renderLater(idol) {
  if (!idol.later) return;
  $("later").hidden = false;
  $("laterImages").replaceChildren(
    ...idol.later.images.map((src) => {
      const img = el("img");
      img.src = asset(src);
      img.alt = "秋月凉（SideM）";
      img.loading = "lazy";
      img.decoding = "async";
      return img;
    }),
  );
  language.bindPaired($("laterQuote"), idol.later.quote.cn, idol.later.quote.jp);
  $("sidemLink").href = window.IdolArchive.profileUrl("sdm", idol.later.sdm_id);
}

const id = queryParam("id", "ai");
requestJson(`/876/api/idol?id=${encodeURIComponent(id)}`)
  .then((idol) => {
    renderHeadline(id, idol);
    window.IdolArchive.announce({ page: "876", idolId: id, name: idol.name.cn, data: idol });
    renderRoom(id);
    const talk = renderTalk(idol);
    renderDs(id, idol, renderSecret(id, idol), talk);
    renderLater(idol);
    language.bindSwitch();
    $("status").remove();
    $("page").removeAttribute("aria-busy");
  })
  .catch((error) => {
    document.querySelector("[aria-busy]")?.removeAttribute("aria-busy");
    window.IdolArchive.renderError($("status"), error);
  });
