/*
 * Gakuen profile page. Data: /gk/api/idol?id=… (unchanged).
 * Text is written with textContent only.
 */
const {
  clean, createLanguage, createLightbox, el, infoHomeUrl, isBirthdayToday, queryParam, requestJson, safeUrl, setOutboundLink,
} = window.IdolArchive;

const $ = (id) => document.getElementById(id);
const language = createLanguage({ storageKey: "gk-profile-lang" });
language.bindSwitch();
const lightbox = createLightbox({
  root: $("lightbox"),
  img: $("lightboxImg"),
  close: $("lightboxClose"),
  prev: $("lightboxPrev"),
  next: $("lightboxNext"),
  count: $("lightboxCount"),
});

// Long answers (hobbies, skills) take the full width of the page.
const WIDE_LABELS = new Set(["出生地", "兴趣", "特长"]);

/* Idol colours run from deep red to pale yellow. Text uses a deepened version
   that reads on paper, and white or dark ink on blocks of the colour. */
function luminance([r, g, b]) {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function inkColours(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const dark = [43, 43, 51];
  let ink = rgb;
  for (let step = 1; step <= 20 && 1.05 / (luminance(ink) + 0.05) < 4.5; step += 1) {
    ink = rgb.map((v, i) => Math.round(v + (dark[i] - v) * (step / 20)));
  }
  return { ink: `rgb(${ink.join(" ")})`, onIdol: 1.05 / (luminance(rgb) + 0.05) >= 2.6 ? "#fff" : "#2b2b33" };
}

function render(d) {
  const name = clean(d.name_cn) || clean(d.name);
  document.title = `${name} | 学园偶像大师`;
  const color = /^#[0-9a-f]{6}$/i.test(clean(d.color)) ? clean(d.color) : "#e30f25";
  document.body.style.setProperty("--idol", color);
  document.body.style.setProperty("--idol-soft", `${color}26`);
  const { ink, onIdol } = inkColours(color);
  document.body.style.setProperty("--idol-ink", ink);
  document.body.style.setProperty("--on-idol", onIdol);

  const main = $("mainImg");
  main.addEventListener("load", () => main.classList.add("is-loaded"), { once: true });
  main.alt = name;
  $("bgImg").src = d.bg_path || "";
  main.src = d.default_path || "";
  if (main.complete && main.naturalWidth) main.classList.add("is-loaded");
  $("snapCaption").textContent = clean(d.eng) ? `${clean(d.eng)} ♡` : name;
  $("photoButton").addEventListener("click", () =>
    lightbox.open([{ src: d.default_path, alt: name }, { src: d.bg_path, alt: `${name} 背景` }], 0, $("photoButton"))
  );

  $("notes").replaceChildren(
    ...(d.line || []).map((line) => {
      const note = el("li", "note");
      language.bindPaired(note, line.cn, line.jp);
      return note;
    })
  );

  $("thumbImg").src = d.thumb_path || d.default_path || "";
  $("nameEng").textContent = clean(d.eng);
  language.bindText($("idolName"), d.name_cn, d.name);
  const jp = clean(d.name);
  const nameJp = $("nameJp");
  const showJpSub = Boolean(jp) && jp.replace(/\s+/g, "") !== name.replace(/\s+/g, "");
  language.bindCustom(() => {
    const visible = language.lang !== "jp" && showJpSub;
    nameJp.textContent = visible ? jp : "";
    nameJp.hidden = !visible;
  });
  const stripCv = (value) => clean(value).replace(/^CV[：:]\s*/i, "");
  const cvCn = stripCv(d.cv_cn);
  const cvJp = stripCv(d.cv);
  const cvSpan = $("cvText").querySelector("span");
  if (cvCn || cvJp) {
    $("cvText").hidden = false;
    language.bindCustom(() => {
      const useJp = (language.lang === "jp" && Boolean(cvJp)) || (!cvCn && Boolean(cvJp));
      cvSpan.textContent = useJp ? cvJp : cvCn;
      cvSpan.lang = useJp ? "ja" : "zh-CN";
    });
  } else {
    $("cvText").hidden = true;
  }
  const birthdayItem = (d.profile || []).find((item) => item.label === "生日");
  const birthday = d.birthday || clean(birthdayItem?.value_cn) || clean(birthdayItem?.value) || clean(birthdayItem?.value_jp);
  if (isBirthdayToday(birthday)) {
    $("birthdayBadge").textContent = `HAPPY BIRTHDAY · 今天是${name}的生日`;
    $("birthdayBadge").hidden = false;
  }
  $("studentNo").textContent = `No.${String((Number(d.sort_order) || 0) + 1).padStart(2, "0")}`;

  $("introText").hidden = !language.bindPaired($("introText"), d.text?.cn, d.text?.jp);

  const facts = $("facts");
  const drawFacts = () =>
    facts.replaceChildren(
      ...(d.profile || [])
        .filter((item) => clean(item.value_cn) || clean(item.value) || clean(item.value_jp))
        .map((item) => {
          const row = el("div", WIDE_LABELS.has(item.label) ? "datum is-wide" : "datum");
          const cnVal = clean(item.value_cn) || clean(item.value);
          const jpVal = item.value_jp;
          const dd = el("dd", "", language.pick(cnVal, jpVal));
          dd.lang = language.lang === "jp" && clean(jpVal) ? "ja" : "zh-CN";
          row.append(el("dt", "", item.label), dd);
          return row;
        })
    );
  language.bindCustom(drawFacts);

  if (d.story_url) {
    setOutboundLink($("storyLink"), d.story_url);
    $("storyLink").hidden = false;
  } else {
    $("storyLink").hidden = true;
  }
  const moegirl = safeUrl(d.moegirl_url);
  if (moegirl) {
    $("moegirlLink").href = moegirl;
    $("moegirlLink").hidden = false;
  } else {
    $("moegirlLink").removeAttribute("href");
    $("moegirlLink").hidden = true;
  }
  setOutboundLink($("infoHomeLink"), d.info_home_url || infoHomeUrl());
}

const requestedId = queryParam("id", "saki");
requestJson(`/gk/api/idol?id=${encodeURIComponent(requestedId)}`)
  .then((data) => {
    render(data);
    window.IdolArchive.announce({ page: "gk", idolId: data.id || requestedId, name: data.name_cn || "", data });
    $("status").remove();
    $("planner").removeAttribute("aria-busy");
  })
  .catch((error) => {
    $("planner").hidden = true;
    $("planner").removeAttribute("aria-busy");
    window.IdolArchive.renderError($("status"), error);
  });

// Highlighter strokes draw themselves as each title scrolls into view.
(() => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const titles = document.querySelectorAll(".memo-title");
  titles.forEach((title) => title.classList.add("will-draw"));
  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-drawn");
      watcher.unobserve(entry.target);
    }
  }, { threshold: 0.6 });
  titles.forEach((title) => watcher.observe(title));
})();

/* Clicking the "GOOD!" sticker stamps a red Hanamaru (💮) mark on the notebook. */
(() => {
  const leftPage = document.querySelector(".page.is-left");
  const okSticker = document.querySelector(".sticker.is-ok");
  if (!okSticker || !leftPage) return;

  const placeHanamaru = (xPct, yPct) => {
    const existing = leftPage.querySelectorAll(".gk-hanamaru");
    if (existing.length >= 3) existing[0].remove();
    const mark = el("button", "gk-hanamaru");
    mark.type = "button";
    mark.title = "初星学园花丸印章（点击收起）";
    mark.style.left = `${xPct}%`;
    mark.style.top = `${yPct}%`;
    mark.style.setProperty("--h-rot", `${(-16 + Math.random() * 24).toFixed(1)}deg`);
    mark.innerHTML = `
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <path d="M40 8 C47 4,56 10,55 18 C64 17,71 25,67 33 C75 38,74 49,66 53 C70 61,62 70,54 67 C51 75,39 76,35 68 C27 73,17 66,19 57 C11 55,9 44,16 39 C10 32,16 21,25 22 C26 13,34 8,40 8 Z" fill="none" stroke="currentColor" stroke-width="2.4"/>
        <circle cx="40" cy="41" r="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2"/>
      </svg>
      <span>よくできました</span>`;
    mark.addEventListener("click", (event) => {
      event.stopPropagation();
      mark.remove();
    });
    leftPage.append(mark);
  };

  okSticker.removeAttribute("aria-hidden");
  okSticker.setAttribute("role", "button");
  okSticker.setAttribute("tabindex", "0");
  okSticker.setAttribute("aria-label", "点击盖一枚初星花丸印章");
  okSticker.classList.add("is-interactive");
  okSticker.title = "点击盖一枚初星花丸印章";
  const stamp = () => {
    placeHanamaru(66 + (Math.random() - 0.5) * 18, 72 + (Math.random() - 0.5) * 16);
  };
  okSticker.addEventListener("click", stamp);
  okSticker.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      stamp();
    }
  });
})();
