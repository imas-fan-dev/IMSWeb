/*
 * Million Live! profile page. Data comes from /ml/api/idol?id=… (unchanged).
 * All text is written with textContent; nothing from the API is parsed as HTML.
 */
const { attachSwipe, clean, createLanguage, el, infoHomeUrl, isBirthdayToday, queryParam, renderVerticalText, requestJson, safeUrl, setOutboundLink, splitLines } = window.IdolArchive;

const ATTRIBUTES = new Set(["Princess", "Fairy", "Angel"]);
const SLIDE_INTERVAL_MS = 5000;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (id) => document.getElementById(id);

// 对照 / 中 / 日 — shared helper in web/common/archive.js.
const language = createLanguage({ storageKey: "ml-profile-lang" });
language.bindSwitch();
const pick = (cn, jp) => language.pick(cn, jp);

/**
 * The line is set vertically, one stored line per column. The font is sized
 * from the longest line so no line ever wraps and strands one character.
 */
function bindSerif(target, cn, jp) {
  const chinese = splitLines(cn);
  const japanese = splitLines(jp);
  if (!chinese.length && !japanese.length) return false;

  const toggle = target.querySelector("button");
  const cnText = target.querySelector('[lang="zh-CN"]');
  const jpText = target.querySelector('[lang="ja"]');
  cnText.replaceChildren(...chinese.map((line) => renderVerticalText(el("span", ""), line)));
  jpText.replaceChildren(...japanese.map((line) => renderVerticalText(el("span", ""), line)));

  const hasTranslation = chinese.length > 0 && japanese.length > 0 && clean(cn) !== clean(jp);
  let hovering = false;
  let showOriginal = false;
  function draw() {
    const preferJapanese = language.lang === "jp" || !chinese.length;
    const showJapanese = japanese.length > 0
      && (preferJapanese || (!toggle.hidden && (hovering || showOriginal)));
    target.dataset.view = showJapanese ? "jp" : "cn";
    toggle.setAttribute("aria-pressed", String(showOriginal));
  }

  target.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    hovering = true;
    draw();
  });
  target.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    hovering = false;
    draw();
  });
  toggle.addEventListener("click", () => {
    showOriginal = !showOriginal;
    draw();
  });
  language.bindCustom(() => {
    showOriginal = false;
    toggle.hidden = language.lang !== "both" || !hasTranslation;
    const preferJapanese = japanese.length > 0 && (language.lang === "jp" || !chinese.length);
    const lines = toggle.hidden ? (preferJapanese ? japanese : chinese) : [...chinese, ...japanese];
    target.style.setProperty("--serif-len", String(Math.max(1, ...lines.map((line) => Array.from(line).length))));
    cnText.hidden = toggle.hidden && preferJapanese;
    jpText.hidden = toggle.hidden && !preferJapanese;
    draw();
  });
  return true;
}

function bloodType(value) {
  const text = String(value || "").trim();
  return /^(A|B|O|AB)$/i.test(text) ? `${text.toUpperCase()}型` : text;
}

function setLink(id, url) {
  const link = $(id);
  const safe = safeUrl(url);
  if (safe) {
    link.href = safe;
    link.hidden = false;
  } else {
    link.removeAttribute("href");
    link.hidden = true;
  }
  return Boolean(safe);
}

function openCurtain() {
  const curtain = $("curtain");
  const main = $("mainImg");
  // Raise the curtain once the idol is on stage (or after 1.5s at most),
  // so the reveal shows her rather than an empty stage.
  const raise = () => {
    if (curtain.classList.contains("is-open")) return;
    curtain.classList.add("is-open");
    document.body.classList.add("curtain-up");
    // Remove the overlay after the animation so it never covers the page.
    setTimeout(() => curtain.remove(), reduceMotion ? 0 : 1800);
  };
  if (main.complete && main.naturalWidth) {
    raise();
    return;
  }
  main.addEventListener("load", raise, { once: true });
  main.addEventListener("error", raise, { once: true });
  setTimeout(raise, 1500);
}

// ---------------------------------------------------------------------
// Lightbox
// ---------------------------------------------------------------------

const lightbox = (() => {
  const box = $("lightbox");
  const img = $("lightboxImg");
  const count = $("lightboxCount");
  let items = [];
  let index = 0;
  let opener = null;

  function show() {
    img.src = items[index].src;
    img.alt = items[index].alt;
    const many = items.length > 1;
    $("lightboxPrev").hidden = $("lightboxNext").hidden = !many;
    count.textContent = many ? `${index + 1} / ${items.length}` : "";
  }

  function step(delta) {
    if (items.length < 2) return;
    index = (index + delta + items.length) % items.length;
    show();
  }

  function close() {
    box.hidden = true;
    img.removeAttribute("src");
    document.documentElement.classList.remove("is-locked");
    opener?.focus();
  }

  $("lightboxClose").addEventListener("click", close);
  $("lightboxPrev").addEventListener("click", () => step(-1));
  $("lightboxNext").addEventListener("click", () => step(1));
  box.addEventListener("click", (event) => {
    if (event.target === box) close();
  });
  document.addEventListener("keydown", (event) => {
    if (box.hidden) return;
    if (event.key === "Escape") close();
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  });
  let startX = 0;
  box.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  return {
    open(list, start, from) {
      items = list;
      index = start;
      opener = from;
      show();
      box.hidden = false;
      document.documentElement.classList.add("is-locked");
      $("lightboxClose").focus();
    },
  };
})();

// ---------------------------------------------------------------------
// Stage screen (card slider)
// ---------------------------------------------------------------------

/** Stop the browser's native image drag so pointer dragging can swipe. */
function blockNativeDrag(root) {
  root.addEventListener("dragstart", (event) => event.preventDefault());
}

function renderGallery(cards, name) {
  if (!cards.length) return;
  $("gallery").hidden = false;
  const track = $("screenTrack");
  const dots = $("screenDots");
  const items = cards.map((src, i) => ({ src, alt: `${name} 卡面 ${i + 1}` }));
  let current = 0;

  const dotButtons = items.map((item, i) => {
    const slide = el("button", "screen__slide");
    slide.type = "button";
    slide.setAttribute("aria-label", `放大 ${item.alt}`);
    const img = el("img");
    img.alt = "";
    img.decoding = "async";
    img.width = 1000;
    img.height = 563;
    // Only the first card loads up front; the rest load when they come near.
    if (i > 0) img.loading = "lazy";
    img.src = item.src;
    slide.append(img);
    slide.addEventListener("click", () => lightbox.open(items, i, slide));
    track.append(slide);

    const dot = el("button", "screen__dot");
    dot.type = "button";
    dot.setAttribute("aria-label", `第 ${i + 1} 张卡面`);
    dot.addEventListener("click", () => go(i));
    dots.append(dot);
    return dot;
  });

  function go(n) {
    current = (n + items.length) % items.length;
    track.style.transform = `translateX(-${current * 100}%)`;
    dotButtons.forEach((dot, i) => dot.setAttribute("aria-current", String(i === current)));
  }
  go(0);

  const many = items.length > 1;
  $("screenPrev").hidden = $("screenNext").hidden = !many;
  $("screenPrev").addEventListener("click", () => go(current - 1));
  $("screenNext").addEventListener("click", () => go(current + 1));
  if (!many) {
    dots.hidden = true;
    return;
  }

  // Drag with the mouse or a finger: the strip follows the pointer, then
  // settles on the nearest card (a quarter-width drag is enough to move on).
  const viewport = track.parentElement;
  blockNativeDrag(track);
  attachSwipe(viewport, {
    onStart: () => { track.style.transition = "none"; },
    onDrag: (dx) => {
      track.style.transform = `translateX(calc(-${current * 100}% + ${dx}px))`;
    },
    onRelease: (dx, width) => {
      track.style.transition = "";
      if (Math.abs(dx) > width * 0.22) go(current + (dx < 0 ? 1 : -1));
      else go(current);
    },
  });

  // Auto-advance only while the screen is visible, the tab is in front and
  // the pointer is not over it; this also avoids loading cards nobody sees.
  if (reduceMotion) return;
  let visible = false;
  let hovering = false;
  let timer = 0;
  const sync = () => {
    clearInterval(timer);
    if (visible && !hovering && !document.hidden) {
      timer = setInterval(() => go(current + 1), SLIDE_INTERVAL_MS);
    }
  };
  const screen = viewport.parentElement;
  screen.addEventListener("mouseenter", () => { hovering = true; sync(); });
  screen.addEventListener("mouseleave", () => { hovering = false; sync(); });
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { threshold: 0.4 }).observe(screen);
}

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------

function render(d) {
  const name = d.name_cn || d.name_jpn || "";
  document.title = `${name} ｜ 百万现场 剧场时光`;
  if (ATTRIBUTES.has(d.attribute)) {
    document.body.dataset.attr = d.attribute;
    const badge = $("attrBadge");
    badge.textContent = d.attribute;
    badge.hidden = false;
  }

  const main = $("mainImg");
  main.addEventListener("load", () => main.classList.add("is-loaded"), { once: true });
  main.alt = name;
  // Full-body portrait (full.webp, saved beside main.png from the official
  // site's main_pc art). main.png is cut at the knees and sides, so it is
  // only the fallback, shown with the cropped-art treatment.
  // image_main may be main.png or its WebP copy main.png.webp (see tools/build-webp.py).
  const fullSrc = (d.image_main || "").replace(/main\.(?:png(?:\.webp)?|webp)(\?.*)?$/, "full.webp");
  if (fullSrc && fullSrc !== d.image_main) {
    main.addEventListener("error", (event) => {
      main.classList.add("is-cropped");
      if (d.image_main) {
        event.stopImmediatePropagation();
        main.src = d.image_main;
      }
    }, { once: true });
    main.src = fullSrc;
    // 特写 ⇄ 全身: the full art opens as a large close-up; the button
    // zooms out to the whole figure and back.
    const toggle = $("viewToggle");
    main.addEventListener("load", () => {
      if (main.classList.contains("is-cropped")) return;
      toggle.hidden = false;
    }, { once: true });
    toggle.addEventListener("click", () => {
      const full = toggle.getAttribute("aria-pressed") !== "true";
      toggle.setAttribute("aria-pressed", String(full));
      toggle.textContent = full ? "特写" : "全身";
      document.querySelector(".stage__left").classList.toggle("is-full", full);
    });
  } else {
    main.classList.add("is-cropped");
    main.src = d.image_main || "";
  }
  if (main.complete && main.naturalWidth) main.classList.add("is-loaded");

  $("serifText").hidden = !bindSerif($("serifText"), d.serif_cn, d.serif);
  $("copyText").hidden = !language.bindPaired($("copyText"), d.copytext_cn, d.copytext);
  $("nameRead").textContent = d.name_read || "";
  language.bindText($("nameMain"), d.name_cn, d.name_jpn);
  $("nameRomaji").textContent = d.name_romaji || "";
  const birthday = d.birthday || (d.profile || []).find((item) => item.key === "生日")?.val;
  if (isBirthdayToday(birthday)) {
    const badge = $("birthdayBadge");
    language.bindText(badge, `今天是${name}的生日`, `今日は${d.name_jpn || name}の誕生日`);
    badge.hidden = false;
  }
  $("idolNumber").textContent = d.idol_number ? String(d.idol_number).padStart(2, "0") : "--";
  const cvSpan = $("cvText").querySelector("span");
  $("cvText").hidden = !language.bindText(cvSpan, d.cv_cn, d.cv);

  const grid = $("profileGrid");
  const drawProfile = () =>
    grid.replaceChildren(
      ...(d.profile || []).map((item) => {
        const row = el("div", "pf-item");
        let value = pick(item.val_cn, item.val);
        if (item.key === "血型") value = bloodType(value);
        const dd = el("dd", "", value);
        dd.lang = language.lang === "jp" && clean(item.val) ? "ja" : "zh-CN";
        row.append(el("dt", "", item.key), dd);
        return row;
      })
    );
  language.bindCustom(drawProfile);

  if (d.home_story_url) {
    $("storyLink").textContent = "百万剧情";
    $("homeStoryLink").hidden = false;
    setOutboundLink($("homeStoryLink"), d.home_story_url);
  }
  $("storyLink").hidden = !d.story_url;
  setOutboundLink($("storyLink"), d.story_url || "");
  setLink("moegirlLink", d.moegirl_url);
  setOutboundLink($("infoHomeLink"), d.info_home_url || infoHomeUrl());

  // The 765 ALLSTARS also have a 765 本家 page (the server says which).
  if (d.home_profile_url) {
    $("homeProfileLink").href = d.home_profile_url;
    $("homeProfileLink").hidden = false;
  }

  renderGallery(d.image_cards || [], name);
  bindTheaterTouches(d);
}

/* Clicking the Princess / Fairy / Angel badge releases delicate Papillon butterflies. */
function bindTheaterTouches(d) {
  const ticket = document.querySelector(".ticket");
  const badge = $("attrBadge");
  if (!ticket || !badge) return;

  const idolColor = /^#[0-9a-f]{6}$/i.test(String(d.color || "").trim()) ? d.color.trim() : "";
  if (idolColor) {
    document.body.style.setProperty("--idol-color", idolColor);
    document.querySelector(".ticket .name")?.classList.add("has-colour");
  }

  const spawnButterflies = (count = 3) => {
    if (reduceMotion) return;
    const colors = [idolColor || "var(--attr)", "#f3d48f", "var(--attr)"];
    for (let i = 0; i < count; i += 1) {
      const bf = document.createElement("span");
      bf.className = "ml-papillon";
      bf.setAttribute("aria-hidden", "true");
      bf.style.left = `${48 + (i - 1) * 18 + (Math.random() - 0.5) * 8}%`;
      bf.style.top = `${20 + Math.random() * 28}%`;
      bf.style.color = colors[i % colors.length];
      bf.style.setProperty("--bf-dx", `${(i - 1) * 56 + (Math.random() - 0.5) * 30}px`);
      bf.style.setProperty("--bf-dy", `${-75 - Math.random() * 55}px`);
      bf.style.setProperty("--bf-delay", `${i * 0.14}s`);
      bf.innerHTML = `<svg viewBox="0 0 36 28"><path d="M18 14 C13 4, 2 2, 2 10 C2 16, 10 17, 15 16 C9 18, 5 24, 11 26 C15 27, 17 21, 18 17 C19 21, 21 27, 25 26 C31 24, 27 18, 21 16 C26 17, 34 16, 34 10 C34 2, 23 4, 18 14 Z" fill="currentColor"/></svg>`;
      ticket.append(bf);
      bf.addEventListener("animationend", () => bf.remove(), { once: true });
    }
  };

  badge.classList.add("is-interactive");
  badge.setAttribute("role", "button");
  badge.setAttribute("tabindex", "0");
  badge.setAttribute("title", "点击唤醒剧场蝴蝶");
  const flutter = () => spawnButterflies(3);
  badge.addEventListener("click", flutter);
  badge.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      flutter();
    }
  });
}

// The stage starts beneath the marquee at the top of the page, then glides up
// to sit near the top of the viewport as the user scrolls so no empty velvet
// band opens above the portrait.
const STAGE_STICKY_TOP = 32;
let stageTop = 205;
let lastVisTop = -1;
let scrollRaf = 0;

function syncStageScroll() {
  scrollRaf = 0;
  const visTop = Math.max(STAGE_STICKY_TOP, Math.round(stageTop - window.scrollY));
  if (visTop !== lastVisTop) {
    lastVisTop = visTop;
    document.documentElement.style.setProperty("--stage-vis-top", `${visTop}px`);
  }
}

function measureStage() {
  const stage = document.querySelector(".stage__left");
  if (!stage) return;
  stageTop = Math.round(stage.parentElement.getBoundingClientRect().top + window.scrollY
    + parseFloat(getComputedStyle(stage.parentElement).paddingTop || "0"));
  document.documentElement.style.setProperty("--stage-top", `${stageTop}px`);
  document.documentElement.style.setProperty("--stage-sticky-top", `${STAGE_STICKY_TOP}px`);
  lastVisTop = -1;
  syncStageScroll();
}

measureStage();
window.addEventListener("scroll", () => {
  if (!scrollRaf) scrollRaf = requestAnimationFrame(syncStageScroll);
}, { passive: true });
window.addEventListener("resize", measureStage, { passive: true });
// The header (logo, drape, sign) can grow once its images arrive.
window.addEventListener("load", measureStage, { once: true });



const requestedId = queryParam("id", "haruka");
requestJson(`/ml/api/idol?id=${encodeURIComponent(requestedId)}`)
  .then((data) => {
    render(data);
    window.IdolArchive.announce({ page: "ml", idolId: data.idol_id || requestedId, name: data.name_cn, data });
    measureStage();
    openCurtain();
  })
  .catch((error) => {
    const curtain = $("curtain");
    curtain.classList.add("is-error");
    curtain.removeAttribute("aria-hidden");
    const stage = $("stage");
    if (stage) stage.hidden = true;
    window.IdolArchive.renderError($("curtainStatus"), error);
  });
