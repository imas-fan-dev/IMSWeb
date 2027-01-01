const { columnize, createLanguage, infoHomeUrl, isBirthdayToday, queryParam, renderVerticalText, requestJson, safeUrl, setOutboundLink } = window.IdolArchive;

const language = createLanguage({ storageKey: "sdm-profile-lang" });

const detail = document.querySelector("#idol-detail");
const errorMessage = document.querySelector("#detail-error");
const toggle = document.querySelector(".view-toggle");
const closeView = document.querySelector(".character-close");
const fullView = document.querySelector(".character-full");

function setText(selector, value) {
  document.querySelector(selector).textContent = value || "";
}

function setImage(selector, src, alt = "") {
  const image = document.querySelector(selector);
  if (src) {
    image.src = src;
    image.hidden = false;
  } else {
    image.removeAttribute("src");
    image.hidden = true;
  }
  image.alt = alt;
}

function normalizeJapanese(value) {
  return (value || "")
    .replace(/<br[^>]*>/gi, "")
    .normalize("NFKC");
}

/* "从律师转行成为偶像！" / "弁護士からアイドルへ！" → ["律师", "偶像"]. SideM's
   idols all changed careers; show it as a small before → after sequence. */
function careerSteps(cn, jp) {
  const zh = String(cn || "").match(/^从(.+?)(?:转行|转入|转职|转型|转为|成为)(.*?)[！!。]*$/);
  const ja = String(jp || "").normalize("NFKC").match(/^(.+?)から(.+?)[へに]?[!！。]*$/);
  const tidy = (text, fallback) => {
    let value = String(text || "").replace(/^[、,，\s]+/, "").replace(/[へに]$/, "").trim();
    // "315事务所成为偶像" → "315事务所"; "成为偶像" → "偶像".
    const become = value.indexOf("成为");
    if (become > 0) value = value.slice(0, become);
    else if (become === 0) value = value.slice(2);
    // "315事务所，成为旗下偶像" leaves "315事务所，": drop the trailing comma.
    return value.replace(/[、,，\s]+$/, "").trim() || fallback;
  };
  return {
    cn: zh ? [zh[1].trim(), tidy(zh[2], "偶像")] : null,
    jp: ja ? [ja[1].trim(), tidy(ja[2], "アイドル")] : null,
  };
}

function renderCareer(steps, lang) {
  const box = document.querySelector("#career-flow");
  const pair = lang === "jp" ? steps.jp || steps.cn : steps.cn || steps.jp;
  box.hidden = !pair;
  if (!pair) return;
  const [from, to] = pair;
  const side = (label, text, className) => {
    const node = document.createElement("div");
    node.className = `cf-side ${className}`;
    const small = document.createElement("small");
    small.textContent = label;
    const value = document.createElement("b");
    value.textContent = text;
    node.append(small, value);
    return node;
  };
  const arrow = document.createElement("span");
  arrow.className = "cf-arrow";
  box.replaceChildren(side("BEFORE", from, "cf-before"), arrow, side("NOW", to, "cf-after"));
  box.lang = lang === "jp" && steps.jp ? "ja" : "zh-CN";
}

/* SideM's three idol types, each with its own colour. */
const IDOL_TYPES = {
  "フィジカル": "physical",
  "インテリ": "intelligent",
  "メンタル": "mental",
};

const SDM_UNIT_LOGOS = {
  "Jupiter": "jupiter", "DRAMATIC STARS": "ds", "Altessimo": "altessimo", "Beit": "beit",
  "W": "w", "FRAME": "frame", "彩": "sai", "High×Joker": "hj", "神速一魂": "shinsoku",
  "Café Parade": "cafe", "もふもふえん": "mofu", "S.E.M": "sem", "THE 虎牙道": "kogado",
  "F-LAGS": "flags", "Legenders": "legenders", "C.FIRST": "first",
};

/* The unit name rides along in the story link (…&idol=DRAMATIC%20STARS). */
function unitFromStoryUrl(url) {
  try {
    return new URL(url, window.location.href).searchParams.get("idol") || "";
  } catch {
    return "";
  }
}

function applyIdol(idol) {
  const displayName = idol.name_cn || idol.name;
  document.title = `${displayName} | SideM 偶像资料`;
  setImage("#name-background", idol.image_name);
  setImage("#character-pc", idol.image_up, displayName);
  const mobileSource = document.querySelector("#character-mobile");
  if (idol.image_mobile) mobileSource.srcset = idol.image_mobile;
  else mobileSource.removeAttribute("srcset");
  // The full-body image only loads when the visitor switches to it.
  const full = document.querySelector("#character-full");
  full.dataset.src = idol.image_full || "";
  full.alt = `${displayName}全身立绘`;
  // Vertical lines: even columns broken after punctuation (no lone characters).
  renderVerticalText(document.querySelector("#catch-copy-cn"), columnize(idol.catchphrase_cn || idol.catchphrase, 18).lines.join("\n"));
  renderVerticalText(document.querySelector("#catch-copy-jp"), columnize(normalizeJapanese(idol.catchphrase), 19).lines.join("\n"));

  setText("#idol-introduction-jp", normalizeJapanese(idol.introduction));
  setText("#idol-introduction-cn", idol.introduction_cn || idol.introduction);
  setText("#idol-reading", idol.name_romaji);

  const steps = careerSteps(idol.introduction_cn, idol.introduction);
  setText("#name-ghost", idol.name_romaji);

  const typeTag = document.querySelector("#idol-type");
  const typeKey = IDOL_TYPES[String(idol.category || idol.idol_type || "").trim()];
  typeTag.hidden = !(idol.category || idol.category_cn);
  if (typeKey) typeTag.dataset.type = typeKey;
  const unit = unitFromStoryUrl(idol.story_url);
  if (isBirthdayToday(idol.birthday_cn || idol.birthday)) {
    const bday = document.querySelector("#idol-bday");
    bday.textContent = `HAPPY BIRTHDAY · 今天是${displayName}的生日`;
    bday.hidden = false;
  }
  const unitTag = document.querySelector("#idol-unit");
  unitTag.hidden = !unit;
  unitTag.querySelector("b").textContent = unit;
  // The unit's official logo (images/sdm/units, from the SideM site).
  const unitSlug = SDM_UNIT_LOGOS[unit];
  if (unitSlug) {
    const logo = document.createElement("img");
    logo.className = "file-tag__logo";
    logo.src = `${document.documentElement.dataset.archivePrefix || ""}/images/sdm/units/${unitSlug}.webp`;
    logo.alt = unit;
    logo.decoding = "async";
    unitTag.querySelector("b").before(logo);
    unitTag.classList.add("has-logo");
  }

  // 对照 / 中 / 日: the layout stays; only which language shows changes.
  const cvEl = document.querySelector("#idol-cv");
  language.bindCustom(() => {
    document.body.dataset.lang = language.lang;
    renderCareer(steps, language.lang);
    typeTag.textContent = language.pick(idol.category_cn, idol.category);
    const jp = language.lang === "jp";
    setText("#idol-name", jp ? idol.name || displayName : displayName);
    cvEl.textContent = language.pick(idol.cv_cn, idol.cv);
    cvEl.lang = jp && idol.cv ? "ja" : "zh-CN";
    for (const [selector, key] of [
      ["#idol-age", "age"],
      ["#idol-blood", "blood_type"],
      ["#idol-birthday", "birthday"],
      ["#idol-zodiac", "zodiac"],
      ["#idol-height", "height"],
      ["#idol-weight", "weight"],
      ["#idol-birthplace", "birthplace"],
      ["#idol-skill", "skill"],
      ["#idol-hobby", "hobby"],
    ]) {
      setText(selector, language.pick(idol[`${key}_cn`], idol[key]));
    }
  });
  language.bindSwitch();

  const moegirlLink = document.querySelector("#moegirl-link");
  const storyLink = document.querySelector("#story-link");
  if (idol.story_url) {
    setOutboundLink(storyLink, idol.story_url);
    storyLink.hidden = false;
  } else {
    storyLink.hidden = true;
  }
  setOutboundLink(document.querySelector("#info-home-link"), idol.info_home_url || infoHomeUrl());
  // 秋月涼 also has a page for his Dearly Stars days at 876 PRODUCTION.
  if (idol.idol_id === "ryo") {
    const era = document.createElement("a");
    era.className = "moegirl-link era-link";
    era.href = window.IdolArchive.profileUrl("876", "ryo");
    era.textContent = "876 时期个人介绍";
    document.querySelector(".detail-actions").append(era);
  }
  const moegirlUrl = safeUrl(idol.moegirl_url);
  if (moegirlUrl) {
    moegirlLink.href = moegirlUrl;
    moegirlLink.hidden = false;
  } else {
    moegirlLink.removeAttribute("href");
    moegirlLink.hidden = true;
  }

}

// Full-body PNGs share a canvas but have different transparent margins.
const fullArt = document.querySelector("#character-full");
fullArt.addEventListener("load", () => {
  try {
    const bounds = window.IdolArchive.imageBounds(fullArt);
    if (!bounds) return;
    const pad = 0.018;
    const left = Math.max(0, bounds.left - pad);
    const top = Math.max(0, bounds.top - pad);
    const width = Math.min(1, bounds.right + pad) - left;
    const height = Math.min(1, bounds.bottom + pad) - top;
    const frame = fullArt.parentElement;
    frame.style.setProperty("--art-ratio", fullArt.naturalWidth * width / (fullArt.naturalHeight * height));
    fullArt.style.width = (100 / width) + "%";
    fullArt.style.left = (-100 * left / width) + "%";
    fullArt.style.top = (-100 * top / height) + "%";
  } catch {
    // A restricted canvas can still display the complete original image.
  }
});
toggle.addEventListener("click", () => {
  const showFull = toggle.getAttribute("aria-pressed") !== "true";
  toggle.setAttribute("aria-pressed", String(showFull));
  toggle.setAttribute(
    "aria-label",
    showFull ? "切换为上半身立绘" : "切换为全身立绘",
  );
  const full = document.querySelector("#character-full");
  if (showFull && full.dataset.src) {
    full.src = full.dataset.src;
    delete full.dataset.src;
  }
  closeView.classList.toggle("is-visible", !showFull);
  fullView.classList.toggle("is-visible", showFull);
});

async function loadIdol() {
  const idolId = queryParam("id", "toma");
  try {
    const idol = await requestJson(`/sdm/api/idol?id=${encodeURIComponent(idolId)}`);
    applyIdol(idol);
    window.IdolArchive.announce({ page: "sdm", idolId: idol.idol_id || idolId, name: idol.name_cn || "", data: idol });
  } catch (error) {
    console.error(error);
    detail.hidden = true;
    errorMessage.hidden = false;
    window.IdolArchive.renderError(errorMessage, error);
  }
}

loadIdol();

// The career change plays out as the card scrolls into view (the old job
// is struck out, the arrow slides in, the new one pops), and the 採用
// seal is stamped onto the résumé when it appears.
(() => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const targets = document.querySelectorAll(".career-card, .profile-box");
  targets.forEach((target) => target.classList.add("will-animate"));
  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-in");
      watcher.unobserve(entry.target);
    }
  }, { threshold: 0.05 });
  targets.forEach((target) => watcher.observe(target));
})();
