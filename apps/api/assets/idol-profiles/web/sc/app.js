const { attachSwipe, columnize, createLanguage, createLightbox, escapeHtml, formatVerticalHtml, infoHomeUrl, isBirthdayToday, outboundLinkAttributes, queryParam, requestJson, safeUrl } = window.IdolArchive;

const language = createLanguage({ storageKey: "sc-profile-lang" });
/* Vertical lines: even columns broken after punctuation, so no column is
   left holding a lone character; --rows sizes the box. */
function columnBox(className, text, maxRows, lang = "") {
  const { lines, longest } = columnize(text, maxRows);
  return `<span class="${className}"${lang ? ` lang="${lang}"` : ""} style="--rows:${longest}">${lines.map(formatVerticalHtml).join("\n")}</span>`;
}

const profileRoot = document.querySelector("#idol-profile");

function nameParts(value = "") {
  const parts = String(value).trim().split(/\s+/);
  return {
    family: parts.shift() || "",
    given: parts.join(" "),
  };
}

function profileItem(label, value) {
  if (!value) return "";
  return `
    <li class="official-profile__item">
      <span class="official-profile__label">${escapeHtml(label)}</span>
      <i aria-hidden="true"></i>
      <strong>${escapeHtml(value)}</strong>
    </li>`;
}

function profileList(idol) {
  return [
    ["年龄", "age"],
    ["身高", "height"],
    ["体重", "weight"],
    ["出生地", "birthplace"],
    ["生日", "birthday"],
    ["星座", "zodiac"],
    ["血型", "blood_type"],
  ]
    .map(([label, key]) => profileItem(label, language.pick(idol[`${key}_cn`], idol[key])))
    .join("");
}

function galleryItems(items, displayName) {
  return items
    .map(
      (item, index) => `
        <button class="official-gallery__slide${index === 0 ? " is-active" : ""}" type="button" data-gallery-slide data-preview="${escapeHtml(item.path)}" aria-label="预览${escapeHtml(displayName)}"${index === 0 ? "" : ` aria-hidden="true" tabindex="-1"`}>
          <span class="official-gallery__image">
            <img src="${escapeHtml(item.path)}" alt="${escapeHtml(displayName)}" loading="lazy">
          </span>
        </button>`,
    )
    .join("");
}

function officialMainImages(idol) {
  const pcItems = Array.isArray(idol.official_main_pc_images)
    ? idol.official_main_pc_images.filter((item) => item?.path)
    : [];
  const mobileItems = Array.isArray(idol.official_main_images)
    ? idol.official_main_images.filter((item) => item?.path)
    : [];

  if (!pcItems.length) {
    return mobileItems.map((item) => ({
      ...item,
      mobilePath: item.path,
    }));
  }

  return pcItems.map((item, index) => ({
    ...item,
    mobilePath: mobileItems[index]?.path || item.path,
  }));
}

function imageList(items, className, defaultIndex, altText = "") {
  return items
    .map(
      (item, index) => {
        // Only the outfit on screen is requested; the others carry data-*
        // attributes and load when VISUAL CHANGE picks them.
        const now = index === defaultIndex;
        const src = `${now ? "src" : "data-src"}="${escapeHtml(item.path)}"`;
        const image = item.mobilePath
          ? `<picture>
              <source media="(max-width: 820px)" ${now ? "srcset" : "data-srcset"}="${escapeHtml(item.mobilePath)}">
              <img ${src} alt="${escapeHtml(altText)}" decoding="async"${now ? ' fetchpriority="high"' : ""}>
            </picture>`
          : `<img ${src} alt="${escapeHtml(altText)}" decoding="async">`;
        return `
        <li class="${className}__item${index === defaultIndex ? " is-current" : ""}" data-visual-item>
          ${image}
        </li>`;
      },
    )
    .join("");
}

/* Units (283 Production). Logos, slogans and stage backdrops are the
   official site's, saved under /images/sc/units. */
const SC_UNITS = {
  illuminationstars: { name: "illumination STARS", idols: ["mano", "hiori", "meguru"] },
  lantica: { name: "L'Antica", idols: ["kogane", "mamimi", "sakuya", "yuika", "kiriko"] },
  hokagoclimaxgirls: { name: "放課後クライマックスガールズ", idols: ["kaho", "chiyoko", "juri", "rinze", "natsuha"] },
  alstroemeria: { name: "ALSTROEMERIA", idols: ["amana", "tenka", "chiyuki"] },
  straylight: { name: "Straylight", idols: ["fuyuko", "asahi", "mei"] },
  noctchill: { name: "noctchill", idols: ["toru", "madoka", "koito", "hinana"] },
  shhis: { name: "SHHis", idols: ["nichika", "mikoto"] },
  cometik: { name: "CoMETIK", idols: ["luca", "hana", "haruki"] },
};

function unitOf(idolId) {
  for (const [key, unit] of Object.entries(SC_UNITS)) {
    if (unit.idols.includes(idolId)) return { key, ...unit };
  }
  return null;
}

function renderProfile(idol) {
  const displayName = idol.name_cn || idol.name;
  const displayCast = idol.cv_cn || idol.cv;
  const jpName = nameParts(idol.name_jp || idol.name);
  const cnName = nameParts(displayName);
  const mainImages = officialMainImages(idol);
  const bgImages = Array.isArray(idol.official_bg_images)
    ? idol.official_bg_images.filter((item) => item.path)
    : [];
  const defaultVisual = 0;
  const unit = unitOf(idol.idol_id);
  const unitBase = unit ? `${document.documentElement.dataset.archivePrefix || ""}/images/sc/units/${unit.key}` : "";
  const cards = Array.isArray(idol.official_cards)
    ? idol.official_cards.filter((item) => item.path)
    : [];
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(idol.idol_color || "").trim())
    ? String(idol.idol_color).trim()
    : "#2b9ac8";
  const moegirlUrl = safeUrl(idol.moegirl_url);
  document.title = `${displayName} | SHINY COLORS`;
  document.documentElement.style.setProperty("--idol-color", safeColor);

  profileRoot.innerHTML = `
    <article class="official-idol-detail" style="--unit-color:${escapeHtml(safeColor)}">
      <section class="official-hero">
        <div class="official-sky" aria-hidden="true">
          <span class="official-sky__feather official-sky__feather--a"></span>
          <span class="official-sky__feather official-sky__feather--b"></span>
          <span class="sky-cloud sky-cloud--a"></span>
          <span class="sky-cloud sky-cloud--b"></span>
          <span class="sky-cloud sky-cloud--c"></span>
          <span class="sky-beam"></span>
        </div>
        <div class="sky-glitter" aria-hidden="true">${"<i></i>".repeat(16)}</div>
        <div class="sc-prism" aria-hidden="true">
          <span class="sc-prism__band"></span>
          <span class="sc-prism__flare sc-prism__flare--a"></span>
          <span class="sc-prism__flare sc-prism__flare--b"></span>
          <span class="sc-prism__flare sc-prism__flare--c"></span>
        </div>

        <div class="official-title">
          <h1>IDOL</h1>
          <p>アイドル</p>
        </div>

        <div class="official-hero__image">
          <div class="official-serif" id="serif">
            ${columnBox("serif-cn", idol.catchphrase_cn || idol.catchphrase, 15)}
            ${idol.catchphrase && idol.catchphrase !== (idol.catchphrase_cn || idol.catchphrase) ? columnBox("serif-jp", idol.catchphrase, 18, "ja") : ""}
          </div>
          ${mainImages.length > 1 ? `
          <button class="official-visual-change" type="button" data-visual-change aria-label="切换立绘">
            <span>VISUAL<br>CHANGE<small data-visual-counter style="display:block;font-size:10px;opacity:.8;margin-top:2px">${defaultVisual + 1}/${mainImages.length}</small></span>
          </button>
          ` : ""}
          ${idol.official_sign_image ? `
            <p class="official-sign">
              <img src="${escapeHtml(idol.official_sign_image)}" alt="${escapeHtml(idol.name_read || idol.name_jp || displayName)}">
            </p>
          ` : ""}
          <ul class="official-main-list" data-visual-list>
            ${imageList(mainImages, "official-main-list", defaultVisual, displayName)}
          </ul>
          <ul class="official-bg-list" aria-hidden="true">
            ${imageList(bgImages, "official-bg-list", defaultVisual)}
          </ul>
        </div>

        <div class="official-profile">
          ${bgImages[defaultVisual]?.path ? `<img class="official-profile__ghost" src="${escapeHtml(bgImages[defaultVisual].path)}" alt="" aria-hidden="true">` : ""}
          ${unit ? `
            <div class="sc-unit">
              <img class="sc-unit__logo" src="${unitBase}-logo.webp" alt="${escapeHtml(unit.name)}" decoding="async">
              <img class="sc-unit__copy" src="${unitBase}-copy.webp" alt="" aria-hidden="true" decoding="async">
            </div>
          ` : ""}
          <div class="official-name">
            <p class="official-name__jp" lang="ja">
              <span>${escapeHtml(jpName.family)}</span>
              <span>${escapeHtml(jpName.given)}</span>
            </p>
            <h2 id="nameMain">
              <span>${escapeHtml(cnName.family)}</span>
              <span>${escapeHtml(cnName.given)}</span>
            </h2>
            ${isBirthdayToday(idol.birthday_cn || idol.birthday) ? `<p class="sc-birthday">今天是${escapeHtml(displayName)}的生日</p>` : ""}
          </div>
          <div class="official-cv">
            <span>CV</span>
            <strong id="cvText">${escapeHtml(displayCast)}</strong>
          </div>
          <p class="official-summary">
            <span class="summary-jp" lang="ja">${escapeHtml(idol.introduction)}</span>
            <span class="summary-cn">${escapeHtml(idol.introduction_cn || idol.introduction)}</span>
          </p>
          <ul class="official-profile__list" id="profileList"></ul>
          <div class="official-links">
            ${idol.story_url ? `<a class="official-link" ${outboundLinkAttributes(idol.story_url)}>偶像剧情</a>` : ""}
            <a class="official-link" ${outboundLinkAttributes(idol.info_home_url || infoHomeUrl())}>返回资讯站</a>
            ${moegirlUrl ? `
              <a class="official-link" href="${escapeHtml(moegirlUrl)}" target="_blank" rel="noopener noreferrer">
                萌娘百科个人页
              </a>
            ` : ""}
          </div>
        </div>
      </section>

      <section class="official-gallery${unit ? " has-unit-stage" : ""}" aria-label="${escapeHtml(displayName)} gallery"${unit ? ` style="--unit-stage:url('${unitBase}-stage.webp')"` : ""}>
        <div class="sc-ribbon" aria-hidden="true"><p>${`<span>SHINY COLORS</span><b>✦</b><span>${escapeHtml(idol.name_jp || idol.name || "")}</span><b>✦</b>${unit ? `<span>${escapeHtml(unit.name)}</span><b>✦</b>` : ""}<span>283 PRODUCTION</span><b>✦</b>`.repeat(6)}</p></div>
        <h2><span>[</span> ギャラリー <span>]</span></h2>
        <div class="official-gallery__carousel" data-gallery-carousel>
          <button class="official-gallery__nav official-gallery__nav--prev" type="button" data-gallery-prev aria-label="上一张卡图">←</button>
          <div class="official-gallery__track" data-gallery-track>
            ${galleryItems(cards, displayName)}
          </div>
          <button class="official-gallery__nav official-gallery__nav--next" type="button" data-gallery-next aria-label="下一张卡图">→</button>
        </div>
      </section>
    </article>

    <div class="official-preview" id="official-preview" hidden>
      <button class="official-preview__shade" type="button" aria-label="关闭预览"></button>
      <div class="official-preview__panel" role="dialog" aria-modal="true" aria-label="图片预览">
        <button class="official-preview__close" type="button" aria-label="关闭">×</button>
        <img alt="">
      </div>
    </div>`;

  const preview = document.querySelector("#official-preview");
  const previewImg = preview.querySelector("img");
  const previewClose = preview.querySelector(".official-preview__close");
  const lightbox = createLightbox({
    root: preview,
    img: previewImg,
    close: previewClose,
  });
  preview.querySelector(".official-preview__shade").addEventListener("click", () => {
    previewClose.click();
  });
  const previewItems = cards.map((item) => ({ src: item.path, alt: displayName }));
  const galleryTrack = document.querySelector("[data-gallery-track]");
  const gallerySlides = Array.from(document.querySelectorAll("[data-gallery-slide]"));
  const galleryPrev = document.querySelector("[data-gallery-prev]");
  const galleryNext = document.querySelector("[data-gallery-next]");
  let galleryIndex = 0;

  const setGallery = (nextIndex) => {
    if (!gallerySlides.length) return;
    galleryIndex = (nextIndex + gallerySlides.length) % gallerySlides.length;
    const prevIndex = (galleryIndex - 1 + gallerySlides.length) % gallerySlides.length;
    const nextVisibleIndex = (galleryIndex + 1) % gallerySlides.length;
    gallerySlides.forEach((slide, index) => {
      const isActive = index === galleryIndex;
      const isPrev = gallerySlides.length > 1 && index === prevIndex;
      const isNext = gallerySlides.length > 2 && index === nextVisibleIndex;
      slide.classList.toggle("is-active", isActive);
      slide.classList.toggle("is-prev", isPrev);
      slide.classList.toggle("is-next", isNext);
      slide.toggleAttribute("aria-hidden", !isActive && !isPrev && !isNext);
      if (isActive) {
        slide.removeAttribute("tabindex");
      } else {
        slide.setAttribute("tabindex", "-1");
      }
    });
  };

  if (gallerySlides.length) {
    setGallery(0);
    gallerySlides.forEach((slide, index) => {
      slide.addEventListener("click", () => {
        if (index !== galleryIndex) {
          setGallery(index);
          return;
        }
        lightbox.open(previewItems, index, slide);
      });
    });
    galleryPrev?.addEventListener("click", () => setGallery(galleryIndex - 1));
    galleryNext?.addEventListener("click", () => setGallery(galleryIndex + 1));
    galleryTrack.addEventListener("dragstart", (event) => event.preventDefault());
    attachSwipe(galleryTrack, {
      onDrag: (dx) => {
        if (gallerySlides.length > 1) galleryTrack.style.transform = `translateX(${dx}px)`;
      },
      onRelease: (dx, width) => {
        galleryTrack.style.transform = "";
        if (gallerySlides.length > 1 && Math.abs(dx) > Math.min(140, width * 0.18)) {
          setGallery(galleryIndex + (dx < 0 ? 1 : -1));
        }
      },
    });
  }
  const visualButton = document.querySelector("[data-visual-change]");
  const visualItems = Array.from(document.querySelectorAll(".official-main-list__item"));
  const bgItems = Array.from(document.querySelectorAll(".official-bg-list__item"));
  let visualIndex = defaultVisual;
  const loadItem = (item) => {
    for (const node of item?.querySelectorAll("[data-src], [data-srcset]") || []) {
      if (node.dataset.srcset) node.srcset = node.dataset.srcset;
      if (node.dataset.src) node.src = node.dataset.src;
      delete node.dataset.srcset;
      delete node.dataset.src;
    }
  };
  const setVisual = (nextIndex) => {
    if (!visualItems.length) return;
    visualIndex = nextIndex % visualItems.length;
    const bgIndex = bgItems.length ? visualIndex % bgItems.length : -1;
    loadItem(visualItems[visualIndex]);
    if (bgIndex >= 0) loadItem(bgItems[bgIndex]);
    visualItems.forEach((item, index) => {
      item.classList.toggle("is-current", index === visualIndex);
    });
    bgItems.forEach((item, index) => {
      item.classList.toggle("is-current", index === bgIndex);
    });
    const currentBg = bgIndex >= 0 ? bgItems[bgIndex]?.querySelector("img") : null;
    const ghost = document.querySelector(".official-profile__ghost");
    if (currentBg && currentBg.src && ghost) ghost.src = currentBg.src;
    const counter = visualButton?.querySelector("[data-visual-counter]");
    if (counter) counter.textContent = `${visualIndex + 1}/${visualItems.length}`;
  };
  if (visualButton && visualItems.length > 1) {
    visualButton.addEventListener("click", () => setVisual(visualIndex + 1));
  }

  // 对照 / 中 / 日: the layout stays; only which language shows changes.
  const list = document.querySelector("#profileList");
  const nameMain = document.querySelector("#nameMain");
  const cvText = document.querySelector("#cvText");
  language.bindCustom(() => {
    document.body.dataset.lang = language.lang;
    const isJp = language.lang === "jp";
    const chosenName = isJp && (jpName.family || jpName.given) ? jpName : cnName;
    nameMain.lang = isJp && (jpName.family || jpName.given) ? "ja" : "zh-CN";
    nameMain.innerHTML = `<span>${escapeHtml(chosenName.family)}</span><span>${escapeHtml(chosenName.given)}</span>`;
    cvText.textContent = language.pick(idol.cv_cn, idol.cv);
    cvText.lang = isJp && idol.cv ? "ja" : "zh-CN";
    list.innerHTML = profileList(idol);
  });
  language.bindSwitch();
}

const idolId = queryParam("id", "kogane");

/* A tap on the sky lets loose a few feathers and glints in her colour. */
function addFeatherBurst() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const hero = document.querySelector(".official-hero");
  if (!hero) return;
  hero.addEventListener("click", (event) => {
    if (event.target.closest("a, button")) return;
    const box = hero.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    for (let i = 0; i < 9; i += 1) {
      const isFeather = i % 3 !== 2;
      const node = document.createElement("i");
      node.className = isFeather ? "burst-feather" : "burst-glint";
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const distance = 60 + Math.random() * 90;
      node.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
      node.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
      node.style.setProperty("--spin", `${(Math.random() - 0.5) * 300}deg`);
      node.style.setProperty("--dur", `${(1.6 + Math.random() * 0.9).toFixed(2)}s`);
      hero.append(node);
      node.addEventListener("animationend", () => node.remove(), { once: true });
    }
  });
}

requestJson(`/sc/api/idol?id=${encodeURIComponent(idolId)}`)
  .then((idol) => {
    renderProfile(idol);
    window.IdolArchive.announce({ page: "sc", idolId: idol.idol_id || idolId, name: idol.name_cn || "", data: idol });
    addFeatherBurst();
  })
  .catch((error) => {
    const isNotFound = error?.status === 404;
    profileRoot.innerHTML = `
      <div class="detail-error">
        <span>${isNotFound ? "404 / PROFILE NOT FOUND" : "LOAD ERROR"}</span>
        <div class="detail-error__body"></div>
      </div>`;
    window.IdolArchive.renderError(
      profileRoot.querySelector(".detail-error__body"),
      error
    );
  });
