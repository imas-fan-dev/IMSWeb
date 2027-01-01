(() => {
  "use strict";

  const ARCHIVE_PREFIX = (document.documentElement.dataset.archivePrefix || "").replace(/\/+$/, "");

  function apiPath(path) {
    if (!ARCHIVE_PREFIX) return path;
    if (path.startsWith(ARCHIVE_PREFIX + "/") || path === ARCHIVE_PREFIX) return path;
    return ARCHIVE_PREFIX + path;
  }

  function safeUrl(raw) {
    const val = String(raw || "").trim();
    if (!val) return "";
    if (/^(?:https?:\/\/|\/(?!\/))/i.test(val)) return val;
    return "";
  }

  function assetUrl(raw) {
    const safe = safeUrl(raw);
    return safe.startsWith("/") ? apiPath(safe) : safe;
  }

  function outboundNavigationDisabled() {
    return document.documentElement.hasAttribute("data-outbound-navigation-disabled");
  }

  function outboundLinkAttrs(url, { newTab = false } = {}) {
    const safe = safeUrl(url);
    if (outboundNavigationDisabled() || !safe) {
      return 'role="link" aria-disabled="true"';
    }
    return newTab
      ? `href="${esc(safe)}" target="_blank" rel="noopener noreferrer"`
      : `href="${esc(safe)}"`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isHexColor(color) {
    return typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color.trim());
  }

  function contrastColors(hex) {
    if (!isHexColor(hex)) {
      return { color: "", ink: "", onColor: "#ffffff" };
    }
    const clean = hex.trim();
    const r = parseInt(clean.slice(1, 3), 16) / 255;
    const g = parseInt(clean.slice(3, 5), 16) / 255;
    const b = parseInt(clean.slice(5, 7), 16) / 255;
    const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const onColor = lum > 0.42 ? "#222028" : "#ffffff";

    let cr = parseInt(clean.slice(1, 3), 16);
    let cg = parseInt(clean.slice(3, 5), 16);
    let cb = parseInt(clean.slice(5, 7), 16);
    let ratio = 1.05 / (lum + 0.05);
    let step = 0;
    while (ratio < 4.2 && step < 14) {
      cr = Math.round(cr * 0.86 + 34 * 0.14);
      cg = Math.round(cg * 0.86 + 32 * 0.14);
      cb = Math.round(cb * 0.86 + 40 * 0.14);
      const nl = 0.2126 * lin(cr / 255) + 0.7152 * lin(cg / 255) + 0.0722 * lin(cb / 255);
      ratio = 1.05 / (nl + 0.05);
      step += 1;
    }
    const toHex = (n) => n.toString(16).padStart(2, "0");
    return {
      color: clean,
      ink: `#${toHex(cr)}${toHex(cg)}${toHex(cb)}`,
      onColor,
    };
  }

  function isVoiced(idol) {
    const raw = String(idol.cv_cn || idol.cv || "").trim();
    if (!raw) return false;
    return !/^[-ー―－?？]+$/.test(raw) && raw !== "未定" && raw !== "なし";
  }

  // 繁体、日文汉字 → 简体，搜「大桥」「大橋」都能找到同一个人
  const HANZI_FOLD = new Map(
    (
      "並并亜亚亞亚來来倉仓優优児儿円圆圓圆凜凛剛刚園园場场塚冢塩盐増增夢梦奨奖姫姬実实實实宮宫尋寻岡冈峯峰島岛嵐岚嶋岛嶌岛" +
      "巻卷広广廣广後后徳德恵惠愛爱憂忧憐怜戸户斉齐齊齐斎斋齋斋時时東东條条桜樱櫻樱棟栋楊杨楓枫楽乐樹树橋桥歩步氣气気气氷冰" +
      "沢泽澤泽浜滨濱滨涼凉渋涩澀涩渕渊湊凑漣涟瀬濑環环眞真礒矶禎祯種种稲稻穂穗築筑篠筱篤笃紀纪紅红純纯紗纱紘纮紬䌷結结" +
      "絵绘繪绘綺绮綾绫緋绯緒绪織织羅罗聖圣聡聪脇胁荘庄華华葉叶蒼苍蓮莲薫薰藍蓝蘭兰衛卫覇霸見见訪访詩诗誠诚課课諏诹論论" +
      "諸诸豊丰貝贝財财貴贵賀贺輝辉輿舆辺边遊游達达郷乡釘钉鈴铃鋭锐鍋锅鐘钟長长間间関关陸陆陽阳階阶雛雏雙双難难雲云霧雾" +
      "響响頼赖類类風风颯飒飛飞飯饭馬马駒驹髙高鳥鸟鳩鸠鶴鹤鷹鹰鷺鹭麗丽黒黑龍龙"
    ).match(/../gu).map((pair) => [pair[0], pair[1]])
  );

  /** 片假名 → 平假名 */
  function toHiragana(text) {
    return text.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  }

  /** 搜索用的统一写法：大小写、全半角、空格标点、简繁日汉字、平片假名都不区分 */
  function normSearch(text) {
    return toHiragana(String(text || "").normalize("NFKC").toLowerCase())
      .replace(/é/g, "e")
      .replace(/[\s'’‘"“”・·•.,，。=_|×‐–—-]+/g, "")
      .replace(/[\u3400-\u9fff]/g, (ch) => HANZI_FOLD.get(ch) || ch);
  }

  const KANA_ROMAJI = new Map(
    (
      "あa いi うu えe おo かka きki くku けke こko がga ぎgi ぐgu げge ごgo さsa しshi すsu せse そso ざza じji ずzu ぜze ぞzo " +
      "たta ちchi つtsu てte とto だda ぢji づzu でde どdo なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho ばba びbi ぶbu べbe ぼbo " +
      "ぱpa ぴpi ぷpu ぺpe ぽpo まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn ゔvu"
    ).split(" ").map((pair) => [pair[0], pair.slice(1)])
  );
  const SMALL_KANA = { ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o", ゃ: "ya", ゅ: "yu", ょ: "yo" };

  /**
   * 假名转罗马音，并抹平长音差异（yuuki = yuki、ryou = ryo）。
   * 闪耀、学园没有假名读法，灰姑娘没有罗马音，靠它让两种写法互相搜得到。
   */
  function romanize(text) {
    let out = "";
    let doubleNext = false;
    for (const ch of toHiragana(String(text || "").normalize("NFKC").toLowerCase())) {
      const small = SMALL_KANA[ch];
      if (ch === "っ") {
        doubleNext = true;
        continue;
      }
      if (small) {
        const stem = out.slice(0, -1);
        out = small.length === 1 || /(?:sh|ch|j)$/.test(stem) ? stem + small.slice(-1) : stem + small;
        continue;
      }
      const roma = KANA_ROMAJI.get(ch) || ch;
      out += doubleNext && /^[a-z]/.test(roma) ? roma[0] + roma : roma;
      doubleNext = false;
    }
    return out
      .normalize("NFKD")
      .replace(/[^a-z0-9]/g, "")
      .replace(/([aiueo])\1+/g, "$1")
      .replace(/ou/g, "o")
      .replace(/m(?=[bmp])/g, "n");
  }

  function parseQuery(raw) {
    const text = normSearch(raw);
    const latinOrKana = /^[a-z0-9\u3040-\u309fー]+$/.test(text);
    const parts = String(raw).trim().split(/\s+/);
    // 「Rin Shibuya」「Shibuya Rin」两种顺序都认
    const romas = latinOrKana ? [romanize(raw), romanize([...parts].reverse().join(""))] : [];
    return { text, romas: [...new Set(romas)].filter((roma) => roma.length >= 2) };
  }

  // 组合、属性的日文叫法和旧译名，只用于搜索
  const GROUP_ALIASES = {
    Cute: "キュート",
    Cool: "クール",
    Passion: "パッション",
    Princess: "プリンセス",
    Fairy: "フェアリー",
    Angel: "エンジェル",
    "illumination STARS": "イルミネーションスターズ イルミネ",
    "L'Antica": "アンティーカ",
    "放课后 Climax Girls": "放課後クライマックスガールズ ほうかごクライマックスガールズ 放クラ",
    ALSTROEMERIA: "アルストロメリア",
    Straylight: "ストレイライト",
    noctchill: "ノクチル",
    SHHis: "シーズ",
    CoMETIK: "コメティック",
    Jupiter: "ジュピター",
    "DRAMATIC STARS": "ドラマチックスターズ ドラスタ",
    Altessimo: "アルテッシモ",
    Beit: "バイト",
    W: "ダブル",
    FRAME: "フレーム",
    彩: "サイ",
    "High×Joker": "ハイジョーカー",
    神速一魂: "しんそくいっこん",
    "Café Parade": "カフェパレード",
    "S.E.M": "セム",
    "THE 虎牙道": "こがどう",
    "F-LAGS": "フラッグス",
    Legenders: "レジェンダーズ",
    "C.FIRST": "クラスファースト",
    "Dearly Stars": "ディアリースターズ",
    "vα-liv": "va-liv ヴイアライヴ",
  };
  const NAME_ALIASES = {
    "gk:kotone": ["藤田琴音"],
    "sc:luca": ["斑鸠路加"],
  };

  /** 学园的声优字段自带「CV：」 */
  function cleanCv(raw) {
    return String(raw || "").replace(/^\s*cv\s*[：:.．]\s*/i, "").trim();
  }

  function prepareIdol(raw) {
    const idol = { ...raw, cv: cleanCv(raw.cv), cv_cn: cleanCv(raw.cv_cn) };
    const names = [idol.name_cn, idol.name, idol.name_read, ...(NAME_ALIASES[idol.key] || [])].filter(Boolean);
    const effectiveGroupLabel =
      idol.franchise_id === "ml" && ALLSTARS_765_IDS.has(idol.idol_id)
        ? "765PRO ALLSTARS"
        : idol.group_label;
    const aliases = (GROUP_ALIASES[effectiveGroupLabel] || GROUP_ALIASES[idol.group_label] || "").split(" ");
    const romaji = String(idol.name_romaji || "").trim().split(/\s+/).filter(Boolean);
    const fields = [
      ...names,
      romaji.join(" "),
      idol.idol_id,
      ...(isVoiced(idol) ? [idol.cv, idol.cv_cn] : []),
      effectiveGroupLabel,
      idol.group_label,
      idol.category_cn,
      ...aliases,
    ];
    const words = [...names, ...names.flatMap((name) => name.split(/\s+/)), ...romaji, idol.idol_id, effectiveGroupLabel, idol.group_label, ...aliases];
    const romaWords = [
      ...names.map(romanize),
      ...names.flatMap((name) => name.split(/\s+/)).map(romanize),
      ...romaji.map(romanize),
      romanize(romaji.join("")),
      romanize([...romaji].reverse().join("")),
      romanize(idol.idol_id),
    ];
    const unique = (list) => [...new Set(list.filter(Boolean))];
    return {
      ...idol,
      _search: unique(fields.map(normSearch)).join("|"),
      _words: unique(words.map(normSearch)),
      _roma: unique(romaWords),
    };
  }

  /** 0 整词相同，1 开头相同，2 包含，-1 不匹配 */
  function matchRank(idol, { text, romas }) {
    const starts = (list, needle) => list.some((word) => word.startsWith(needle));
    if (idol._words.includes(text) || romas.some((roma) => idol._roma.includes(roma))) return 0;
    if (starts(idol._words, text) || romas.some((roma) => starts(idol._roma, roma))) return 1;
    if (idol._search.includes(text)) return 2;
    // 两个字母的罗马音只认开头，不然几乎人人命中
    return romas.some((roma) => roma.length > 2 && idol._roma.some((word) => word.includes(roma))) ? 2 : -1;
  }

  // 图标都在本地；原图来自剧情站图床
  const ICONS = "/images/common/home-icons";

  const FRANCHISE_META = {
    "765": {
      title: "765 本家",
      shortLabel: "765",
      tabContrast: "#ffffff",
      icon: "/images/common/franchise-icons/765.webp",
    },
    cg: {
      title: "灰姑娘女孩",
      shortLabel: "灰姑娘",
      tabContrast: "#ffffff",
      icon: "/images/common/franchise-icons/cg.webp",
    },
    ml: {
      title: "百万现场",
      shortLabel: "百万",
      tabContrast: "#222028",
      icon: "/images/common/franchise-icons/ml.webp",
    },
    sc: {
      title: "闪耀色彩",
      shortLabel: "闪耀",
      tabContrast: "#142636",
      icon: "/images/common/franchise-icons/sc.webp",
    },
    sdm: {
      title: "SideM",
      shortLabel: "SideM",
      tabColor: "#278556",
      tabContrast: "#ffffff",
      icon: "/images/common/franchise-icons/sdm.webp",
    },
    gk: {
      title: "学园偶像大师",
      shortLabel: "学园",
      tabContrast: "#ffffff",
      icon: "/images/common/franchise-icons/gk.webp",
    },
    va: {
      title: "876 PRODUCTION",
      shortLabel: "876",
      tabContrast: "#ffffff",
      icon: "/images/common/franchise-icons/876.webp",
    },
    "961": {
      title: "961 · 星耀季节",
      shortLabel: "961",
      tabContrast: "#ffffff",
      icon: "/images/common/franchise-icons/961.webp",
    },
  };

  const ALLSTARS_765_IDS = new Set([
    "haruka", "chihaya", "miki", "yukiho", "yayoi", "makoto",
    "iori", "takane", "ritsuko", "azusa", "ami", "mami", "hibiki",
  ]);

  const CG_ATTR_META = {
    Cute: {
      color: "#ff5085",
      contrast: "#ffffff",
      icon: `${ICONS}/cg-cute.webp`,
    },
    Cool: {
      color: "#0062ff",
      contrast: "#ffffff",
      icon: `${ICONS}/cg-cool.webp`,
    },
    Passion: {
      color: "#ff9d00",
      contrast: "#222028",
      icon: `${ICONS}/cg-passion.webp`,
    },
  };

  const ML_GROUP_META = {
    "765AS": {
      label: "765PRO ALLSTARS",
      color: "#f34f6d",
      contrast: "#ffffff",
      icon: `${ICONS}/ml-765pro.webp`,
    },
    Princess: {
      label: "Princess",
      color: "#ea5b76",
      contrast: "#ffffff",
      icon: `${ICONS}/ml-princess.webp`,
    },
    Fairy: {
      label: "Fairy",
      color: "#0074b3",
      contrast: "#ffffff",
      icon: `${ICONS}/ml-fairy.webp`,
    },
    Angel: {
      label: "Angel",
      color: "#fec352",
      contrast: "#222028",
      icon: `${ICONS}/ml-angel.webp`,
    },
  };

  const SC_UNIT_META = {
    "illumination STARS": {
      color: "#ffca00",
      contrast: "#222028",
      icon: `${ICONS}/sc-illumination_stars.webp`,
    },
    "L'Antica": {
      color: "#853998",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-l_antica.webp`,
    },
    "放课后 Climax Girls": {
      color: "#fa8333",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-houkago_climax_girls.webp`,
    },
    ALSTROEMERIA: {
      color: "#ff699e",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-alstroemeria.webp`,
    },
    Straylight: {
      color: "#af011c",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-straylight.webp`,
    },
    noctchill: {
      color: "#384d98",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-noctchill.webp`,
    },
    SHHis: {
      color: "#008e74",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-shhis.webp`,
    },
    CoMETIK: {
      color: "#333333",
      contrast: "#ffffff",
      icon: `${ICONS}/sc-cometik.webp`,
    },
  };

  const SDM_UNIT_META = {
    Jupiter: { color: "#4fb45d", icon: `${ICONS}/sdm-jupiter.webp` },
    "DRAMATIC STARS": { color: "#f29400", icon: `${ICONS}/sdm-dramatic_stars.webp` },
    Altessimo: { color: "#d4b84a", icon: `${ICONS}/sdm-altessimo.webp` },
    Beit: { color: "#00a6e0", icon: `${ICONS}/sdm-beit.webp` },
    W: { color: "#d6b800", icon: `${ICONS}/sdm-w.webp` },
    FRAME: { color: "#1c8a3b", icon: `${ICONS}/sdm-frame.webp` },
    彩: { color: "#6600cc", icon: `${ICONS}/sdm-sai.webp` },
    "High×Joker": { color: "#e52222", icon: `${ICONS}/sdm-high_joker.webp` },
    神速一魂: { color: "#7f8899", icon: `${ICONS}/sdm-shinsoku_ikkon.webp` },
    "Café Parade": { color: "#b64cb6", icon: `${ICONS}/sdm-cafe_parade.webp` },
    もふもふえん: { color: "#ec82c8", icon: `${ICONS}/sdm-mofumofuen.webp` },
    "S.E.M": { color: "#df1fb5", icon: `${ICONS}/sdm-sem.webp` },
    "THE 虎牙道": { color: "#4d4d4d", icon: `${ICONS}/sdm-the_kogadou.webp` },
    "F-LAGS": { color: "#2557d6", icon: `${ICONS}/sdm-flags.webp` },
    Legenders: { color: "#6880a0", icon: `${ICONS}/sdm-legenders.webp` },
    "C.FIRST": { color: "#00a99b", icon: `${ICONS}/sdm-c_first.webp` },
  };

  const EXTRA_GROUP_META = {
    "765 ALLSTARS": {
      label: "765PRO ALLSTARS",
      color: "#f34f6d",
      contrast: "#ffffff",
      icon: `${ICONS}/ml-765pro.webp`,
    },
    初星学园: {
      color: "#ff9800",
      contrast: "#222028",
      icon: "/images/common/franchise-icons/gk.webp",
    },
    "Dearly Stars": {
      color: "#ff79a1",
      contrast: "#ffffff",
      icon: "/images/common/franchise-icons/876.webp",
    },
    "vα-liv": {
      color: "#9b35cc",
      contrast: "#ffffff",
    },
    DIAMANT: {
      color: "#d4af37",
      contrast: "#141318",
      icon: "/images/common/franchise-icons/961.webp",
    },
    "PROJECT LUMINOUS": {
      color: "#e6a83a",
      contrast: "#141318",
    },
  };

  const LANG_KEY = "archive-home-lang";

  function savedLang() {
    try {
      return localStorage.getItem(LANG_KEY) === "jp" ? "jp" : "cn";
    } catch {
      return "cn";
    }
  }

  const state = {
    franchises: [],
    idols: [],
    franchiseMap: new Map(),
    activeFranchise: "765",
    subFilter: "all",
    birthMonth: "",
    cgHideUnvoiced: true,
    mobileSearchOpen: false,
    query: "",
    searchScope: "all",
    lang: savedLang(),
    randomScope: "all",
    lastRandomKey: "",
    hasBirthday: false,
    todayMonth: new Date().getMonth() + 1,
    todayDay: new Date().getDate(),
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    topbar: $("topbar"),
    topbarSearch: $("topbarSearch"),
    mobileSearchToggle: $("mobileSearchToggle"),
    tabs: $("franchiseTabs"),
    searchInput: $("searchInput"),
    searchScopeBtn: $("searchScopeBtn"),
    searchClearBtn: $("searchClearBtn"),
    randomBtn: $("randomBtn"),
    birthdayStrip: $("birthdayStrip"),
    birthdayDateText: $("birthdayDateText"),
    birthdayList: $("birthdayList"),
    heroTitle: $("heroTitle"),
    filterBar: $("filterBar"),
    filterChips: $("filterChips"),
    cgVoicedToggle: $("cgVoicedToggle"),
    monthSelectWrap: $("monthSelectWrap"),
    monthSelect: $("monthSelect"),
    resultCount: $("resultCount"),
    statusBanner: $("statusBanner"),
    idolGrid: $("idolGrid"),
    backTopBtn: $("backTopBtn"),
    encounterDialog: $("encounterDialog"),
    encounterShell: $("encounterShell"),
    encounterBody: $("encounterBody"),
    encounterLinks: $("encounterLinks"),
    encounterClose: $("encounterClose"),
    encounterReroll: $("encounterReroll"),
  };

  function displayName(idol) {
    if (state.lang === "jp") {
      return idol.name || idol.name_cn || idol.idol_id;
    }
    return idol.name_cn || idol.name || idol.idol_id;
  }

  function secondaryName(idol) {
    if (state.lang === "jp") {
      return idol.name_read || idol.name_romaji || (idol.name_cn && idol.name_cn !== idol.name ? idol.name_cn : "");
    }
    if (idol.name && idol.name !== idol.name_cn) return idol.name;
    return idol.name_romaji || idol.name_read || "";
  }

  function displayCv(idol) {
    if (!isVoiced(idol)) return "";
    if (state.lang === "jp") return idol.cv || idol.cv_cn || "";
    return idol.cv_cn || idol.cv || "";
  }

  function groupMeta(idol) {
    const label = idol.group_label;
    if (idol.franchise_id === "cg") return CG_ATTR_META[label];
    if (idol.franchise_id === "ml") return ML_GROUP_META[ALLSTARS_765_IDS.has(idol.idol_id) ? "765AS" : label];
    if (idol.franchise_id === "sc") return SC_UNIT_META[label];
    if (idol.franchise_id === "sdm") return SDM_UNIT_META[label];
    return EXTRA_GROUP_META[label || (idol.franchise_id === "gk" ? "初星学园" : "")];
  }

  function groupKey(idol) {
    if (idol.franchise_id !== "ml") return `group:${idol.group_label}`;
    return ALLSTARS_765_IDS.has(idol.idol_id) ? "ml:as" : `ml:${idol.group_label}`;
  }

  /**
   * 按组合 / 属性分组。名录本身就按剧情站的顺序排，所以取首次出现的先后即可。
   * 筛选按钮和分段标题共用这一份。
   */
  function groupIdols(list) {
    const groups = new Map();
    for (const idol of list) {
      const key = groupKey(idol);
      let group = groups.get(key);
      if (!group) {
        const meta = groupMeta(idol) || {};
        const color = meta.color || idolColor(idol);
        group = {
          key,
          label: meta.label || idol.group_label || (idol.franchise_id === "gk" ? "初星学园" : "其他"),
          color,
          contrast: meta.contrast || contrastColors(color).onColor,
          icon: meta.icon || "",
          iconSquare: idol.franchise_id === "sdm",
          idols: [],
        };
        groups.set(key, group);
      }
      group.idols.push(idol);
    }
    return [...groups.values()];
  }

  /** 个人色；SideM 没有个人色，用组合色 */
  function idolColor(idol) {
    if (isHexColor(idol.color)) return idol.color;
    if (idol.franchise_id === "sdm" && groupMeta(idol)) return groupMeta(idol).color;
    return state.franchiseMap.get(idol.franchise_id)?.color || "#e22b30";
  }

  /** 长名字用小一号的字，尽量一行放完 */
  function nameSizeClass(name) {
    const length = [...name].length;
    if (length >= 12) return " is-xlong";
    return length >= 7 ? " is-long" : "";
  }

  /** 名字太长时在间隔号后面换行 */
  function nameHtml(name) {
    return esc(name).replace(/[·・＝=]/g, "$&<wbr>");
  }

  function isTodayBirthday(idol) {
    return idol.birth_month === state.todayMonth && idol.birth_day === state.todayDay;
  }

  function avatarSrcOf(idol) {
    return assetUrl(idol.avatar_url) || assetUrl(idol.thumb);
  }

  function avatarPosOf(idol) {
    const tr = idol.avatar_transform;
    if (tr && typeof tr.focalX === "number" && typeof tr.focalY === "number") {
      return `${Math.round(tr.focalX * 100)}% ${Math.round(tr.focalY * 100)}%`;
    }
    return idol.avatar_url ? "50% 50%" : "50% 18%";
  }

  function setMobileSearchOpen(open) {
    state.mobileSearchOpen = Boolean(open);
    el.topbar.classList.toggle("is-search-open", state.mobileSearchOpen);
    el.mobileSearchToggle.setAttribute("aria-expanded", state.mobileSearchOpen ? "true" : "false");
    syncTopbarHeight();
  }

  function syncTopbarHeight() {
    if (!el.topbar) return;
    const h = Math.round(el.topbar.getBoundingClientRect().height);
    if (h > 0) document.documentElement.style.setProperty("--topbar-h", `${h}px`);
    syncFilterBar();
  }

  /** 筛选条吸顶时才加底色 */
  function syncFilterBar() {
    const stuck =
      window.scrollY > 0 &&
      el.filterBar.getBoundingClientRect().top <= el.topbar.getBoundingClientRect().bottom + 1;
    el.filterBar.classList.toggle("is-stuck", stuck);
  }

  function syncUrl(push) {
    const params = new URLSearchParams(window.location.search);
    params.set("tab", state.activeFranchise);
    if (state.query.trim()) params.set("q", state.query.trim());
    else params.delete("q");
    const next = `${window.location.pathname}?${params.toString()}`;
    if (push) window.history.pushState({ tab: state.activeFranchise }, "", next);
    else window.history.replaceState({ tab: state.activeFranchise }, "", next);
  }

  let searchTimer = 0;

  function setQuery(value) {
    window.clearTimeout(searchTimer);
    state.query = value;
    el.searchInput.value = value;
    el.searchClearBtn.hidden = !value;
  }

  function isSearchingAll() {
    return state.searchScope === "all" && Boolean(normSearch(state.query));
  }

  function readUrlState() {
    const params = new URLSearchParams(window.location.search);
    const previous = state.activeFranchise;
    const tab = (params.get("tab") || "").trim();
    if (tab && state.franchiseMap.has(tab)) {
      state.activeFranchise = tab;
    } else if (state.franchises.length && !state.franchiseMap.has(state.activeFranchise)) {
      state.activeFranchise = state.franchises[0].franchise_id;
    }
    if (state.activeFranchise !== previous) {
      state.subFilter = "all";
      state.birthMonth = "";
    }
    const q = (params.get("q") || "").trim();
    setQuery(q);
    if (q) setMobileSearchOpen(true);
  }

  function renderBirthdayStrip() {
    const seen = new Set();
    const todayIdols = state.idols.filter((idol) => {
      if (!isTodayBirthday(idol)) return false;
      const dedupKey = normSearch(idol.name_cn || idol.name);
      if (seen.has(dedupKey)) return false;
      seen.add(dedupKey);
      return true;
    });

    state.hasBirthday = todayIdols.length > 0;
    if (!state.hasBirthday) {
      el.birthdayStrip.hidden = true;
      return;
    }
    el.birthdayDateText.textContent = `${state.todayMonth} 月 ${state.todayDay} 日`;
    el.birthdayList.innerHTML = todayIdols
      .map((idol) => {
        const franchise = state.franchiseMap.get(idol.franchise_id);
        const detail = safeUrl(idol.detail_url);
        const thumb = avatarSrcOf(idol);
        const fallbackThumb = assetUrl(idol.thumb);
        const color = idolColor(idol);
        return `
          <a class="birthday-pill" href="${esc(detail)}" style="--pill-color:${esc(color)}">
            ${thumb ? `<img src="${esc(thumb)}"${fallbackThumb && fallbackThumb !== thumb ? ` data-fallback="${esc(fallbackThumb)}"` : ""} alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
            <span>${esc(displayName(idol))}</span>
            <small>${esc(franchise?.short_name || idol.franchise_id)}</small>
          </a>
        `;
      })
      .join("");
  }

  function renderTabs({ scrollActive = false } = {}) {
    const counts = new Map();
    for (const idol of state.idols) {
      counts.set(idol.franchise_id, (counts.get(idol.franchise_id) || 0) + 1);
    }
    el.tabs.innerHTML = state.franchises
      .map((f) => {
        const fid = f.franchise_id;
        const selected = fid === state.activeFranchise && !isSearchingAll();
        const meta = FRANCHISE_META[fid] || {};
        const color = meta.tabColor || (isHexColor(f.color) ? f.color : "#e22b30");
        const contrast = meta.tabContrast || contrastColors(color).onColor;
        const icon = assetUrl(meta.icon || "");
        const label = f.name_cn || f.short_name || fid;
        return `
          <button
            type="button"
            class="franchise-tab"
            role="tab"
            data-franchise-tab="${esc(fid)}"
            aria-selected="${selected ? "true" : "false"}"
            aria-label="${esc(label)}"
            title="${esc(label)}"
            style="--tab-color:${esc(color)};--tab-contrast:${esc(contrast)}"
          >
            <span class="tab-icon-wrap" aria-hidden="true">
              ${
                icon
                  ? `<img class="tab-icon" src="${esc(icon)}" alt="">`
                  : `<span class="tab-dot"></span>`
              }
            </span>
            <span class="tab-label is-full">${esc(label)}</span>
            <span class="tab-label is-short">${esc(meta.shortLabel || label)}</span>
            <span class="tab-count">${counts.get(fid) || 0}</span>
          </button>
        `;
      })
      .join("");

    if (scrollActive) {
      const activeBtn = el.tabs.querySelector('[aria-selected="true"]');
      if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
        activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }
  }

  /** 全站搜索不属于任何企划，这时不亮选中的企划 */
  function syncTabSelection(isGlobalSearch) {
    el.tabs.querySelectorAll("[data-franchise-tab]").forEach((btn) => {
      const selected = !isGlobalSearch && btn.dataset.franchiseTab === state.activeFranchise;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
    });
  }

  function franchiseIdols(fid) {
    return state.idols.filter((idol) => idol.franchise_id === fid);
  }

  function renderHero(isGlobalSearch, count) {
    el.birthdayStrip.hidden = isGlobalSearch || !state.hasBirthday;
    if (isGlobalSearch) {
      el.heroTitle.textContent = `全站检索：「${state.query.trim()}」`;
      const total = document.createElement("small");
      total.className = "hero-count";
      total.textContent = `${count} 位`;
      el.heroTitle.append(" ", total);
      return;
    }

    const fid = state.activeFranchise;
    el.heroTitle.textContent = FRANCHISE_META[fid]?.title || state.franchiseMap.get(fid)?.name_cn || fid;
  }

  function buildSubFilters(fid, list) {
    const baseList = fid === "cg" && state.cgHideUnvoiced ? list.filter(isVoiced) : list;
    const chips = [{ key: "all", label: "全部", count: baseList.length }];
    const groups = groupIdols(baseList);
    if (groups.length > 1) {
      chips.push(...groups.map(({ idols, ...group }) => ({ ...group, count: idols.length })));
    }

    const thisMonthCnt = baseList.filter((x) => x.birth_month === state.todayMonth).length;
    if (thisMonthCnt > 0) {
      chips.push({
        key: "bday:month",
        label: `${state.todayMonth} 月寿星`,
        count: thisMonthCnt,
        color: "#e58e26",
        contrast: "#222028",
      });
    }
    return chips;
  }

  function renderSubFilters(isGlobalSearch) {
    el.filterBar.hidden = isGlobalSearch;
    if (isGlobalSearch) return;
    const fid = state.activeFranchise;
    const list = franchiseIdols(fid);
    const chips = buildSubFilters(fid, list);
    if (!chips.some((c) => c.key === state.subFilter)) {
      state.subFilter = "all";
    }
    const showCgVoiced = fid === "cg";
    el.cgVoicedToggle.hidden = !showCgVoiced;
    if (showCgVoiced) {
      el.cgVoicedToggle.setAttribute("aria-pressed", state.cgHideUnvoiced ? "true" : "false");
      el.cgVoicedToggle.textContent = state.cgHideUnvoiced ? "展示未付声" : "隐藏未付声";
    }
    el.monthSelectWrap.hidden = fid !== "cg" && fid !== "ml" && fid !== "sdm" && fid !== "sc";
    el.monthSelect.value = state.birthMonth;

    const hadFocus = el.filterChips.contains(document.activeElement);
    el.filterChips.innerHTML = chips
      .map((chip) => {
        const active = chip.key === state.subFilter;
        const hasIcon = Boolean(chip.icon);
        const iconSrc = assetUrl(chip.icon || "");
        const styleParts = [];
        if (chip.color) styleParts.push(`--chip-color:${chip.color}`);
        if (chip.contrast) styleParts.push(`--chip-contrast:${chip.contrast}`);
        return `
          <button
            type="button"
            class="filter-chip${hasIcon ? " has-icon" : ""}${chip.iconSquare ? " is-square-icon" : ""}"
            data-subfilter="${esc(chip.key)}"
            aria-pressed="${active ? "true" : "false"}"
            aria-label="${esc(chip.label)} (${chip.count})"
            title="${esc(chip.label)} (${chip.count})"
            ${styleParts.length ? `style="${esc(styleParts.join(";"))}"` : ""}
          >
            ${
              hasIcon
                ? `<span class="chip-icon-wrap" aria-hidden="true"><img class="chip-icon" src="${esc(iconSrc)}" alt=""></span>`
                : chip.color
                  ? `<span class="chip-dot" aria-hidden="true"></span>`
                  : ""
            }
            <span class="chip-label">${esc(chip.label)}</span>
            <span class="chip-count">${chip.count}</span>
          </button>
        `;
      })
      .join("");

    // 手机上筛选条可以左右滑，选中的要留在看得见的地方
    const active = el.filterChips.querySelector('[aria-pressed="true"]');
    if (!active) return;
    if (hadFocus) active.focus({ preventScroll: true });
    const box = el.filterChips.getBoundingClientRect();
    const chip = active.getBoundingClientRect();
    if (chip.left < box.left) el.filterChips.scrollLeft -= box.left - chip.left + 8;
    else if (chip.right > box.right - 14) el.filterChips.scrollLeft += chip.right - box.right + 22;
  }

  function filteredIdols(isGlobalSearch) {
    const query = parseQuery(state.query);
    const pool = isGlobalSearch ? state.idols : franchiseIdols(state.activeFranchise);
    const ranks = new Map();

    const out = pool.filter((idol) => {
      if (query.text) {
        const rank = matchRank(idol, query);
        if (rank < 0) return false;
        ranks.set(idol, rank);
      }
      if (isGlobalSearch) return true;

      if (state.activeFranchise === "cg" && state.cgHideUnvoiced && !isVoiced(idol)) return false;
      if (state.subFilter === "bday:month") {
        if (idol.birth_month !== state.todayMonth) return false;
      } else if (state.subFilter !== "all" && groupKey(idol) !== state.subFilter) {
        return false;
      }
      if (state.birthMonth && String(idol.birth_month || "") !== state.birthMonth) return false;
      return true;
    });

    return query.text ? out.sort((a, b) => ranks.get(a) - ranks.get(b)) : out;
  }

  function renderGrid() {
    const isGlobalSearch = isSearchingAll();
    // 先整理筛选项：换企划后失效的筛选要在取名单之前复位
    renderSubFilters(isGlobalSearch);
    const items = filteredIdols(isGlobalSearch);
    renderHero(isGlobalSearch, items.length);
    syncTabSelection(isGlobalSearch);
    syncFilterBar();

    el.resultCount.textContent = `${items.length} 位`;

    if (!items.length) {
      el.statusBanner.hidden = false;
      const cgHint =
        !isGlobalSearch && state.activeFranchise === "cg" && state.cgHideUnvoiced
          ? "（当前已隐藏未付声偶像，可点上方「展示未付声」查看）"
          : "";
      el.statusBanner.textContent = state.query.trim()
        ? `没有找到与「${state.query.trim()}」匹配的偶像${cgHint}，试试换个关键词或切换「全站」搜索。`
        : `当前筛选条件下暂无偶像${cgHint}。`;
      el.idolGrid.innerHTML = "";
      return;
    }

    el.statusBanner.hidden = true;
    // 搜索和按生日筛选时人比较散，不分段
    const sectioned = !state.query.trim() && !state.birthMonth && state.subFilter !== "bday:month";
    el.idolGrid.innerHTML = sectioned
      ? groupIdols(items).map(sectionHtml).join("")
      : `<div class="idol-grid">${items.map((idol) => cardHtml(idol, { isGlobalSearch })).join("")}</div>`;
  }

  function sectionHtml(group, index) {
    const icon = assetUrl(group.icon);
    return `
      <section class="idol-section" style="--group-color:${esc(group.color)}" aria-labelledby="idolSection${index}">
        <div class="section-head">
          <span class="section-bar" aria-hidden="true"></span>
          ${icon ? `<span class="section-icon${group.iconSquare ? " is-square" : ""}" aria-hidden="true"><img src="${esc(icon)}" alt=""></span>` : ""}
          <h2 class="section-title" id="idolSection${index}">${esc(group.label)}</h2>
          <span class="section-count">${group.idols.length} 位</span>
        </div>
        <div class="idol-grid">${group.idols.map((idol) => cardHtml(idol, { sectioned: true })).join("")}</div>
      </section>
    `;
  }

  function cardHtml(idol, { sectioned = false, isGlobalSearch = false }) {
    const tag = sectioned ? "h3" : "h2";
    const franchise = state.franchiseMap.get(idol.franchise_id);
    const rawColor = idolColor(idol);
    const c = contrastColors(rawColor);
    const detail = safeUrl(idol.detail_url);
    const story = safeUrl(idol.story_url);
    const avatar = avatarSrcOf(idol);
    const fallbackThumb = assetUrl(idol.thumb);
    const imgPos = avatarPosOf(idol);
    const name = displayName(idol);
    const bdayToday = isTodayBirthday(idol);

    // 分段时标题已经写明组合，头像上不再贴标签
    let topTag = "";
    if (isGlobalSearch) {
      topTag = `<span class="card-tag" style="--tag-color:${esc(franchise?.color || rawColor)}"><span class="card-tag-dot" aria-hidden="true"></span>${esc(franchise?.short_name || idol.franchise_id)}</span>`;
    } else if (!sectioned && idol.franchise_id === "va" && idol.group_label) {
      const isLive = idol.group_label.toLowerCase().includes("liv");
      topTag = `<span class="card-tag is-desktop-only${isLive ? " is-live" : ""}" style="--tag-color:${esc(isLive ? "#33e6c5" : "#ffd166")}"><span class="card-tag-dot" aria-hidden="true"></span>${esc(idol.group_label)}</span>`;
    } else if (!sectioned && idol.group_label && ["ml", "sc", "sdm", "961"].includes(idol.franchise_id)) {
      // 灰姑娘头像自带属性图标，不再加标签
      const meta = groupMeta(idol);
      topTag = `<span class="card-tag is-desktop-only" style="--tag-color:${esc(meta?.color || rawColor)}"><span class="card-tag-dot" aria-hidden="true"></span>${esc(meta?.label || idol.group_label)}</span>`;
    }

    const styleAttr = `--card-color:${c.color};--card-ink:${c.ink};--card-on-color:${c.onColor};--img-pos:${imgPos}`;

    return `
      <article class="idol-card${story ? " has-story" : ""}" data-card-franchise="${esc(idol.franchise_id)}" style="${esc(styleAttr)}">
        <a class="card-main-link" href="${esc(detail)}">
          <div class="card-media">
            ${topTag}
            ${bdayToday ? `<span class="card-bday-mark">🎂 寿星</span>` : ""}
            ${
              avatar
                ? `<img src="${esc(avatar)}"${fallbackThumb && fallbackThumb !== avatar ? ` data-fallback="${esc(fallbackThumb)}"` : ""} alt="${esc(name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
                : `<div class="card-media-fallback" aria-hidden="true">${esc(name.slice(0, 1))}</div>`
            }
          </div>
          <div class="card-body">
            <div class="card-name-row">
              <span class="card-color-swatch" aria-hidden="true"></span>
              <${tag} class="card-name${nameSizeClass(name)}"${state.lang === "jp" ? ' lang="ja"' : ""}>${nameHtml(name)}</${tag}>
            </div>
          </div>
        </a>
        ${
          story
            ? `<div class="card-footer"><a class="card-story-link" ${outboundLinkAttrs(story, { newTab: true })} aria-label="${esc(name)}的剧情">剧情<span aria-hidden="true"> ↗</span></a></div>`
            : ""
        }
      </article>
    `;
  }

  /** 往下翻了以后再换筛选，回到名录开头 */
  function scrollToListTop() {
    const covered = el.topbar.offsetHeight + el.filterBar.offsetHeight + 8;
    const top = window.scrollY + el.idolGrid.getBoundingClientRect().top - covered;
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  }

  function applyFranchiseTheme(fid, { push = true } = {}) {
    if (!state.franchiseMap.has(fid)) return;
    if (isSearchingAll()) {
      setQuery("");
      setMobileSearchOpen(false);
    }
    state.activeFranchise = fid;
    state.subFilter = "all";
    state.birthMonth = "";
    document.body.dataset.franchise = fid;
    renderTabs({ scrollActive: true });
    renderGrid();
    syncUrl(push);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openEncounter(idol) {
    if (!idol) return;
    const franchise = state.franchiseMap.get(idol.franchise_id);
    const rawColor = idolColor(idol);
    const c = contrastColors(rawColor);
    const detail = safeUrl(idol.detail_url);
    const story = safeUrl(idol.story_url);
    const avatar = avatarSrcOf(idol);
    const fallbackThumb = assetUrl(idol.thumb);
    const imgPos = avatarPosOf(idol);
    const name = displayName(idol);
    const sub = secondaryName(idol);
    const cv = displayCv(idol);

    el.encounterShell.style.setProperty("--enc-color", c.color || rawColor);
    el.encounterShell.style.setProperty("--enc-on-color", c.onColor);
    el.encounterShell.style.setProperty("--img-pos", imgPos);

    el.encounterBody.innerHTML = `
      <div class="encounter-portrait">
        ${
          avatar
            ? `<img src="${esc(avatar)}"${fallbackThumb && fallbackThumb !== avatar ? ` data-fallback="${esc(fallbackThumb)}"` : ""} alt="${esc(name)}" referrerpolicy="no-referrer">`
            : `<div class="card-media-fallback" aria-hidden="true">${esc(name.slice(0, 1))}</div>`
        }
      </div>
      <div class="encounter-info">
        <span class="encounter-franchise">${esc(franchise?.name_cn || idol.franchise_id)}${(groupMeta(idol)?.label || idol.group_label) ? ` · ${esc(groupMeta(idol)?.label || idol.group_label)}` : ""}</span>
        <h2 class="encounter-name" id="encounterName">${esc(name)}</h2>
        <p class="encounter-sub">${esc([sub, cv ? `CV ${cv}` : ""].filter(Boolean).join(" · "))}</p>
        <p class="encounter-excerpt">${esc(idol.excerpt_cn || "点击下方按钮进入个人档案，查看完整资料、立绘与语音介绍。")}</p>
      </div>
    `;

    el.encounterLinks.innerHTML = `
      ${story ? `<a class="encounter-secondary" ${outboundLinkAttrs(story, { newTab: true })}>剧情 ↗</a>` : ""}
      <a class="encounter-primary" href="${esc(detail)}">进入个人页 →</a>
    `;

    if (!el.encounterDialog.open) {
      el.encounterDialog.showModal();
    }
  }

  function pickRandomIdol() {
    let pool = state.idols;
    if (state.randomScope === "current") {
      pool = franchiseIdols(state.activeFranchise);
    } else if (state.randomScope === "other") {
      pool = state.idols.filter((idol) => {
        if (idol.franchise_id === state.activeFranchise) return false;
        // 765 本家 13 人在 765 与 ml 各有一份档案：互看“其他企划”时不抽回同一批本家偶像
        if (state.activeFranchise === "765" && idol.franchise_id === "ml" && ALLSTARS_765_IDS.has(idol.idol_id)) return false;
        if (state.activeFranchise === "ml" && idol.franchise_id === "765" && ALLSTARS_765_IDS.has(idol.idol_id)) return false;
        // 其他企划池里同样对 765/ml 重叠本家去重，避免双倍抽中权重
        if (state.activeFranchise !== "765" && state.activeFranchise !== "ml" && idol.franchise_id === "ml" && ALLSTARS_765_IDS.has(idol.idol_id)) return false;
        return true;
      });
    } else {
      // 全站随机：765 与 ml 重叠的 13 位本家角色只计一次权重
      pool = state.idols.filter((idol) => !(idol.franchise_id === "ml" && ALLSTARS_765_IDS.has(idol.idol_id)));
    }
    if (!pool.length) pool = state.idols;
    if (!pool.length) return null;
    if (pool.length > 1 && state.lastRandomKey) {
      const filtered = pool.filter((idol) => idol.key !== state.lastRandomKey);
      if (filtered.length) pool = filtered;
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    state.lastRandomKey = picked?.key || "";
    return picked;
  }

  function bindEvents() {
    el.tabs.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-franchise-tab]");
      if (!btn) return;
      const fid = btn.dataset.franchiseTab;
      if (fid && (fid !== state.activeFranchise || isSearchingAll())) {
        applyFranchiseTheme(fid, { push: true });
      }
    });

    el.tabs.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const idx = state.franchises.findIndex((f) => f.franchise_id === state.activeFranchise);
      if (idx < 0) return;
      event.preventDefault();
      const nextIdx = (idx + (event.key === "ArrowRight" ? 1 : -1) + state.franchises.length) % state.franchises.length;
      const nextFid = state.franchises[nextIdx].franchise_id;
      applyFranchiseTheme(nextFid, { push: true });
      const nextBtn = el.tabs.querySelector(`[data-franchise-tab="${CSS.escape(nextFid)}"]`);
      nextBtn?.focus();
    });

    el.mobileSearchToggle.addEventListener("click", () => {
      const next = !state.mobileSearchOpen;
      setMobileSearchOpen(next);
      if (next) {
        el.searchInput.focus();
      }
    });

    el.filterChips.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-subfilter]");
      if (!btn) return;
      state.subFilter = btn.dataset.subfilter || "all";
      // 「本月寿星」和「生日月」二选一，免得互相矛盾筛成空的
      if (state.subFilter === "bday:month") state.birthMonth = "";
      renderGrid();
      scrollToListTop();
    });

    el.cgVoicedToggle.addEventListener("click", () => {
      state.cgHideUnvoiced = !state.cgHideUnvoiced;
      renderGrid();
    });

    syncTopbarHeight();
    window.addEventListener("resize", syncTopbarHeight, { passive: true });
    if (typeof ResizeObserver === "function" && el.topbar) {
      new ResizeObserver(syncTopbarHeight).observe(el.topbar);
    }

    el.monthSelect.addEventListener("change", () => {
      state.birthMonth = el.monthSelect.value;
      if (state.birthMonth && state.subFilter === "bday:month") state.subFilter = "all";
      renderGrid();
      scrollToListTop();
    });

    el.searchInput.addEventListener("input", () => {
      state.query = el.searchInput.value;
      el.searchClearBtn.hidden = !state.query;
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        renderGrid();
        syncUrl(false);
      }, 90);
    });

    el.searchClearBtn.addEventListener("click", () => {
      setQuery("");
      renderGrid();
      syncUrl(false);
      el.searchInput.focus();
    });

    el.searchScopeBtn.addEventListener("click", () => {
      state.searchScope = state.searchScope === "all" ? "current" : "all";
      el.searchScopeBtn.dataset.scope = state.searchScope;
      el.searchScopeBtn.textContent = state.searchScope === "all" ? "全站" : "当前";
      if (state.query.trim()) renderGrid();
    });
    el.searchScopeBtn.dataset.scope = state.searchScope;

    const syncLang = () => {
      document.body.dataset.lang = state.lang;
      document.querySelectorAll("[data-lang-choice]").forEach((b) => {
        b.setAttribute("aria-pressed", b.dataset.langChoice === state.lang ? "true" : "false");
      });
    };
    syncLang();
    document.querySelectorAll("[data-lang-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextLang = btn.dataset.langChoice === "jp" ? "jp" : "cn";
        if (nextLang === state.lang) return;
        state.lang = nextLang;
        try {
          localStorage.setItem(LANG_KEY, nextLang);
        } catch {
          /* 存不了就只在本页生效 */
        }
        syncLang();
        renderBirthdayStrip();
        renderGrid();
      });
    });

    el.randomBtn.addEventListener("click", () => {
      openEncounter(pickRandomIdol());
    });
    el.encounterReroll.addEventListener("click", () => {
      openEncounter(pickRandomIdol());
    });
    el.encounterClose.addEventListener("click", () => {
      el.encounterDialog.close();
    });
    el.encounterDialog.addEventListener("click", (event) => {
      if (event.target === el.encounterDialog) el.encounterDialog.close();
    });
    document.querySelectorAll("[data-random-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextScope = btn.dataset.randomScope;
        state.randomScope =
          nextScope === "current" || nextScope === "other" ? nextScope : "all";
        document.querySelectorAll("[data-random-scope]").forEach((b) => {
          b.setAttribute("aria-pressed", b.dataset.randomScope === state.randomScope ? "true" : "false");
        });
        openEncounter(pickRandomIdol());
      });
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (el.encounterDialog.open) return;
      event.preventDefault();
      setMobileSearchOpen(true);
      el.searchInput.focus();
      el.searchInput.select();
    });

    // 头像失败时换成立绘缩略图，再不行显示名字首字
    document.addEventListener(
      "error",
      (event) => {
        const img = event.target;
        if (!(img instanceof HTMLImageElement)) return;
        const fb = img.dataset.fallback;
        if (fb) {
          delete img.dataset.fallback;
          img.src = fb;
          return;
        }
        const wrap = img.parentElement;
        if (!wrap || !wrap.classList.contains("card-media") || wrap.querySelector(".card-media-fallback")) return;
        const fallback = document.createElement("div");
        fallback.className = "card-media-fallback";
        fallback.setAttribute("aria-hidden", "true");
        fallback.textContent = (img.alt || "★").slice(0, 1);
        img.replaceWith(fallback);
      },
      true
    );

    const updateTopBtn = () => {
      el.backTopBtn.hidden = window.scrollY < 320;
      syncFilterBar();
    };
    window.addEventListener("scroll", updateTopBtn, { passive: true });
    el.backTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    window.addEventListener("popstate", () => {
      readUrlState();
      document.body.dataset.franchise = state.activeFranchise;
      renderTabs({ scrollActive: true });
      renderGrid();
    });

    // 从浏览器后退缓存（bfcache）恢复时校验远端 CSS 版本，发现站点已发版则自动刷新换新
    window.addEventListener("pageshow", async (event) => {
      if (!event.persisted) return;
      try {
        const curLink = document.querySelector('link[rel="stylesheet"][href*="home/site.css"]');
        const curVer = curLink?.getAttribute("href")?.match(/[?&]v=([^&]+)/)?.[1] || "";
        if (!curVer) return;
        const res = await fetch(window.location.href, { cache: "no-store", headers: { Accept: "text/html" } });
        if (!res.ok) return;
        const html = await res.text();
        const latestVer = html.match(/home\/site\.css\?v=([^"'&\s]+)/)?.[1] || "";
        if (latestVer && latestVer !== curVer) {
          window.location.reload();
        }
      } catch {}
    });
  }

  function initHomeTheme() {
    const THEME_KEY = "idol-profile-theme-pref";
    const LEGACY_THEME_KEY = "idol-profile-theme";
    const root = document.documentElement;
    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const btn = document.getElementById("themeToggleBtn");

    try {
      localStorage.removeItem(LEGACY_THEME_KEY);
    } catch {}

    function readPref() {
      try {
        const value = localStorage.getItem(THEME_KEY);
        return value === "dark" || value === "light" || value === "auto" ? value : "auto";
      } catch {
        return "auto";
      }
    }

    function apply(pref = readPref()) {
      const normalized = pref === "dark" || pref === "light" ? pref : "auto";
      const dark = normalized === "dark" || (normalized === "auto" && darkQuery.matches);
      const scheme = dark ? "dark" : "only light";
      root.dataset.themePref = normalized;
      root.dataset.theme = dark ? "dark" : "light";
      root.style.colorScheme = scheme;
      let meta = document.querySelector('meta[name="color-scheme"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "color-scheme";
        document.head?.append(meta);
      }
      meta.content = scheme;
      if (btn) {
        const metaMap = {
          auto: { icon: "◐\uFE0E", text: "自动", title: `主题：跟随系统（当前${dark ? "黑夜" : "日间"}），点击切日间` },
          light: { icon: "☀\uFE0E", text: "日间", title: "主题：日间模式，点击切黑夜" },
          dark: { icon: "☾\uFE0E", text: "黑夜", title: "主题：黑夜模式，点击切跟随系统" },
        };
        const info = metaMap[normalized];
        btn.setAttribute("aria-pressed", String(dark));
        btn.setAttribute("aria-label", info.title);
        btn.title = info.title;
        btn.innerHTML = `<span aria-hidden="true">${info.icon}</span><span class="theme-label">${info.text}</span>`;
      }
    }

    apply();

    btn?.addEventListener("click", () => {
      const current = readPref();
      const next = current === "auto" ? "light" : current === "light" ? "dark" : "auto";
      try {
        if (next === "auto") localStorage.removeItem(THEME_KEY);
        else localStorage.setItem(THEME_KEY, next);
      } catch {}
      apply(next);
    });

    darkQuery.addEventListener?.("change", () => {
      if (readPref() === "auto") apply("auto");
    });
  }

  async function init() {
    initHomeTheme();
    bindEvents();
    try {
      const response = await fetch(apiPath("/api/idols"), { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();

      state.franchises = Array.isArray(data.franchises) ? data.franchises : [];
      state.franchiseMap = new Map(state.franchises.map((f) => [f.franchise_id, f]));
      state.idols = (Array.isArray(data.idols) ? data.idols : []).map(prepareIdol);

      const homeLink = document.querySelector("[data-info-home-link]");
      if (homeLink && data.info_home_url && !outboundNavigationDisabled()) {
        const safeHome = safeUrl(data.info_home_url);
        if (safeHome) homeLink.setAttribute("href", safeHome);
      }

      readUrlState();
      document.body.dataset.franchise = state.activeFranchise;
      renderBirthdayStrip();
      renderTabs({ scrollActive: true });
      renderGrid();
      syncTopbarHeight();
    } catch (error) {
      el.statusBanner.hidden = false;
      el.statusBanner.textContent = `档案目录加载失败（${error instanceof Error ? error.message : "网络错误"}），请刷新重试。`;
    }
  }

  init();
})();
