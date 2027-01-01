/*
 * 961 PRODUCTION / Starlit Season profile page.
 * Data: /idols/961/api/idol?id=…
 * Text is written with textContent only.
 */
const { createLanguage, createLightbox, el, infoHomeUrl, isBirthdayToday, lookupProfile, queryParam, requestJson, safeUrl, setOutboundLink } = window.IdolArchive;

// Under ARCHIVE_PATH_PREFIX the server rewrites HTML/CSS paths, not JS ones.
const prefix = document.documentElement.dataset.archivePrefix || "";
const asset = (path) => {
  if (!path) return "";
  if (prefix && (path === prefix || path.startsWith(`${prefix}/`))) return path;
  return `${prefix}${path}`;
};

const $ = (id) => document.getElementById(id);
const language = createLanguage({ storageKey: "961-profile-lang" });

const lightbox = createLightbox({
  root: $("lightbox"),
  img: $("lightboxImg"),
  close: $("lightboxClose"),
  prev: $("lightboxPrev"),
  next: $("lightboxNext"),
  count: $("lightboxCount"),
});

const AGENCY = {
  961: "961 PRODUCTION",
  starlit: "THE IDOLM@STER STARLIT SEASON",
};

function renderExtraStoryLinks(links) {
  const storyLink = $("storyLink");
  if (!storyLink) return;
  for (const existing of storyLink.parentElement?.querySelectorAll(".is-extra-story") || []) {
    existing.remove();
  }
  let last = storyLink;
  for (const extra of links || []) {
    if (!extra?.url) continue;
    const link = el("a", `${storyLink.className} is-extra-story`, extra.label || "剧情页");
    setOutboundLink(link, extra.url);
    last.after(link);
    last = link;
  }
}

function renderHeadline(id, idol) {
  document.title = `${idol.name.cn} | ${idol.unit}`;
  document.body.style.setProperty("--c", idol.color || "#7a4fd6");
  document.body.dataset.idol = id;
  document.body.dataset.affiliation = idol.affiliation;

  // Only DIAMANT carries the 961 emblem; 心白 (Project Luminous) doesn't.
  if (idol.affiliation !== "961") {
    $("logo961").hidden = true;
  }

  const portrait = $("portrait");
  const markLoaded = () => portrait.classList.add("is-loaded");
  portrait.addEventListener("load", markLoaded, { once: true });
  portrait.addEventListener("error", markLoaded, { once: true });
  portrait.src = asset(`/images/961/${id}/portrait.webp`);
  if (portrait.complete && portrait.naturalWidth) markLoaded();
  portrait.alt = idol.name.cn;
  $("stageRomaji").textContent = (idol.romaji || "").split(" ")[0];

  $("unitName").textContent = idol.unit || "";
  $("unitAgency").textContent = AGENCY[idol.affiliation] || "";
  $("nameRead").textContent = idol.read || "";
  $("nameRomaji").textContent = idol.romaji || "";
  language.bindText($("nameMain"), idol.name.cn, idol.name.jp);
  language.bindText($("cvText"), idol.cv.cn, idol.cv.jp);
  language.bindPaired($("quote"), idol.quote.cn, idol.quote.jp);
  if (idol.intro) {
    $("intro").hidden = false;
    language.bindPaired($("intro"), idol.intro.cn, idol.intro.jp);
  }
  const storyLink = $("storyLink");
  if (idol.story_url) {
    setOutboundLink(storyLink, idol.story_url);
    storyLink.hidden = false;
  } else {
    storyLink.hidden = true;
  }
  if (Array.isArray(idol.extra_story_links)) {
    renderExtraStoryLinks(idol.extra_story_links);
  }
  const moegirlLink = $("moegirlLink");
  const moegirl = safeUrl(idol.moegirl_url);
  if (moegirl) {
    moegirlLink.href = moegirl;
    moegirlLink.hidden = false;
  } else {
    moegirlLink.removeAttribute("href");
    moegirlLink.hidden = true;
  }
  setOutboundLink($("infoHomeLink"), idol.info_home_url || infoHomeUrl());
}

function renderProfile(idol) {
  const items = Array.isArray(idol.profile) ? idol.profile : [];
  $("profile").replaceChildren(
    ...items.map((item) => {
      const label = Array.isArray(item)
        ? item[0]
        : (item.label?.cn || item.label?.jp || "");
      const value = Array.isArray(item) ? item[1] : (item.value || { cn: "", jp: "" });
      const textLen = (value.jp || value.cn || "").length;
      const row = el("div", textLen > 12 || items.length === 1 ? "profile__item is-wide" : "profile__item");
      const dd = el("dd");
      row.append(el("dt", "", label), dd);
      language.bindText(dd, value.cn, value.jp);
      return row;
    }),
  );
}

function renderVisual(idol) {
  const img = $("visualImg");
  const src = asset(idol.visual?.src || "");
  if (!src) {
    $("visual").closest(".chapter").hidden = true;
    return;
  }
  const alt = idol.visual?.cn || idol.visual?.jp || "";
  img.src = src;
  img.alt = alt;
  $("visual").addEventListener("click", () =>
    lightbox.open([{ src, alt }], 0, $("visual")),
  );
}

/* Where she has appeared, as a gold timeline. */
function renderAppearances(idol) {
  $("timeline").replaceChildren(
    ...idol.appearances.map((item) => {
      const li = el("li", "timeline__item");
      const year = el("span", "timeline__year", item.year);
      const body = el("div", "timeline__body");
      const title = el("p", "timeline__title");
      const note = el("p", "timeline__note");
      language.bindText(title, item.title.cn, item.title.jp);
      language.bindText(note, item.note.cn, item.note.jp);
      body.append(title, note);
      li.append(year, body);
      return li;
    }),
  );
}

/* On her birthday, a gold badge under the name. */
function renderBirthday(idol) {
  if (!isBirthdayToday(idol.birthday)) return;
  const badge = $("birthday");
  badge.hidden = false;
  language.bindText(badge, `今天是${idol.name.cn}的生日`, `今日は${idol.name.jp}の誕生日`);
}

/* Number the chapters that are shown: 01, 02, … */
function numberChapters() {
  let n = 0;
  for (const chapter of document.querySelectorAll(".chapter")) {
    if (chapter.hidden) continue;
    n += 1;
    chapter.querySelector(".chapter__title b").textContent = String(n).padStart(2, "0");
  }
}

const id = queryParam("id", "leon");
requestJson(`/961/api/idol?id=${encodeURIComponent(id)}`)
  .then((idol) => {
    const resolvedId = idol.idol_id || id;
    renderHeadline(resolvedId, idol);
    window.IdolArchive.announce({ page: "961", idolId: resolvedId, name: idol.name.cn, data: idol });
    renderProfile(idol);
    renderVisual(idol);
    renderAppearances(idol);
    renderBirthday(idol);
    numberChapters();
    if (!Array.isArray(idol.extra_story_links)) {
      void lookupProfile(`961:${resolvedId}`)
        .then((reg) => {
          if (reg?.extra_story_links?.length) renderExtraStoryLinks(reg.extra_story_links);
        })
        .catch(() => {});
    }
    language.bindSwitch();
    $("status").remove();
    $("page").removeAttribute("aria-busy");
  })
  .catch((error) => {
    $("page").hidden = true;
    $("page").removeAttribute("aria-busy");
    window.IdolArchive.renderError($("status"), error);
  });
