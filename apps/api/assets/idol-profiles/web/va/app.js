const { createLanguage, escapeHtml, infoHomeUrl, isBirthdayToday, queryParam, requestJson, safeUrl, setOutboundLink } = window.IdolArchive;

const language = createLanguage({ storageKey: "va-profile-lang" });

const basicFields = [
  ["生日", "birthday"],
  ["身高", "height"],
  ["血型", "blood_type"],
  ["星座", "zodiac"],
  ["出生地", "birthplace"],
  ["兴趣", "hobbies"],
  ["特长", "talents"],
];

const desktopLayoutBaseWidth = 1920;
let layoutFrame = 0;

function syncDesktopLayoutScale() {
  if (layoutFrame) {
    return;
  }
  layoutFrame = window.requestAnimationFrame(() => {
    const scale = window.innerWidth / desktopLayoutBaseWidth;
    document.documentElement.style.setProperty("--desktop-scale", String(scale));
    layoutFrame = 0;
  });
}

syncDesktopLayoutScale();
window.addEventListener("resize", syncDesktopLayoutScale, { passive: true });

function lines(value) {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

function dataRow(labelJa, labelCn, valueJa, valueCn = "") {
  const row = document.createElement("div");
  row.className = `data-row data-row--bilingual-label${
    valueCn ? " data-row--bilingual-value" : ""
  }`;
  row.innerHTML = `
    <dt>
      <i aria-hidden="true"></i>
      <span lang="ja">${escapeHtml(labelJa)}</span>
      <small>${escapeHtml(labelCn)}</small>
    </dt>
    <dd>
      <span lang="ja">${lines(valueJa)}</span>
      ${valueCn ? `<small>${lines(valueCn)}</small>` : ""}
    </dd>
  `;
  return row;
}

function basicRow(label, value) {
  const row = document.createElement("div");
  row.className = "data-row data-row--basic";
  row.innerHTML = `
    <dt>
      <i aria-hidden="true"></i>
      <span>${escapeHtml(label)}</span>
    </dt>
    <dd>${lines(value)}</dd>
  `;
  return row;
}

function renderCostumes(idol, displayName) {
  const portrait = document.querySelector("#main-portrait");
  const switcher = document.querySelector("#costume-switcher");
  if (!Array.isArray(idol.costumes) || !idol.costumes.length) return;
  portrait.src = idol.costumes[0].image_path;
  portrait.alt = `${displayName} ${idol.costumes[0].label_cn || idol.costumes[0].label || ""}`.trim();
  let switchToken = 0;

  for (const [index, costume] of idol.costumes.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "costume-button";
    button.dataset.active = index === 0 ? "true" : "false";
    button.setAttribute("aria-pressed", index === 0 ? "true" : "false");
    button.setAttribute("aria-label", `切换至${costume.label_cn || costume.label || ""}`);
    button.innerHTML = `
      <img src="${escapeHtml(costume.thumb_path)}" alt="" loading="lazy" decoding="async">
      <span>${escapeHtml(costume.label)}</span>
      <small>${escapeHtml(costume.label_cn)}</small>
    `;
    button.addEventListener("click", () => {
      if (button.dataset.active === "true") {
        return;
      }
      for (const item of switcher.querySelectorAll("button")) {
        item.dataset.active = "false";
        item.setAttribute("aria-pressed", "false");
      }
      button.dataset.active = "true";
      button.setAttribute("aria-pressed", "true");
      const token = ++switchToken;
      portrait.classList.add("is-switching");
      const loader = new Image();
      const apply = () => {
        if (token !== switchToken) return;
        portrait.src = costume.image_path;
        portrait.alt = `${displayName} ${costume.label_cn || costume.label || ""}`.trim();
        portrait.classList.remove("is-switching");
      };
      loader.addEventListener("load", apply, { once: true });
      loader.addEventListener("error", apply, { once: true });
      loader.src = costume.image_path;
    });
    switcher.append(button);
  }
}

function renderProfile(idol) {
  const basic = document.querySelector("#basic-info");
  for (const [label, key] of basicFields) {
    basic.append(basicRow(label, idol[key]));
  }

  const review = document.querySelector("#self-review");
  for (const item of idol.self_reviews) {
    review.append(
      dataRow(item.label, item.label_cn, item.value, item.value_cn),
    );
  }

  const hashtags = document.querySelector("#hashtags");
  for (const item of idol.hashtags) {
    hashtags.append(dataRow(item.label, item.label_cn, item.value, item.value_cn));
  }

  const statements = document.querySelector("#statements");
  for (const statement of idol.statements) {
    const card = document.createElement("article");
    card.className = "statement-card";
    card.dataset.statement = statement.statement_id;
    card.innerHTML = `
      <h3 class="bilingual-heading">
        <span lang="ja">${escapeHtml(statement.title)}</span>
        <small>${escapeHtml(statement.title_cn)}</small>
      </h3>
      <p lang="ja">${lines(statement.body)}</p>
      <p class="statement-cn">${lines(statement.body_cn)}</p>
    `;
    statements.append(card);
  }
}

/**
 * Fan-made "live stream" dressing (not on the official site): the portrait
 * becomes an on-air window with a running clock and a level meter, the
 * idol's own hashtags drift by like chat, and the statements read as
 * messages from her.
 */
function addLiveTouches(idol) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = document.querySelector(".portrait-frame");
  const tags = (idol.hashtags || []).filter((item) => item.value || item.value_cn);

  const bar = document.createElement("div");
  bar.className = "live-bar";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = `<span class="live-dot">ON AIR</span><span class="live-tag"></span><span class="live-likes">♥ <b>0</b></span><time class="live-clock">LIVE</time>`;
  frame.append(bar);
  const tagNode = bar.querySelector(".live-tag");
  language.bindCustom(() => {
    tagNode.textContent = tags[0] ? language.pick(tags[0].value_cn, tags[0].value) : "";
  });

  const meter = document.createElement("div");
  meter.className = "live-meter";
  meter.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 14; i += 1) {
    const bar = document.createElement("i");
    bar.style.setProperty("--d", `${((i * 37) % 11) / 10}s`);
    meter.append(bar);
  }
  frame.append(meter);

  // Tap the stream to send hearts; like counts at 20 / 87 / 100 show a toast.
  const likes = bar.querySelector(".live-likes b");
  let likeCount = 0;
  let milestoneShown = new Set();

  const showMilestone = (text) => {
    const toast = document.createElement("div");
    toast.className = "live-milestone";
    toast.textContent = text;
    frame.append(toast);
    const cleanup = () => toast.remove();
    if (reduce) {
      window.setTimeout(cleanup, 2400);
    } else {
      toast.addEventListener("animationend", cleanup, { once: true });
      window.setTimeout(cleanup, 2800);
    }
  };

  const addHearts = (amount, clientX, clientY) => {
    likeCount += amount;
    likes.textContent = likeCount >= 10000 ? `${(likeCount / 10000).toFixed(1)}万` : String(likeCount);
    bar.querySelector(".live-likes").classList.remove("is-bump");
    void bar.offsetWidth;
    bar.querySelector(".live-likes").classList.add("is-bump");
    for (const target of [20, 87, 100]) {
      if (likeCount >= target && !milestoneShown.has(target)) {
        milestoneShown.add(target);
        showMilestone(target === 87 ? "🎉 876 LIVE BOOST!" : `✨ ${target} LIKES REACHED!`);
      }
    }
    if (reduce) return;
    const box = frame.getBoundingClientRect();
    const scale = box.width / frame.offsetWidth || 1;
    const x = clientX !== null ? (clientX - box.left) / scale - frame.clientLeft : frame.offsetWidth * 0.5;
    const y = clientY !== null ? (clientY - box.top) / scale - frame.clientTop : frame.offsetHeight * 0.68;
    const bursts = Math.min(7, Math.max(3, amount + 1));
    for (let i = 0; i < bursts; i += 1) {
      const heart = document.createElement("i");
      heart.className = "live-heart";
      heart.textContent = "♥";
      heart.style.left = `${x + (Math.random() - 0.5) * 44}px`;
      heart.style.top = `${y}px`;
      heart.style.setProperty("--sway", `${(Math.random() - 0.5) * 76}px`);
      heart.style.setProperty("--delay", `${i * 0.1}s`);
      heart.style.color = ["#ff4d7d", "var(--accent)", "#ffd36b"][i % 3];
      frame.append(heart);
      heart.addEventListener("animationend", () => heart.remove(), { once: true });
    }
  };

  frame.addEventListener("click", (event) => {
    if (event.target.closest("button, a")) return;
    addHearts(1, event.clientX, event.clientY);
  });

  const chat = document.createElement("div");
  chat.className = "live-chat";
  chat.setAttribute("aria-hidden", "true");
  frame.append(chat);
  const reactions = ["♡", "☆", "✦", "♪"];
  const say = (index) => {
    const tag = tags[index % Math.max(tags.length, 1)];
    const bubble = document.createElement("p");
    bubble.className = "live-chat__bubble";
    bubble.innerHTML = `<b>P</b><span>${escapeHtml(tag ? language.pick(tag.value_cn, tag.value) : "")}</span><em>${reactions[index % reactions.length]}</em>`;
    chat.append(bubble);
    while (chat.children.length > 3) chat.firstElementChild.remove();
  };

  if (!tags.length) return;
  if (reduce) {
    say(0);
    say(1);
    return;
  }
  const started = Date.now();
  const clock = bar.querySelector(".live-clock");
  let tick = 0;
  window.setInterval(() => {
    if (document.hidden) return;
    const seconds = Math.floor((Date.now() - started) / 1000);
    const hh = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const mm = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");
    clock.textContent = `${hh}:${mm}:${ss}`;
    tick += 1;
    if (tick % 3 === 1) say(Math.floor(tick / 3));
  }, 1000);
}

function addStatementAvatars(idol) {
  const thumb = idol.costumes?.[0]?.thumb_path;
  if (!thumb) return;
  for (const card of document.querySelectorAll(".statement-card")) {
    const avatar = document.createElement("img");
    avatar.className = "statement-avatar";
    avatar.src = thumb;
    avatar.alt = "";
    avatar.loading = "lazy";
    avatar.decoding = "async";
    card.prepend(avatar);
  }
}

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (window.location.hash === "#profile" || window.location.hash === "#top") {
  history.replaceState(null, "", window.location.pathname + window.location.search);
  window.scrollTo(0, 0);
}

async function loadIdol() {
  const idolId = queryParam("id", "cosmo");

  try {
    const idol = await requestJson(`/va/api/idol?id=${encodeURIComponent(idolId)}`);

    const displayName = idol.name_cn || idol.name || "";
    const safeHex = (value, fallback) => {
      const trimmed = String(value ?? "").trim();
      return /^#[0-9a-f]{3,8}$/i.test(trimmed) ? trimmed : fallback;
    };

    document.title = `${displayName} | vα-liv`;
    window.IdolArchive.announce({ page: "va", idolId: idol.idol_id || idolId, name: displayName, data: idol });
    document.documentElement.style.setProperty("--theme", safeHex(idol.theme_color, "#083c68"));
    document.documentElement.style.setProperty("--accent", safeHex(idol.accent_color, "#55c9ee"));
    document.documentElement.style.setProperty(
      "--profile-tone",
      safeHex(idol.profile_color, "#07375e"),
    );

    document.querySelector("#idol-name").textContent = displayName;
    document.querySelector("#idol-romaji").textContent = idol.name_romaji;
    if (isBirthdayToday(idol.birthday)) {
      const chip = document.querySelector("#birthday-chip");
      chip.textContent = `♪ 今天是${displayName}的生日`;
      chip.hidden = false;
    }
    document.querySelector("#catchphrase-ja").innerHTML = lines(idol.catchphrase);
    document.querySelector("#catchphrase-cn").innerHTML = lines(idol.catchphrase_cn);
    // vα-liv has no story pages on the story site; hide the button then.
    const storyLink = document.querySelector("#story-link");
    storyLink.hidden = !idol.story_url;
    if (idol.story_url) setOutboundLink(storyLink, idol.story_url);
    setOutboundLink(document.querySelector("#info-home-link"), idol.info_home_url || infoHomeUrl());
    const moegirlLink = document.querySelector("#moegirl-link");
    const moegirlUrl = safeUrl(idol.moegirl_url);
    if (moegirlUrl) {
      moegirlLink.href = moegirlUrl;
      moegirlLink.hidden = false;
    } else {
      moegirlLink.removeAttribute("href");
      moegirlLink.hidden = true;
    }
    for (const [selector, url] of [
      ["#x-link", idol.x_url],
      ["#youtube-link", idol.youtube_url],
    ]) {
      const link = document.querySelector(selector);
      const safe = safeUrl(url);
      if (safe) {
        link.href = safe;
        link.hidden = false;
      } else {
        link.removeAttribute("href");
        link.hidden = true;
      }
    }

    // The profile backdrop is a large photo far below the first screen:
    // only fetch it when the visitor scrolls near it.
    const backdrop = document.querySelector(".profile-backdrop");
    const backdropUrl = safeUrl(idol.profile_background);
    if (backdropUrl) {
      const showBackdrop = () => {
        backdrop.style.backgroundImage = `url("${backdropUrl.replace(/["\\\n\r]/g, encodeURIComponent)}")`;
      };
      if ("IntersectionObserver" in window) {
        const watcher = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            showBackdrop();
            watcher.disconnect();
          }
        }, { rootMargin: "600px 0px" });
        watcher.observe(document.querySelector("#profile"));
      } else {
        showBackdrop();
      }
    }

    // The official "LIVE STREAMER IDOL" key visual (images/va/official).
    if (["cosmo", "manaka", "letora"].includes(idol.idol_id || idolId)) {
      const kv = `${document.documentElement.dataset.archivePrefix || ""}/images/va/official/kv-${idol.idol_id || idolId}.webp`;
      const poster = document.querySelector("#kv-poster");
      const viewer = document.getElementById("kv-viewer");
      const preview = viewer.querySelector("img");
      poster.addEventListener("click", () => {
        preview.src = kv;
        preview.alt = poster.querySelector("img").alt;
        viewer.showModal();
      });
      viewer.querySelector("button").addEventListener("click", () => viewer.close());
      viewer.addEventListener("click", event => {
        if (event.target === viewer) viewer.close();
      });
      poster.querySelector("img").src = kv;
      poster.querySelector("img").alt = `${displayName} 官方主视觉`;
      poster.hidden = false;
      document.body.classList.add("has-kv");
    }

    renderCostumes(idol, displayName);
    renderProfile(idol);
    addLiveTouches(idol);
    addStatementAvatars(idol);

    // 对照 / 中 / 日: the layout stays; only which language shows changes.
    const nameNode = document.querySelector("#idol-name");
    language.bindCustom(() => {
      document.body.dataset.lang = language.lang;
      const useJp = Boolean(idol.name) && (language.lang === "jp" || !idol.name_cn);
      nameNode.textContent = useJp ? idol.name : displayName;
      nameNode.lang = useJp ? "ja" : "zh-CN";
    });
    language.bindSwitch();

    // In-page links scroll smoothly without writing "#…" into the address,
    // so a later refresh or revisit doesn't land halfway down the page.
    for (const link of document.querySelectorAll('a[href="#profile"], a[href="#top"]')) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const target = link.getAttribute("href") === "#top" ? document.body : document.querySelector("#profile");
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    // Deep link: ?section=profile opens at the profile.
    if (queryParam("section") === "profile") {
      window.requestAnimationFrame(() => {
        window.scrollTo({
          top: document.querySelector("#profile").offsetTop,
          behavior: "instant",
        });
      });
    }
  } catch (error) {
    console.error(error);
    document.querySelector("main").hidden = true;
    document.querySelector(".side-rail").hidden = true;
    const errorBox = document.querySelector("#page-error");
    errorBox.hidden = false;
    window.IdolArchive.renderError(errorBox, error);
  }
}

loadIdol();
