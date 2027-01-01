/*
 * 765 PRODUCTION idol page — the producer's cork board for each of the
 * 765 ALLSTARS of the original THE IDOLM@STER games. It does not repeat the
 * Million Live! profile (ages, lines and so on live there, behind the fan
 * letter); the board holds her Offer PJ portrait in front of a sheet of her
 * colour, her name card with her OFA icon, an OFA photo, her loading-screen
 * chibi, the TV anime character sheet and memos with the links.
 * Data: /idols/765/api/idol?id=… — the Million Live! record plus this page's
 * colour, classic member number, and chibi_lines from the API.
 * Text is written with textContent only.
 */
const { createLanguage, createLightbox, infoHomeUrl, isBirthdayToday, queryParam, requestJson, safeUrl, setOutboundLink } = window.IdolArchive;

const $ = (id) => document.getElementById(id);
const language = createLanguage({ storageKey: "765-profile-lang" });
// Under ARCHIVE_PATH_PREFIX the server rewrites HTML/CSS paths, not JS ones.
const prefix = document.documentElement.dataset.archivePrefix || "";
const asset = (path) => {
  if (!path) return "";
  if (prefix && (path === prefix || path.startsWith(`${prefix}/`))) return path;
  return `${prefix}${path}`;
};

function setColour(color) {
  const trimmed = String(color ?? "").trim();
  const safeColor = /^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed : "#e22b30";
  const style = document.body.style;
  style.setProperty("--c", safeColor);
  // Light colours (雪歩, 美希, 亜美・真美) take dark text and a deeper shade.
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(safeColor.slice(i, i + 2), 16) / 255);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
  style.setProperty("--on-c", light ? "#23222b" : "#ffffff");
  style.setProperty("--c-strong", light ? `color-mix(in srgb, ${safeColor} 45%, #3a3a46)` : safeColor);
  document.body.classList.toggle("is-light", light);
  $("colourHex").textContent = safeColor.toUpperCase();
}

function render(id, d) {
  const name = d.name_cn || d.name_jpn || "";
  const number = d.number_765;
  document.title = `${name} | 765 PRODUCTION`;

  const portrait = $("portrait");
  const markLoaded = () => portrait.classList.add("is-loaded");
  portrait.addEventListener("load", markLoaded, { once: true });
  portrait.addEventListener("error", markLoaded, { once: true });
  portrait.src = asset(`/images/765/${id}/portrait.webp`);
  if (portrait.complete && portrait.naturalWidth) markLoaded();
  portrait.alt = name;
  $("icon").src = asset(`/images/765/${id}/icon.webp`);
  $("photo").src = asset(`/images/765/${id}/photo.webp`);
  $("photo").alt = `${name}（THE IDOLM@STER ONE FOR ALL）`;
  $("chibi").style.backgroundImage = `url("${asset(`/images/765/${id}/chibi.webp`)}")`;
  // The envelope: one texture, back on the upper half, front on the lower.
  const letter = asset(`/images/765/${id}/letter.webp`);
  const card = $("letterCard");
  card.style.setProperty("--letter", `url("${letter}")`);
  const probe = new Image();
  probe.addEventListener("load", () => {
    card.style.aspectRatio = `${probe.naturalWidth} / ${probe.naturalHeight / 2}`;
  });
  probe.src = letter;

  const sheet = asset(`/images/765/${id}/anime.webp`);
  const sheetAlt = `${name} · TV 动画角色设定`;
  $("sheet").src = sheet;
  $("sheet").alt = sheetAlt;
  const viewer = createLightbox({ root: $("viewer"), img: $("viewerImg"), close: $("viewerClose") });
  $("sheetButton").addEventListener("click", (event) => viewer.open([{ src: sheet, alt: sheetAlt }], 0, event.currentTarget));

  $("idNo").textContent = `No.${String(number).padStart(2, "0")}`;
  $("posterRomaji").textContent = (d.name_romaji || "").split(" ")[0];
  $("nameRead").textContent = d.name_read || "";
  $("nameRomaji").textContent = d.name_romaji || "";
  language.bindText($("nameMain"), d.name_cn, d.name_jpn);
  language.bindText($("cvText"), d.cv_cn, d.cv);
  if (isBirthdayToday(d.birthday_cn || d.birthday)) {
    $("birthday").hidden = false;
    language.bindText($("birthday"), `今天是${name}的生日`, `今日は${d.name_jpn || name}の誕生日`);
  }

  // The full profile lives on her Million Live! page.
  $("mlLink").href = d.ml_detail_url || window.IdolArchive.profileUrl("ml", id);
  if (d.home_story_url) {
    $("homeStoryLink").hidden = false;
    setOutboundLink($("homeStoryLink"), d.home_story_url);
  }
  if (d.story_url) {
    $("mlStoryLink").hidden = false;
    setOutboundLink($("mlStoryLink"), d.story_url);
  }
  const moegirl = safeUrl(d.moegirl_url);
  if (moegirl) {
    $("moegirlLink").hidden = false;
    $("moegirlLink").href = moegirl;
  }
  setOutboundLink($("infoHomeLink"), d.info_home_url || infoHomeUrl());
}

/* Her chibi: character-specific time-of-day greeting from API chibi_lines,
   and a poke plays her loading-screen gag frames while cycling into her
   playful personal line. */
function normalizeChibiEntry(entry) {
  if (!entry) return null;
  if (typeof entry === "string") {
    const text = entry.trim();
    return text ? ["", text] : null;
  }
  if (Array.isArray(entry)) {
    const cn = String(entry[0] ?? "").trim();
    const jp = String(entry[1] ?? "").trim();
    return cn || jp ? [cn, jp] : null;
  }
  if (typeof entry === "object") {
    const cn = String(entry.cn ?? entry.body_cn ?? "").trim();
    const jp = String(entry.jp ?? entry.body_ja ?? "").trim();
    return cn || jp ? [cn, jp] : null;
  }
  return null;
}

function renderChibi(chibiLines) {
  const chibi = $("chibi");
  const say = $("chibiSay");
  const hour = new Date().getHours();
  const slotIndex =
    hour >= 5 && hour < 11 ? 0
    : hour >= 11 && hour < 17 ? 1
    : hour >= 17 && hour < 22 ? 2
    : 3;
  const fallbackBySlot = [
    ["早上好，制作人！", "おはようございます、プロデューサー！"],
    ["今天也请多关照！", "今日もよろしくお願いします！"],
    ["辛苦了，制作人！", "お疲れ様です、プロデューサー！"],
    ["这么晚还在工作吗？", "こんな時間までお仕事ですか？"],
  ];
  const lines = Array.isArray(chibiLines) ? chibiLines : [];
  const greeting = normalizeChibiEntry(lines[slotIndex]) || fallbackBySlot[slotIndex];
  const pokeLine = normalizeChibiEntry(lines[4]) || greeting;

  let showPoke = false;
  // 对照: Chinese with the Japanese original below when both exist; 中 / 日: one language.
  const syncText = () => {
    const [cn, jp] = showPoke ? pokeLine : greeting;
    const line = (text, className, lang) => {
      const span = document.createElement("span");
      span.className = className;
      span.lang = lang;
      span.textContent = text;
      return span;
    };
    if (cn && jp) {
      if (language.lang === "both") {
        say.replaceChildren(line(cn, "t-main", "zh-CN"), line(jp, "t-sub", "ja"));
      } else {
        say.replaceChildren(language.lang === "jp" ? line(jp, "t-main", "ja") : line(cn, "t-main", "zh-CN"));
      }
    } else if (jp) {
      say.replaceChildren(line(jp, "t-main", "ja"));
    } else {
      say.replaceChildren(line(cn, "t-main", "zh-CN"));
    }
  };
  language.bindCustom(syncText);

  let hideTimer = 0;
  let gagTimer = 0;
  const speak = () => {
    say.classList.add("is-shown");
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => say.classList.remove("is-shown"), 4000);
  };
  chibi.addEventListener("click", () => {
    showPoke = !showPoke;
    syncText();
    chibi.classList.remove("is-gag");
    void chibi.offsetWidth;
    chibi.classList.add("is-gag");
    window.clearTimeout(gagTimer);
    gagTimer = window.setTimeout(() => chibi.classList.remove("is-gag"), 2400);
    speak();
  });
  window.setTimeout(speak, 1200);

  // Mobile/portrait: stay on the hero poster at the top, then dock as a mini companion while scrolling.
  const mobileQuery = window.matchMedia("(max-width: 900px), (max-aspect-ratio: 1/1)");
  let docked = false;
  const syncDocked = () => {
    if (!mobileQuery.matches) {
      if (docked) {
        docked = false;
        chibi.classList.remove("is-docked");
      }
      return;
    }
    const y = window.scrollY || 0;
    const next = docked ? y > 300 : y > 360;
    if (next !== docked) {
      docked = next;
      chibi.classList.toggle("is-docked", docked);
    }
  };
  window.addEventListener("scroll", syncDocked, { passive: true });
  window.addEventListener("resize", syncDocked, { passive: true });
  mobileQuery.addEventListener?.("change", syncDocked);
  syncDocked();
}

/* Copy text: the Clipboard API where allowed (https / localhost), else the
   older select-and-copy, which also works over plain http and in older
   mobile browsers. Resolves to whether it worked. */
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* permission refused: try the fallback */
    }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, text.length);
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}

/* Click the IMAGE COLOR strip to copy her official hex with a soft glow. */
function bindColourCopy() {
  const row = document.querySelector(".colour");
  const hexEl = $("colourHex");
  if (!row || !hexEl) return;
  row.classList.add("is-copyable");
  row.setAttribute("role", "button");
  row.setAttribute("tabindex", "0");
  row.setAttribute("title", "点击复制官方应援色色号");
  let timer = 0;
  const trigger = async () => {
    const hex = hexEl.textContent.trim();
    if (!hex) return;
    const copied = await copyText(hex);
    row.dataset.copied = copied ? `已复制 ${hex}` : `无法自动复制，色号是 ${hex}`;
    row.classList.remove("is-copied");
    void row.offsetWidth;
    row.classList.add("is-copied");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => row.classList.remove("is-copied"), 1800);
  };
  row.addEventListener("click", trigger);
  row.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      trigger();
    }
  });
}

const id = queryParam("id", "haruka");
requestJson(`/765/api/idol?id=${encodeURIComponent(id)}`)
  .then((d) => {
    setColour(d.color_765 || "#e22b30");
    const resolvedId = d.idol_id || id;
    render(resolvedId, d);
    window.IdolArchive.announce({ page: "765", idolId: resolvedId, name: d.name_cn, data: d });
    renderChibi(d.chibi_lines);
    bindColourCopy();
    language.bindSwitch();
    $("loading").remove();
    $("page").removeAttribute("aria-busy");
  })
  .catch((error) => {
    $("page").hidden = true;
    $("page").removeAttribute("aria-busy");
    window.IdolArchive.renderError($("loading"), error);
  });
