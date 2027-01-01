const { columnize, createLanguage, escapeHtml, formatVerticalHtml, infoHomeUrl, isBirthdayToday, outboundLinkAttributes, queryParam, requestJson, safeUrl } = window.IdolArchive;

const language = createLanguage({ storageKey: "cg-profile-lang" });
/* Slender top-aligned vertical columns, strictly at most 3 columns (like the
   official Cinderella Girls site). */
function formatVerticalText(text) {
  return formatVerticalHtml(text);
}

function columnBoxes(columns) {
  return columns
    .map((line) => `<span class="catch-col">${formatVerticalText(line)}</span>`)
    .join("");
}

const api = {
  idol: (id) => `/cg/api/idol?id=${encodeURIComponent(id)}`,
};

// Escaped for use inside HTML attributes.
function imagePath(path) {
  return escapeHtml(path || "");
}

// More story-site pages, e.g. the MLTD collaboration card on the 346 page.
function extraStoryButtons(links) {
  if (!Array.isArray(links)) return "";
  return links
    .filter((link) => link && link.url)
    .map((link) => `<a class="idol-detail__btn story" ${outboundLinkAttributes(link.url)}>${escapeHtml(link.label || "剧情页")}</a>`)
    .join("");
}

function profileItem(label, value, lang = "") {
  const langAttr = lang ? ` lang="${lang}"` : "";
  return `<div><dt>${escapeHtml(label)}</dt><dd${langAttr}>${escapeHtml(value || "-")}</dd></div>`;
}

function withSuffix(value, suffix) {
  if (!value) return "";
  return String(value).includes(suffix) ? value : `${value}${suffix}`;
}

function formatAge(value, isJp) {
  if (!value) return "";
  const text = String(value).trim();
  if (/[岁歳]/.test(text)) return text;
  if (/^\d+(?:\.\d+)?$/.test(text)) return `${text}${isJp ? "歳" : "岁"}`;
  return text;
}

function renderProfileGrid(idol) {
  const isJp = language.lang === "jp";
  const pick = (cn, jp) => language.pick(cn, jp);
  const langOf = (jp) => (isJp && String(jp || "").trim() ? "ja" : "zh-CN");
  const rawCv = pick(idol.cv_cn, idol.cv);
  const cvDisplay = !rawCv || rawCv === "-" ? (isJp ? "未公開" : "未公开") : rawCv;
  return [
    profileItem("CV", cvDisplay, langOf(idol.cv)),
    profileItem("身高", withSuffix(pick(idol.height_cn, idol.height), "cm"), langOf(idol.height)),
    profileItem("年龄", formatAge(pick(idol.age_cn, idol.age), isJp), langOf(idol.age)),
    profileItem("体重", withSuffix(pick(idol.weight_cn, idol.weight), "kg"), langOf(idol.weight)),
    profileItem("生日", pick(idol.birthday_cn, idol.birthday), langOf(idol.birthday)),
    profileItem("血型", bloodType(pick(idol.blood_type_cn, idol.blood_type)), langOf(idol.blood_type)),
    profileItem("惯用手", pick(idol.dominant_hand_cn, idol.dominant_hand), langOf(idol.dominant_hand)),
    profileItem("三围", pick(idol.three_sizes_cn, idol.three_sizes), langOf(idol.three_sizes)),
    profileItem("星座", pick(idol.zodiac_cn, idol.zodiac), langOf(idol.zodiac)),
    profileItem("出身地", pick(idol.birthplace_cn, idol.birthplace), langOf(idol.birthplace)),
    profileItem("爱好", pick(idol.hobby_cn, idol.hobby), langOf(idol.hobby)),
  ].join("");
}

function bloodType(value) {
  if (!value) return "";
  return String(value).includes("型") ? value : `${value}型`;
}

function splitText(text) {
  return String(text || "").split(/\s+/).filter(Boolean);
}

const SENTENCE_END = new Set(Array.from("。！？；"));
const CLAUSE_PAUSE = new Set(Array.from("，、：…—"));
const NO_COL_START = new Set(Array.from("，。！？、…—；：,.!?~～」』”）)♪っー"));

function mergeToMaxCols(parts, maxCols = 3) {
  const cols = parts.map((p) => String(p || "").trim()).filter(Boolean);
  while (cols.length > maxCols) {
    let bestIdx = 0;
    let bestLen = Infinity;
    for (let i = 0; i < cols.length - 1; i += 1) {
      const combined = Array.from(cols[i]).length + Array.from(cols[i + 1]).length;
      if (combined < bestLen) {
        bestLen = combined;
        bestIdx = i;
      }
    }
    cols.splice(bestIdx, 2, cols[bestIdx] + cols[bestIdx + 1]);
  }
  return cols;
}

function splitIntoColumns(text, targetCols) {
  const source = String(text || "").trim();
  if (!source) return [];
  const chars = Array.from(source);
  const n = chars.length;
  if (targetCols <= 1 || n <= 16) return [source];

  // Score every candidate break index i (break between chars[i-1] and chars[i]).
  const breakPenalty = (i) => {
    if (NO_COL_START.has(chars[i])) return 1e6;
    // Walk back over closing quotes/brackets to inspect the actual punctuation.
    let p = i - 1;
    while (p > 0 && "」』”）)".includes(chars[p])) p -= 1;
    if (SENTENCE_END.has(chars[p])) return 0;
    if (CLAUSE_PAUSE.has(chars[p])) return 18;
    return 400; // avoid mid-word breaks unless no punctuation exists
  };

  const ideal = n / targetCols;
  const colCost = (len, isLast) => {
    if (len < 4) return 500 + (4 - len) * 200;
    // Allow the final column to be naturally shorter (like the official layout).
    if (isLast && len < ideal) {
      return Math.pow(ideal - len, 2) * 0.25;
    }
    return Math.pow(len - ideal, 2);
  };

  if (targetCols === 2) {
    let bestI = Math.round(n / 2);
    let bestScore = Infinity;
    for (let i = 4; i <= n - 4; i += 1) {
      const score = breakPenalty(i) + colCost(i, false) + colCost(n - i, true);
      if (score < bestScore) {
        bestScore = score;
        bestI = i;
      }
    }
    return [chars.slice(0, bestI).join(""), chars.slice(bestI).join("")];
  }

  // targetCols === 3
  let bestPair = [Math.round(n / 3), Math.round((2 * n) / 3)];
  let bestScore = Infinity;
  for (let i = 4; i <= n - 8; i += 1) {
    const p1 = breakPenalty(i);
    if (p1 >= 1e6) continue;
    const c1 = colCost(i, false);
    for (let j = i + 4; j <= n - 4; j += 1) {
      const p2 = breakPenalty(j);
      if (p2 >= 1e6) continue;
      const score = p1 + p2 + c1 + colCost(j - i, false) + colCost(n - j, true);
      if (score < bestScore) {
        bestScore = score;
        bestPair = [i, j];
      }
    }
  }
  const [a, b] = bestPair;
  return [
    chars.slice(0, a).join(""),
    chars.slice(a, b).join(""),
    chars.slice(b).join(""),
  ];
}

function buildJpColumns(jp) {
  const source = String(jp || "").trim();
  if (!source) return [];
  const raw = splitText(source);
  if (raw.length > 1) return mergeToMaxCols(raw, 3);
  const len = Array.from(source).length;
  const target = len <= 20 ? 1 : len <= 40 ? 2 : 3;
  return splitIntoColumns(source, target);
}

function buildCnColumns(cn, jpColCount) {
  const source = String(cn || "").trim();
  if (!source) return [];
  const newlineLines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (newlineLines.length > 1) return mergeToMaxCols(newlineLines, 3);
  const len = Array.from(source).length;
  let target = len <= 16 ? 1 : len <= 34 ? 2 : 3;
  if (jpColCount >= 1 && jpColCount <= 3 && len > 16) {
    target = Math.min(3, Math.max(target, jpColCount));
    if (len <= 24 && target === 3) target = 2;
  }
  return splitIntoColumns(source, target);
}

function bilingualCatch(jp, cn) {
  const jpCols = buildJpColumns(jp);
  const cnCols = buildCnColumns(cn || jp, jpCols.length);
  const cnDense = Math.max(0, ...cnCols.map((c) => Array.from(c).length)) > 23;
  const jpDense = Math.max(0, ...jpCols.map((c) => Array.from(c).length)) > 25;
  return `
    <div class="catch-cn"${cnDense ? ' data-dense="true"' : ""}>${columnBoxes(cnCols)}</div>
    <div class="catch-jp" lang="ja"${jpDense ? ' data-dense="true"' : ""}>${columnBoxes(jpCols)}</div>
  `;
}

function galleryCard(card, index) {
  const path = typeof card === "string" ? card : card.path;
  const src = imagePath(path);
  const name = (String(path || "").split("/").pop() || "").replace(/\.webp$/, "").replace(/[^\w-]/g, "");
  return `
    <button class="idol-detail__gallery-card card-${name}" type="button" data-preview="${src}" aria-label="放大查看卡图 ${index + 1}">
      <span><img loading="lazy" src="${src}" alt=""></span>
    </button>
  `;
}

/* Small touches: the signature writes itself in, magic dust follows the
   pointer over the arch, cards tilt like glass, and a birthday badge shows
   on the idol's birthday. All decorative; none of it runs with reduced
   motion except the badge. */
function addLittleMagic(idol, displayName) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(pointer: fine)").matches;

  if (isBirthdayToday(idol.birthday_cn || idol.birthday)) {
    const badge = document.querySelector("#birthdayBadge");
    badge.textContent = `今天是${displayName}的生日`;
    badge.hidden = false;
  }

  document.querySelector(".idol-detail__sign")?.classList.add("is-writing");

  // Night sky over the first screen: twinkling stars and a shooting star.
  const sky = document.createElement("div");
  sky.className = "cg-sky";
  sky.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 16; i += 1) {
    const star = document.createElement("i");
    star.style.left = `${(i * 61) % 100}%`;
    star.style.top = `${(i * 37) % 70 + 4}%`;
    star.style.setProperty("--delay", `${((i * 7) % 16) / 4}s`);
    star.style.scale = String(0.5 + ((i * 13) % 10) / 10);
    sky.append(star);
  }
  const shoot = document.createElement("i");
  shoot.className = "cg-shoot";
  shoot.style.left = "78%";
  shoot.style.top = "8%";
  sky.append(shoot);
  document.querySelector(".idol-detail__main")?.prepend(sky);

  const night = document.createElement("div");
  night.className = "cg-night";
  night.setAttribute("aria-hidden", "true");
  document.querySelector(".idol-detail__main")?.prepend(night);

  // The fairy godmother's wand: a tap on the arch bursts into magic.
  const wandArch = document.querySelector(".idol-detail__idol");
  if (!reduce && wandArch) {
    wandArch.classList.add("has-wand");
    wandArch.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      const box = wandArch.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const spawn = (className, extra) => {
        const node = document.createElement("i");
        node.className = className;
        node.style.left = `${x}px`;
        node.style.top = `${y}px`;
        extra?.(node);
        wandArch.append(node);
        node.addEventListener("animationend", () => node.remove(), { once: true });
      };
      spawn("wand-ring");
      const colours = ["#ffffff", "#9fd2f6", "#ffe08a"];
      for (let i = 0; i < 14; i += 1) {
        const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
        const distance = 50 + Math.random() * 70;
        spawn("wand-spark", (node) => {
          node.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
          node.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
          node.style.setProperty("--spark", colours[i % colours.length]);
        });
      }
    });
  }

  if (reduce || !finePointer) return;

  const arch = document.querySelector(".idol-detail__idol");
  let last = 0;
  arch?.addEventListener("pointermove", (event) => {
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    const box = arch.getBoundingClientRect();
    const dust = document.createElement("i");
    dust.className = "magic-dust";
    dust.style.left = `${event.clientX - box.left}px`;
    dust.style.top = `${event.clientY - box.top}px`;
    dust.style.setProperty("--drift", `${(Math.random() - 0.5) * 40}px`);
    arch.append(dust);
    dust.addEventListener("animationend", () => dust.remove(), { once: true });
  });

  for (const card of document.querySelectorAll(".idol-detail__gallery-card")) {
    card.addEventListener("pointermove", (event) => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.style.setProperty("--tilt-x", `${(-y * 8).toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${(x * 10).toFixed(2)}deg`);
      card.style.setProperty("--shine-x", `${((x + 0.5) * 100).toFixed(0)}%`);
    });
    card.addEventListener("pointerleave", () => {
      card.style.removeProperty("--tilt-x");
      card.style.removeProperty("--tilt-y");
    });
  }
}

/* Normalize chibi visual size across different sources (400x400 official SD,
   256x256 CGSS Puchi, tight-cropped BWIKI Petit) so every drawn figure stands
   at 78% of the 1:1 square slot, centered horizontally and aligned at 94%
   baseline, with its clickable hit-area matching the normalized figure. */
function normalizeChibi(button) {
  const img = button?.querySelector("img");
  if (!img) return;
  const apply = () => {
    try {
      const box = window.IdolArchive.imageBounds(img);
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      if (!box) return;
      const fw = Math.max(0.05, box.right - box.left);
      const fh = Math.max(0.05, box.bottom - box.top);
      const aspectHW = nh / nw;
      const TARGET_H = 0.78;
      const MAX_W = 0.84;
      const BASELINE = 0.94;

      const imgW = Math.min(TARGET_H / (aspectHW * fh), MAX_W / fw);
      const imgH = imgW * aspectHW;
      const left = 0.5 - imgW * ((box.left + box.right) / 2);
      const top = BASELINE - imgH * box.bottom;

      const pct = (v) => `${(v * 100).toFixed(2)}%`;
      button.style.setProperty("--sd-w", pct(imgW));
      button.style.setProperty("--sd-h", pct(imgH));
      button.style.setProperty("--sd-l", pct(left));
      button.style.setProperty("--sd-t", pct(top));
      button.classList.add("is-normalized");

      const hitL = Math.max(0, Math.min(0.95, left + imgW * box.left));
      const hitT = Math.max(0, Math.min(0.95, top + imgH * box.top));
      const hitR = Math.max(hitL + 0.05, Math.min(1, left + imgW * box.right));
      const hitB = Math.max(hitT + 0.05, Math.min(1, top + imgH * box.bottom));
      button.style.setProperty("--hit-l", pct(hitL));
      button.style.setProperty("--hit-t", pct(hitT));
      button.style.setProperty("--hit-r", pct(1 - hitR));
      button.style.setProperty("--hit-b", pct(1 - hitB));
      button.classList.add("has-hit-area");
    } catch {
      /* keep fallback contain box */
    }
  };
  if (img.complete && img.naturalWidth) apply();
  else img.addEventListener("load", apply, { once: true });
}

function fitHitArea(button) {
  const img = button?.querySelector("img");
  if (!img) return;
  const apply = () => {
    try {
      const box = window.IdolArchive.imageBounds(img);
      if (!box) return;
      const pct = value => (value * 100).toFixed(1) + "%";
      button.style.setProperty("--hit-l", pct(box.left));
      button.style.setProperty("--hit-t", pct(box.top));
      button.style.setProperty("--hit-r", pct(1 - box.right));
      button.style.setProperty("--hit-b", pct(1 - box.bottom));
      button.classList.add("has-hit-area");
    } catch {
      /* cross-origin image: keep the whole box clickable */
    }
  };
  if (img.complete && img.naturalWidth) apply();
  else img.addEventListener("load", apply, { once: true });
}

async function initDetail() {
  const id = queryParam("id");
  const root = document.querySelector("#detail");
  if (!id) {
    root.innerHTML = `<div class="empty"></div>`;
    window.IdolArchive.renderError(root.firstElementChild, { status: 404 }, { notFoundText: "缺少偶像 ID" });
    return;
  }

  let idol;
  try {
    idol = await requestJson(api.idol(id));
  } catch (error) {
    root.innerHTML = `<div class="empty"></div>`;
    window.IdolArchive.renderError(root.firstElementChild, error, { notFoundText: "没有找到这位偶像" });
    return;
  }
  let rawCards = [];
  if (Array.isArray(idol.image_cards)) {
    rawCards = idol.image_cards;
  } else if (typeof idol.image_cards === "string" && idol.image_cards.trim()) {
    try {
      const parsed = JSON.parse(idol.image_cards);
      if (Array.isArray(parsed)) rawCards = parsed;
    } catch {
      rawCards = [];
    }
  }
  const cards = rawCards.filter((card) => (typeof card === "string" ? card : card?.path));
  const mainImage = idol.image_main || idol.image_thumb || "";
  const fullImage = idol.image_full || idol.image_main || idol.image_thumb || "";
  const displayName = idol.name_cn || idol.name_jpn;
  window.IdolArchive.announce({ page: "cg", idolId: idol.idol_id || id, name: displayName, data: idol });
  const displayAbout = idol.about_cn || idol.about;
  const displayCatch = idol.catch_text_cn || idol.catch_text;
  const jpName = escapeHtml(idol.name_jpn);
  const moegirlUrl = safeUrl(idol.moegirl_url);
  document.title = `${displayName} | Cinderella Girls`;
  root.style.setProperty("--idol-color", idol.theme_color || "#2f8ed8");
  root.innerHTML = `
    <h2 class="common__h2 idol__h2"><span lang="en">IDOL</span></h2>
    <section class="idol-detail__main">
      <div class="idol-detail__left">
        <div class="idol-detail__idol">
          <div class="idol-detail__idol-inner">
            <div class="idol-detail__idol-thumb">
              ${mainImage ? `<img src="${imagePath(mainImage)}" alt="${escapeHtml(displayName)}" decoding="async" fetchpriority="high">` : ""}
              ${fullImage ? `<div class="idol-detail__thumb-buttons">
                <button type="button" data-preview="${imagePath(fullImage)}" aria-label="查看全身立绘">□</button>
              </div>` : ""}
            </div>
          </div>
        </div>
        <div class="idol-detail__catch">${bilingualCatch(idol.catch_text, displayCatch)}</div>
        ${idol.image_sign ? `<div class="idol-detail__sign">
          <img loading="lazy" src="${imagePath(idol.image_sign)}" alt="${jpName}">
        </div>` : ""}
      </div>
      <div class="idol-detail__right">
        <div class="idol-detail__name">
          <span class="idol-detail__furi">${escapeHtml(idol.name_read || "")}</span>
          <span class="birthday-badge" id="birthdayBadge" hidden></span>
          <strong class="idol-detail__name-full">
            <span class="cn" id="nameMain">${escapeHtml(displayName)}</span>
          </strong>
        </div>
        <p class="idol-detail__about">
          <span class="jp" lang="ja">${escapeHtml(idol.about || "")}</span>
          <span class="cn">${escapeHtml(displayAbout || "")}</span>
        </p>
        <div class="idol-detail__buttons">
          <button class="idol-detail__btn" type="button" id="profile-open">个人资料详情</button>
          ${idol.story_url ? `<a class="idol-detail__btn story" ${outboundLinkAttributes(idol.story_url)}>偶像剧情</a>` : ""}
          ${extraStoryButtons(idol.extra_story_links)}
          <a class="idol-detail__btn home" ${outboundLinkAttributes(idol.info_home_url || infoHomeUrl())}>返回资讯站</a>
          <a class="idol-detail__btn x" href="https://wiki.biligame.com/imascg/${encodeURIComponent(displayName)}" target="_blank" rel="noopener noreferrer">BWIKI偶像内容</a>
          ${moegirlUrl ? `<a class="idol-detail__btn moegirl" href="${escapeHtml(moegirlUrl)}" target="_blank" rel="noopener noreferrer">萌娘百科个人页</a>` : ""}
        </div>
      </div>
    </section>
    <section class="idol-detail__gallery">
      ${idol.image_sd ? `<button class="idol-detail__gallery-chibi" type="button" data-preview="${imagePath(idol.image_sd)}" aria-label="放大查看 ${escapeHtml(displayName)} SD 形象">
        <img loading="lazy" src="${imagePath(idol.image_sd)}" alt="${escapeHtml(displayName)} SD 形象">
      </button>` : ""}
      ${cards.map(galleryCard).join("")}
      ${idol.image_3d ? `<button class="idol-detail__gallery-3d" type="button" data-preview="${imagePath(idol.image_3d)}" aria-label="放大查看 ${escapeHtml(displayName)} 3D 形象">
        <img loading="lazy" src="${imagePath(idol.image_3d)}" alt="${escapeHtml(displayName)} 3D 形象">
      </button>` : ""}
    </section>
    <div class="profile-modal" id="profile-modal" hidden>
      <button class="profile-modal__shade" type="button" aria-label="关闭个人资料"></button>
      <div class="profile-modal__panel" role="dialog" aria-modal="true" aria-label="个人资料详情">
        <button class="profile-modal__close" type="button" aria-label="关闭">×</button>
        <dl class="profile-grid" id="profileGrid"></dl>
      </div>
    </div>
    <div class="image-preview" id="image-preview" hidden>
      <button class="image-preview__shade" type="button" aria-label="关闭大图"></button>
      <div class="image-preview__panel" role="dialog" aria-modal="true" aria-label="查看大图">
        <button class="image-preview__close" type="button" aria-label="关闭">×</button>
        <img alt="">
      </div>
    </div>
  `;

  const modal = document.querySelector("#profile-modal");
  const profileOpenBtn = document.querySelector("#profile-open");
  const closeModal = () => {
    modal.hidden = true;
    profileOpenBtn?.focus();
  };
  profileOpenBtn.addEventListener("click", () => {
    modal.hidden = false;
    modal.querySelector(".profile-modal__close")?.focus();
  });
  modal.querySelector(".profile-modal__shade").addEventListener("click", closeModal);
  modal.querySelector(".profile-modal__close").addEventListener("click", closeModal);

  const preview = document.querySelector("#image-preview");
  const previewImg = preview.querySelector("img");
  let previewOpener = null;
  const openPreview = (src, opener = null) => {
    if (!src) return;
    previewOpener = opener;
    previewImg.src = src;
    preview.hidden = false;
    preview.querySelector(".image-preview__close")?.focus();
  };
  const closePreview = () => {
    preview.hidden = true;
    previewImg.removeAttribute("src");
    previewOpener?.focus?.();
  };

  addLittleMagic(idol, displayName);
  normalizeChibi(document.querySelector(".idol-detail__gallery-chibi"));
  fitHitArea(document.querySelector(".idol-detail__gallery-3d"));

  // 对照: hover shows the Japanese line; a tap or keyboard activation toggles it.
  const catchBox = document.querySelector(".idol-detail__catch");
  const toggleCatch = () => {
    if (language.lang !== "both") return;
    catchBox.classList.toggle("show-jp");
  };
  catchBox.addEventListener("click", toggleCatch);
  catchBox.addEventListener("keydown", (event) => {
    if (language.lang !== "both") return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleCatch();
    }
  });

  document.querySelectorAll("[data-preview]").forEach((button) => {
    button.addEventListener("click", () => openPreview(button.dataset.preview, button));
  });
  preview.querySelector(".image-preview__shade").addEventListener("click", closePreview);
  preview.querySelector(".image-preview__close").addEventListener("click", closePreview);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!preview.hidden) closePreview();
    else if (!modal.hidden) closeModal();
  });
  // 对照 / 中 / 日: the layout stays; only which language shows changes.
  const nameMain = document.querySelector("#nameMain");
  const profileGrid = document.querySelector("#profileGrid");
  language.bindCustom(() => {
    document.body.dataset.lang = language.lang;
    const jp = language.lang === "jp" && idol.name_jpn;
    nameMain.textContent = jp ? idol.name_jpn : displayName;
    nameMain.lang = jp ? "ja" : "zh-CN";
    nameMain.style.setProperty("--name-len", [...nameMain.textContent].length);
    profileGrid.innerHTML = renderProfileGrid(idol);
    const interactive = language.lang === "both";
    if (interactive) {
      catchBox.setAttribute("role", "button");
      catchBox.setAttribute("tabindex", "0");
      catchBox.setAttribute("aria-label", "角色台词，点击可切换显示日语原文");
    } else {
      catchBox.removeAttribute("role");
      catchBox.removeAttribute("tabindex");
      catchBox.removeAttribute("aria-label");
      catchBox.classList.remove("show-jp");
    }
  });
  language.bindSwitch();
}

initDetail();
