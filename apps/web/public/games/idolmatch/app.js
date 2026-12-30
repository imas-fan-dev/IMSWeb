import {
  CHARACTERS,
  CHARACTER_MAP,
  CHAPTERS,
  CHAPTER_MAP,
  TONES,
  RULES,
  GUIDE_TIPS,
} from './content.js';
import { LEVELS, LEVEL_MAP, CHAPTER_LEVELS, GAME_STATS } from './levels.js';
import { MatchGame, SPECIAL_META } from './game-core.js';
import { AudioDirector } from './audio.js';
import { AccountClient, accountErrorMessage } from './account.js';
import {
  GUEST_NAME_MAX,
  LEADERBOARD_SIZE,
  guestEntryOf,
  guestNeedsName,
  loadLeaderboard,
  rankedLeaderboard,
  recordLeaderboardResult,
  saveLeaderboard,
  setGuestName,
  syncAccountName,
} from './leaderboard.js';

const STORAGE_KEY = 'idol-match-save-v1';
const MAX_LEVEL = LEVELS.length;
const MAX_STARS = MAX_LEVEL * 3;
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const imsAccountRegisterUrl = (() => {
  try {
    // srcdoc iframe 的 location 是 about:srcdoc，但 document.baseURI 已继承父页面的源。
    const base = new URL(document.baseURI);
    if (/(^|\.)idol-master\.top$/.test(base.hostname)) return '/account/register';
  } catch {
    /* 无法解析时退回正式站注册页 */
  }
  return 'https://idol-master.top/account/register';
})();

const refs = {
  homeView: document.getElementById('homeView'),
  gameView: document.getElementById('gameView'),
  modalRoot: document.getElementById('modalRoot'),
  toastRoot: document.getElementById('toastRoot'),
  srAnnouncer: document.getElementById('srAnnouncer'),
  siteHeader: document.getElementById('siteHeader'),
  main: document.getElementById('main'),
  themeToggle: document.getElementById('themeToggle'),
  themeIconUse: document.getElementById('themeIconUse'),
  soundToggle: document.getElementById('soundToggle'),
  soundIconUse: document.getElementById('soundIconUse'),
  headerPlayBtn: document.getElementById('headerPlayBtn'),
  headerPlayLabel: document.getElementById('headerPlayLabel'),
  themeColorMeta: document.querySelector('meta[name="theme-color"]'),
};

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
const pad2 = (value) => String(value).padStart(2, '0');
const fmt = (value) => Number(value).toLocaleString('zh-CN');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const prefersReducedMotion = () => reducedMotionQuery.matches;
const icon = (name, extra = '') =>
  `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

function charImage(id, cls = 'char-art', opts = {}) {
  const character = CHARACTER_MAP[id];
  const { eager = false, alt = '' } = opts;
  return `<img class="${cls}" src="assets/characters/${id}.webp" width="${character.w}" height="${character.h}" alt="${esc(alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" draggable="false">`;
}

function goalFullText(goal) {
  switch (goal.kind) {
    case 'score':
      return `达到 ${fmt(goal.target)} 分`;
    case 'collect':
      return `收集 ${CHARACTER_MAP[goal.type].name} ×${goal.target}`;
    case 'ice':
      return `融化解锁 ${goal.target} 块冰`;
    case 'box':
      return `敲开 ${goal.target} 个应援箱`;
    default:
      return '';
  }
}

function goalLabelHtml(goal) {
  switch (goal.kind) {
    case 'score':
      return '目标分数';
    case 'collect':
      return `收集 ${esc(CHARACTER_MAP[goal.type].name)}`;
    case 'ice':
      return '融化解锁冰块';
    case 'box':
      return '敲开应援箱';
    default:
      return '';
  }
}

function goalIconHtml(goal) {
  switch (goal.kind) {
    case 'score':
      return icon('star', 'icon-fill');
    case 'collect':
      return `<img class="goal-thumb" src="assets/characters/${goal.type}.webp" width="${CHARACTER_MAP[goal.type].w}" height="${CHARACTER_MAP[goal.type].h}" alt="" draggable="false">`;
    case 'ice':
      return icon('ice');
    case 'box':
      return icon('box');
    default:
      return '';
  }
}

function goalInlineHtml(goal) {
  const title = esc(goalFullText(goal));
  switch (goal.kind) {
    case 'score':
      return `<span class="goal-mini" title="${title}">${icon('star', 'icon-fill')}<span>${fmt(goal.target)} 分</span></span>`;
    case 'collect': {
      const c = CHARACTER_MAP[goal.type];
      return `<span class="goal-mini" title="${title}"><img src="assets/characters/${c.id}.webp" width="${c.w}" height="${c.h}" alt="" draggable="false"><span>${esc(c.name)} ×${goal.target}</span></span>`;
    }
    case 'ice':
      return `<span class="goal-mini" title="${title}">${icon('ice')}<span>冰 ×${goal.target}</span></span>`;
    case 'box':
      return `<span class="goal-mini" title="${title}">${icon('box')}<span>箱 ×${goal.target}</span></span>`;
    default:
      return '';
  }
}

function starsHTML(earned, total = 3) {
  return Array.from({ length: total }, (_, index) => {
    const on = index < earned;
    return `<span class="star ${on ? 'is-on' : ''}" aria-hidden="true">${icon('star')}</span>`;
  }).join('');
}

function comboHeadline(combo) {
  if (combo <= 1) return '好拍！';
  if (combo === 2) return '连击 ×2';
  if (combo === 3) return '精彩连击 ×3';
  if (combo === 4) return '星光四溢 ×4';
  if (combo === 5) return '全场沸腾 ×5';
  return `星光爆发 ×${combo}`;
}

// ---------------------------------------------------------------------------
// 本地存档
// ---------------------------------------------------------------------------

function defaultProgress() {
  return {
    v: 1,
    unlocked: 1,
    records: {},
    settings: { theme: 'system', sfx: true, music: true },
    tutorialSeen: false,
  };
}

function sanitizeProgress(raw) {
  const progress = defaultProgress();
  if (raw && typeof raw === 'object') {
    const unlocked = Number(raw.unlocked);
    if (Number.isFinite(unlocked)) progress.unlocked = clamp(Math.floor(unlocked), 1, MAX_LEVEL);
    progress.tutorialSeen = Boolean(raw.tutorialSeen);
    if (raw.settings && typeof raw.settings === 'object') {
      const s = raw.settings;
      progress.settings.theme = ['system', 'light', 'dark'].includes(s.theme) ? s.theme : 'system';
      progress.settings.sfx = s.sfx !== false;
      progress.settings.music = s.music !== false;
    }
    if (raw.records && typeof raw.records === 'object') {
      let maxCleared = 0;
      for (let id = 1; id <= MAX_LEVEL; id += 1) {
        const record = raw.records[id] ?? raw.records[String(id)];
        if (!record || typeof record !== 'object') continue;
        const stars = clamp(Math.floor(Number(record.stars) || 1), 1, 3);
        const bestScore = Math.max(0, Math.floor(Number(record.bestScore) || 0));
        const maxCombo = Math.max(0, Math.floor(Number(record.maxCombo) || 0));
        progress.records[id] = {
          cleared: true,
          stars,
          bestScore,
          maxCombo,
          clearedAt: Number(record.clearedAt) || null,
        };
        maxCleared = Math.max(maxCleared, id);
      }
      progress.unlocked = Math.max(progress.unlocked, Math.min(MAX_LEVEL, maxCleared + 1));
    }
  }
  return progress;
}

function loadProgress() {
  try {
    return sanitizeProgress(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return defaultProgress();
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
  } catch {
    /* 隐私模式 / 存储被禁用时仍可正常游玩，只是不持久化 */
  }
}

const state = {
  progress: loadProgress(),
  leaderboard: loadLeaderboard(),
  account: null,
  accountStatus: 'checking',
  accountError: '',
  chapterFilter: 'all',
  view: 'home',
  homeScrollY: 0,
  pendingHomeTarget: null,
  modal: null,
  lastHomeFocus: null,
};
const audio = new AudioDirector(state.progress.settings);
const accountClient = new AccountClient();
let activeSession = null;
let sessionSerial = 0;
let homeBuilt = false;
let fitRaf = 0;

const records = () => state.progress.records;
const recordOf = (levelId) => state.progress.records[levelId] ?? null;
const clearedCount = () => Object.keys(state.progress.records).length;
const totalStars = () =>
  Object.values(state.progress.records).reduce((sum, record) => sum + (record?.stars || 0), 0);
const isUnlocked = (levelId) => levelId <= state.progress.unlocked;

function currentLevelId() {
  for (const level of LEVELS) {
    if (!state.progress.records[level.id]) return level.id;
  }
  return MAX_LEVEL;
}

function recordWin(levelId, stars, score, maxCombo) {
  const previous = state.progress.records[levelId] ?? null;
  const previousBest = previous?.bestScore ?? 0;
  const nextRecord = {
    cleared: true,
    stars: Math.max(previous?.stars ?? 0, stars),
    bestScore: Math.max(previousBest, score),
    maxCombo: Math.max(previous?.maxCombo ?? 0, maxCombo),
    clearedAt: previous?.clearedAt ?? Date.now(),
    lastPlayedAt: Date.now(),
  };
  state.progress.records[levelId] = nextRecord;
  state.progress.unlocked = Math.max(
    state.progress.unlocked,
    Math.min(MAX_LEVEL, levelId + 1),
  );
  saveProgress();
  return { isNewBest: !previous || score > previousBest, previousBest, record: nextRecord };
}

// ---------------------------------------------------------------------------
// 主题 / 声音按钮
// ---------------------------------------------------------------------------

function effectiveTheme() {
  const pref = state.progress.settings.theme;
  if (pref === 'light' || pref === 'dark') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme() {
  const theme = effectiveTheme();
  document.documentElement.dataset.theme = theme;
  refs.themeIconUse.setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');
  const label = theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
  refs.themeToggle.setAttribute('aria-label', label);
  refs.themeToggle.title = label;
  refs.themeColorMeta.setAttribute('content', theme === 'dark' ? '#0c0d11' : '#faf8f5');
}

function soundIsOn() {
  return Boolean(state.progress.settings.sfx || state.progress.settings.music);
}

function updateHeaderSound() {
  const on = soundIsOn();
  const label = on ? '静音全部声音（音效与音乐）' : '开启音效与音乐';
  refs.soundIconUse.setAttribute('href', on ? '#i-volume' : '#i-mute');
  refs.soundToggle.setAttribute('aria-pressed', String(on));
  refs.soundToggle.setAttribute('aria-label', label);
  refs.soundToggle.title = label;
}

function syncMusicWanted() {
  const wanted = Boolean(
    state.progress.settings.music &&
      activeSession &&
      state.view === 'game' &&
      !activeSession.finished &&
      !activeSession.aborted,
  );
  audio.setMusicWanted(wanted);
}

function toggleAllSound() {
  const next = !soundIsOn();
  state.progress.settings.sfx = next;
  state.progress.settings.music = next;
  saveProgress();
  updateHeaderSound();
  syncMusicWanted();
  if (next && activeSession && state.view === 'game' && !activeSession.paused && !state.modal) {
    audio.setMusicPaused(false);
    audio.unlock();
  }
  updatePauseToggleButtons();
}

function toggleSetting(key) {
  const settings = state.progress.settings;
  settings[key] = !settings[key];
  saveProgress();
  updateHeaderSound();
  syncMusicWanted();
  if (key === 'music' && settings.music && activeSession && !activeSession.paused && !state.modal) {
    audio.setMusicPaused(false);
    audio.unlock();
  }
  updatePauseToggleButtons();
}

function updatePauseToggleButtons() {
  const settings = state.progress.settings;
  const sfxBtn = document.getElementById('pauseSfxToggle');
  const musicBtn = document.getElementById('pauseMusicToggle');
  if (sfxBtn) {
    sfxBtn.setAttribute('aria-pressed', String(settings.sfx));
    sfxBtn.classList.toggle('is-on', settings.sfx);
    const label = sfxBtn.querySelector('b');
    if (label) label.textContent = settings.sfx ? '开' : '关';
  }
  if (musicBtn) {
    musicBtn.setAttribute('aria-pressed', String(settings.music));
    musicBtn.classList.toggle('is-on', settings.music);
    const label = musicBtn.querySelector('b');
    if (label) label.textContent = settings.music ? '开' : '关';
  }
}

// ---------------------------------------------------------------------------
// 提示条 / 公告
// ---------------------------------------------------------------------------

function showToast(message, tone = 'default') {
  while (refs.toastRoot.children.length >= 3) refs.toastRoot.firstElementChild?.remove();
  const el = document.createElement('div');
  el.className = `toast toast-${tone}`;
  el.textContent = message;
  refs.toastRoot.append(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  window.setTimeout(() => {
    el.classList.remove('is-in');
    window.setTimeout(() => el.remove(), 260);
  }, 2800);
}

let announceTimer = 0;
function announce(text) {
  window.clearTimeout(announceTimer);
  refs.srAnnouncer.textContent = '';
  announceTimer = window.setTimeout(() => {
    refs.srAnnouncer.textContent = text;
  }, 30);
}

// ---------------------------------------------------------------------------
// 首页：静态骨架 + 动态卡片
// ---------------------------------------------------------------------------

function sectionHeading(kicker, title, desc = '') {
  return `
    <div class="section-heading">
      <div class="section-heading-copy">
        <p class="section-kicker"><span class="kicker-line"></span>${esc(kicker)}</p>
        <h2>${title}</h2>
        ${desc ? `<p class="section-desc">${desc}</p>` : ''}
      </div>
    </div>`;
}

function heroTicker() {
  const items = ['STARRY STAGE', '36 LEVELS', '16 STAGE PARTNERS', '6 CHAPTERS', 'PLAY ANYWHERE'];
  return Array.from({ length: 2 }, () =>
    items
      .map(
        (item) =>
          `<span class="ticker-item">${item}</span><span class="ticker-star" aria-hidden="true">✦</span>`,
      )
      .join(''),
  ).join('');
}

function heroMosaicTile(id, index) {
  const c = CHARACTER_MAP[id];
  return `<div class="mosaic-tile mosaic-tile-${index}" style="--tone:${c.tone};--soft:${c.soft};--ink:${c.ink}">${charImage(id, 'mosaic-art', { eager: true })}</div>`;
}

function buildHome() {
  const heroCast = ['a', 'f', 'g', 'c', 'h'];
  const mosaic = ['f', 'g', 'a', 'c', 'j', 'p', 'e', 'h']
    .map((id, i) => heroMosaicTile(id, i + 1))
    .join('');
  refs.homeView.innerHTML = `
    <section class="hero" aria-labelledby="heroTitle">
      <div class="hero-aurora" aria-hidden="true">
        <span class="aurora aurora-one"></span>
        <span class="aurora aurora-two"></span>
        <span class="aurora aurora-three"></span>
        <span class="hero-grid-glow"></span>
      </div>
      <div class="container hero-inner">
        <div class="hero-copy">
          <p class="hero-eyebrow"><span class="eyebrow-dot"></span> PRODUCER'S PUZZLE STAGE <span class="eyebrow-line"></span> 36 STAGES</p>
          <h1 id="heroTitle">把星光，<br /><span class="hero-gradient-text">连成舞台。</span></h1>
          <p class="hero-lead">十六位舞台伙伴，三十六场星光演出。滑动、连线、释放聚光道具，把每一颗星都连成属于你的安可。</p>
          <div class="hero-actions">
            <button class="btn btn-primary btn-xl" type="button" data-action="play-current">
              ${icon('play', 'icon-fill')}<span id="heroPlayLabel">开始演出</span>${icon('arrow-right')}
            </button>
            <button class="btn btn-glass-light btn-xl" type="button" data-action="scroll" data-target="stages">
              浏览 36 关 ${icon('arrow-down')}
            </button>
          </div>
          <div class="hero-highlights" aria-label="游戏特色">
            <div class="hero-highlight">${icon('users')}<span><b>16</b> 位舞台伙伴</span></div>
            <div class="hero-highlight">${icon('route')}<span><b>36</b> 关递进难度</span></div>
            <div class="hero-highlight">${icon('shield')}<span><b>本地</b> 自动存档</span></div>
          </div>
          <div class="hero-cast-row" aria-label="舞台伙伴阵容">
            <div class="hero-avatar-stack" aria-hidden="true">
              ${heroCast
                .map(
                  (id) =>
                    `<span class="hero-avatar" style="--tone:${CHARACTER_MAP[id].tone};--soft:${CHARACTER_MAP[id].soft}">${charImage(id, 'hero-avatar-art', { eager: true })}</span>`,
                )
                .join('')}
            </div>
            <p><b>16 位个性鲜明的像素伙伴</b><span>等待与你并肩登台</span></p>
          </div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="hero-beam"></div>
          <div class="hero-disc"><span></span></div>
          <article class="hero-showcase">
            <header class="showcase-top">
              <span class="showcase-live"><i></i> LIVE STAGE</span>
              <span>SHOW 001 / 036</span>
            </header>
            <div class="hero-mosaic">${mosaic}</div>
            <footer class="showcase-foot">
              <div><small>NOW PLAYING · CHAPTER 01</small><strong>初星序曲</strong></div>
              <span class="showcase-stars">${icon('star', 'icon-fill')}${icon('star', 'icon-fill')}${icon('star', 'icon-fill')}</span>
            </footer>
          </article>
          <div class="hero-float combo-float">
            <span class="float-cap">COMBO ×3</span>
            <strong>+360</strong>
            <small>聚光连击</small>
          </div>
          <div class="hero-float quest-float">
            <span class="quest-icon">${icon('star', 'icon-fill')}</span>
            <div><small>本场目标</small><strong>收集伙伴 <em>×12</em></strong></div>
          </div>
          <span class="hero-spark spark-one">✦</span>
          <span class="hero-spark spark-two">✦</span>
          <span class="hero-spark spark-three">✧</span>
        </div>
      </div>
      <div class="hero-ticker"><div class="ticker-track">${heroTicker()}</div></div>
    </section>

    <section class="overview section-tight" aria-label="巡演总览">
      <div class="container">
        <div class="bento-grid">
          <article class="resume-card glass-card" id="resumeCard"></article>
          <article class="progress-card glass-card" id="progressCard"></article>
          <article class="tip-bento glass-card">
            <p class="card-kicker">${icon('sparkles')} STAGE NOTE</p>
            <span class="tip-icon">${icon('hint')}</span>
            <h3>${GUIDE_TIPS[0].text}</h3>
            <button class="link-arrow" type="button" data-action="scroll" data-target="howto">查看完整玩法 ${icon('arrow-right')}</button>
          </article>
        </div>
      </div>
    </section>

    <section class="section leaderboard-section" id="leaderboard" aria-labelledby="leaderboardTitle">
      <div class="container">
        <div class="leaderboard-layout">
          <article class="leaderboard-card glass-card" id="leaderboardCard">
            <div class="leaderboard-head">
              <div>
                <p class="card-kicker">${icon('crown')} STAR PRODUCERS</p>
                <h2 id="leaderboardTitle">星光制作人榜</h2>
                <p class="leaderboard-lead">按 36 关历史最佳得分累计排名。登录后结算自动使用你的 IMSWeb 制作人名；游客结算后，在退出关卡时填写制作人名入榜。</p>
              </div>
              <span class="leaderboard-badge" id="leaderboardCount" aria-live="polite"></span>
            </div>
            <div class="leaderboard-list" id="leaderboardList"></div>
            <div class="leaderboard-foot" id="leaderboardFoot"></div>
          </article>
          <aside class="account-card glass-card" id="accountCard" aria-label="IMSWeb 制作人账号" aria-live="polite"></aside>
        </div>
      </div>
    </section>

    <section class="section" id="chapters" aria-labelledby="chaptersTitle">
      <div class="container">
        ${sectionHeading(
          'SHOW DIRECTORY',
          '六场巡演，<span class="title-accent">难度逐章升温</span>',
          '从五枚伙伴的初舞台，到八位伙伴的九宫终场。新机制在每一章依次登场，带你把节拍连成星光。',
        ).replace('<h2>', '<h2 id="chaptersTitle">')}
        <div class="chapter-grid" id="chapterGrid"></div>
      </div>
    </section>

    <section class="section section-soft" id="stages" aria-labelledby="stagesTitle">
      <div class="container">
        ${sectionHeading(
          'STAGE SELECT',
          '三十六场演出，<span class="title-accent">从第一束光开始</span>',
          '完成一关就会自动解锁下一关。已通关的舞台可以随时重玩刷新最佳纪录。亮灯的舞台，随时等你登场。',
        ).replace('<h2>', '<h2 id="stagesTitle">')}
        <div class="filter-bar" id="filterBar" role="group" aria-label="按章节筛选关卡"></div>
        <div class="level-groups" id="levelGroups"></div>
      </div>
    </section>

    <section class="section" id="cast" aria-labelledby="castTitle">
      <div class="container">
        ${sectionHeading(
          'STAGE PARTNERS',
          '多位并肩登台的伙伴',
          '每一位伙伴都有自己的应援色与舞台个性，把他们连成最亮的聚光。',
        ).replace('<h2>', '<h2 id="castTitle">')}
        <div class="cast-grid" id="castGrid"></div>
      </div>
    </section>

    <section class="section section-soft" id="howto" aria-labelledby="howtoTitle">
      <div class="container">
        ${sectionHeading(
          'HOW TO PLAY',
          '三步，把节拍连成星光',
          '无需下载，打开浏览器就能玩。电脑用鼠标点选或拖动，手机直接滑动，也支持完整键盘操作。',
        ).replace('<h2>', '<h2 id="howtoTitle">')}
        <div class="rules-grid">${RULES.map(
          (rule) => `
          <article class="rule-card glass-card">
            <div class="rule-top"><span class="rule-icon">${icon(rule.icon)}</span><span class="rule-step">${rule.step}</span></div>
            <h3>${rule.title}</h3>
            <p>${rule.text}</p>
          </article>`,
        ).join('')}</div>
        <div class="guide-tips-grid">${GUIDE_TIPS.map(
          (tip, i) => `
          <article class="guide-tip glass-card">
            <span class="guide-tip-icon">${icon(tip.icon)}</span>
            <div><span class="guide-tip-num">TIP ${pad2(i + 1)}</span><p>${tip.text}</p></div>
          </article>`,
        ).join('')}</div>
      </div>
    </section>

    <footer class="site-footer">
      <div class="container">
        <div class="footer-top">
          <div class="footer-brand">
            <span class="brand-mark small" aria-hidden="true">${icon('star', 'icon-fill')}</span>
            <div><strong>星尘消消乐 <small>IDOL MATCH</small></strong><p>把星光，连成舞台。</p></div>
          </div>
          <div class="footer-links">
            <button type="button" class="footer-link" data-action="scroll" data-target="stages">关卡地图</button>
            <button type="button" class="footer-link" data-action="scroll" data-target="cast">舞台伙伴</button>
            <button type="button" class="footer-link" data-action="show-tutorial">玩法说明</button>
            <button type="button" class="footer-link" data-action="play-current">继续演出</button>
          </div>
        </div>
        <div class="footer-bottom">
          <p>本作为非商业同人练习作品</p>
          <p><button type="button" class="footer-link inline" data-action="reset-progress">清除本地进度</button></p>
        </div>
      </div>
    </footer>`;

  buildCastGrid();
  homeBuilt = true;
  refreshHome();
}

function buildCastGrid() {
  const mount = refs.homeView.querySelector('#castGrid');
  if (!mount || mount.dataset.built === 'true') return;
  mount.dataset.built = 'true';
  mount.innerHTML = CHARACTERS.map((c) => {
    const chapters = CHAPTERS.filter((chapter) => chapter.types.includes(c.id));
    const levelCount = LEVELS.filter((level) => level.types.includes(c.id)).length;
    return `
      <button type="button" class="cast-card glass-card" data-action="open-character" data-character="${c.id}" style="--char-tone:${c.tone};--char-soft:${c.soft};--char-ink:${c.ink}" aria-label="查看舞台伙伴 ${esc(c.name)} 的角色档案">
        <span class="cast-card-top">
          <span class="cast-letter">${c.id.toUpperCase()}</span>
          <span class="cast-role">${esc(c.role)}</span>
          <span class="cast-count">${levelCount} 场登台</span>
        </span>
        <span class="cast-stage" aria-hidden="true">
          <span class="cast-orbit"></span><span class="cast-glow"></span>
          ${charImage(c.id, 'cast-art')}
        </span>
        <span class="cast-info">
          <span class="cast-name">${esc(c.name)}<small>${esc(c.types)}</small></span>
          <span class="cast-desc">${esc(c.desc)}</span>
          <span class="cast-chapters">
            ${chapters
              .map(
                (chapter) =>
                  `<span class="cast-chapter" data-tone="${chapter.tone}"><i></i>${chapter.short}</span>`,
              )
              .join('')}
            <span class="cast-more">${icon('chevron-right')}</span>
          </span>
        </span>
      </button>`;
  }).join('');
}

function refreshHeaderPlay() {
  const cleared = clearedCount();
  const current = currentLevelId();
  const heroText = cleared === 0 ? '开始演出' : cleared === MAX_LEVEL ? '再演一场' : `继续第 ${current} 关`;
  const headerText = cleared === 0 ? '开始演出' : cleared === MAX_LEVEL ? '再演一场' : `继续 · 第 ${current} 关`;
  const heroLabel = refs.homeView.querySelector('#heroPlayLabel');
  if (heroLabel) heroLabel.textContent = heroText;
  refs.headerPlayLabel.textContent = headerText;
}

function refreshResumeCard() {
  const mount = refs.homeView.querySelector('#resumeCard');
  if (!mount) return;
  const cleared = clearedCount();
  const complete = cleared === MAX_LEVEL;
  const current = currentLevelId();
  const level = LEVEL_MAP[current];
  const chapter = CHAPTER_MAP[level.chapterId];
  const record = recordOf(current);
  const featured = level.types.slice(0, 3).map((id) => CHARACTER_MAP[id]);
  mount.dataset.tone = chapter.tone;
  mount.innerHTML = `
    <div class="resume-head">
      <span class="card-kicker">${icon('sparkles')} ${complete ? 'TOUR COMPLETE' : 'UP NEXT'}</span>
      <span class="resume-progress">${cleared} / ${MAX_LEVEL} 已通关</span>
    </div>
    <div class="resume-main">
      <div class="resume-copy">
        <span class="chapter-pill" data-tone="${chapter.tone}"><i></i>${pad2(chapter.id)} · ${chapter.title}</span>
        <h3>${complete ? '巡演圆满落幕！' : esc(level.name)}</h3>
        <p>${complete ? '三十六场演出全部完成。换一枚新种子，再和老朋友们返场一次吧。' : esc(level.subtitle)}</p>
        <div class="resume-goals">${level.goals.slice(0, 3).map(goalInlineHtml).join('')}</div>
      </div>
      <div class="resume-art" aria-hidden="true">
        ${featured
          .map(
            (c, i) =>
              `<span class="resume-face resume-face-${i + 1}" style="--tone:${c.tone};--soft:${c.soft}">${charImage(c.id, 'resume-face-art')}</span>`,
          )
          .join('')}
      </div>
    </div>
    <div class="resume-foot">
      <button class="btn btn-primary" type="button" data-action="play-current">
        ${icon('play', 'icon-fill')}<span>${complete ? '再演一场' : cleared === 0 ? '开始演出' : '继续演出'}</span>${icon('arrow-right')}
      </button>
      <span class="resume-note">${complete ? `已收集 ${totalStars()} / ${MAX_STARS} 颗星` : cleared === 0 ? `首次登台 · ${level.moves} 步` : `第 ${level.id} 关 · ${level.moves} 步 · ${totalStars()} 星`}</span>
    </div>`;
}

function refreshProgressCard() {
  const mount = refs.homeView.querySelector('#progressCard');
  if (!mount) return;
  const stars = totalStars();
  const pct = Math.round((stars / MAX_STARS) * 100);
  const unlockedChapters = CHAPTERS.filter((chapter) =>
    CHAPTER_LEVELS[chapter.id].some((level) => isUnlocked(level.id)),
  ).length;
  mount.innerHTML = `
    <p class="card-kicker">${icon('star')} TOUR MEMORIES</p>
    <div class="progress-main">
      <div class="star-ring" style="--p:${pct}">
        <div class="star-ring-inner"><strong>${stars}</strong><small>/ ${MAX_STARS} 星</small></div>
      </div>
      <div class="progress-stats">
        <div><small>已通关</small><strong>${clearedCount()}<span> / ${MAX_LEVEL}</span></strong></div>
        <div><small>已点亮章节</small><strong>${unlockedChapters}<span> / ${CHAPTERS.length}</span></strong></div>
      </div>
    </div>
    <p class="progress-note">${pct === 100 ? '三星巡演达成，星光满格！' : pct === 0 ? '完成关卡，就能点亮第一颗星。' : '每一颗星，都是舞台上的高光时刻。'}</p>`;
}

function refreshChapters() {
  const mount = refs.homeView.querySelector('#chapterGrid');
  if (!mount) return;
  const current = currentLevelId();
  const currentChapter = CHAPTER_MAP[LEVEL_MAP[current].chapterId];
  mount.innerHTML = CHAPTERS.map((chapter) => {
    const levels = CHAPTER_LEVELS[chapter.id];
    const done = levels.filter((level) => recordOf(level.id)).length;
    const stars = levels.reduce((sum, level) => sum + (recordOf(level.id)?.stars ?? 0), 0);
    const progress = Math.round((done / levels.length) * 100);
    const isCurrent = !recordOf(current) && currentChapter.id === chapter.id;
    const isDone = done === levels.length;
    return `
      <button type="button" class="chapter-card glass-card ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-complete' : ''}" data-action="filter-chapter" data-chapter="${chapter.id}" data-tone="${chapter.tone}" aria-label="查看第 ${chapter.id} 章 ${chapter.title} 的关卡，已完成 ${done} / ${levels.length}">
        <span class="chapter-glow" aria-hidden="true"></span>
        <span class="chapter-top">
          <span class="chapter-badge">${icon(chapter.icon)}</span>
          <span class="chapter-index">CHAPTER ${pad2(chapter.id)}</span>
          <span class="chapter-chip">${isCurrent ? '正在演出' : isDone ? '全部完成' : '待登台'}</span>
        </span>
        <span class="chapter-body">
          <span class="chapter-en">${chapter.en}</span>
          <span class="chapter-title">${chapter.title}</span>
          <span class="chapter-tagline">${chapter.tagline}</span>
        </span>
        <span class="chapter-foot">
          <span class="chapter-progress"><i style="width:${progress}%"></i></span>
          <span class="chapter-meta"><span>${done}/${levels.length} 关</span><span>${stars}/${levels.length * 3} 星</span></span>
        </span>
        <span class="chapter-mechanic">${icon('target')} ${chapter.mechanic}</span>
      </button>`;
  }).join('');
}

function normalizedFilter() {
  if (state.chapterFilter === 'all') return 'all';
  return CHAPTER_MAP[Number(state.chapterFilter)] ? String(Number(state.chapterFilter)) : 'all';
}

function refreshFilters() {
  const mount = refs.homeView.querySelector('#filterBar');
  if (!mount) return;
  const active = normalizedFilter();
  state.chapterFilter = active;
  const all = `<button type="button" class="filter-chip ${active === 'all' ? 'is-active' : ''}" data-action="filter-levels" data-chapter="all" aria-pressed="${active === 'all'}">全部舞台 <span>${MAX_LEVEL}</span></button>`;
  const chapters = CHAPTERS.map((chapter) => {
    const on = active === String(chapter.id);
    return `<button type="button" class="filter-chip ${on ? 'is-active' : ''}" data-action="filter-levels" data-chapter="${chapter.id}" data-tone="${chapter.tone}" aria-pressed="${on}"><i></i>${chapter.short} <span>${pad2(chapter.id)}</span></button>`;
  }).join('');
  mount.innerHTML = all + chapters;
}

function renderLevelCard(level) {
  const chapter = CHAPTER_MAP[level.chapterId];
  const unlocked = isUnlocked(level.id);
  const record = recordOf(level.id);
  const isNext = unlocked && !record && level.id === currentLevelId();
  const collected = level.goals.filter((goal) => goal.kind !== 'score');
  const shownGoals = (collected.length ? collected : level.goals).slice(0, 4);
  const featured = [...new Set([...collected.filter((g) => g.kind === 'collect').map((g) => g.type), ...level.types])].slice(0, 2);
  const summary = level.goals.map(goalFullText).join('，');
  const classes = [
    'level-card',
    unlocked ? '' : 'is-locked',
    record ? 'is-cleared' : '',
    isNext ? 'is-next' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const stateHtml = !unlocked
    ? `<span class="level-state level-state-locked">${icon('lock')} 未解锁</span>`
    : record
      ? `<span class="star-row" aria-label="已获得 ${record.stars} 颗星">${starsHTML(record.stars)}</span>`
      : `<span class="level-state level-state-new">${icon('sparkles')} 可挑战</span>`;
  const footText = !unlocked
    ? '完成上一关解锁'
    : record
      ? `最佳 ${fmt(record.bestScore)} 分`
      : isNext
        ? '轮到你登台了'
        : '随时可以重玩';
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < level.difficulty ? 'is-on' : ''}"></i>`).join('');
  return `
    <button type="button" class="${classes}" data-tone="${chapter.tone}" ${unlocked ? `data-action="start-level" data-level="${level.id}"` : 'disabled'} aria-label="${unlocked ? `第 ${level.id} 关 ${esc(level.name)}，${esc(headlineForCard(level, record))}，${esc(summary)}` : `第 ${level.id} 关 ${esc(level.name)}，尚未解锁，完成上一关即可挑战`}">
      <span class="level-card-top">
        <span class="stage-label">STAGE ${pad2(level.id)}</span>
        <span class="level-chapter-label">${chapter.short}</span>
        ${stateHtml}
      </span>
      <span class="level-card-body">
        <span class="level-copy">
          <span class="level-name">${esc(level.name)}</span>
          <span class="level-sub">${esc(level.subtitle)}</span>
        </span>
        <span class="level-art-stack" aria-hidden="true">
          ${featured
            .map((id, index) => {
              const c = CHARACTER_MAP[id];
              return `<span class="level-face level-face-${index + 1}" style="--tone:${c.tone};--soft:${c.soft}">${charImage(id, 'level-face-art')}</span>`;
            })
            .join('')}
        </span>
      </span>
      <span class="level-goals">${shownGoals.map(goalInlineHtml).join('')}</span>
      <span class="level-card-foot">
        <span class="level-difficulty" title="难度 ${level.difficulty} / 5">
          <span class="difficulty-label">难度</span><span class="difficulty-pips">${pips}</span>
        </span>
        <span class="level-best">${footText}</span>
      </span>
    </button>`;
}

function headlineForCard(level, record) {
  if (record) return `已通关，获得 ${record.stars} 星，最佳 ${record.bestScore} 分`;
  const types = level.goals
    .filter((goal) => goal.kind === 'collect')
    .map((goal) => CHARACTER_MAP[goal.type].name);
  return types.length ? `收集 ${types.join('、')}` : '完成舞台目标';
}

function refreshLevelGroups() {
  const mount = refs.homeView.querySelector('#levelGroups');
  if (!mount) return;
  const active = normalizedFilter();
  state.chapterFilter = active;
  const shown = active === 'all' ? CHAPTERS : [CHAPTER_MAP[Number(active)]];
  mount.innerHTML = shown
    .filter(Boolean)
    .map((chapter) => {
      const levels = CHAPTER_LEVELS[chapter.id];
      const done = levels.filter((level) => recordOf(level.id)).length;
      const stars = levels.reduce((sum, level) => sum + (recordOf(level.id)?.stars ?? 0), 0);
      return `
        <section class="level-group" data-tone="${chapter.tone}" aria-label="第 ${chapter.id} 章 ${chapter.title}">
          <div class="level-group-head">
            <div class="level-group-title">
              <span class="chapter-number">CHAPTER ${pad2(chapter.id)}</span>
              <h3>${chapter.title}<span>${chapter.en}</span></h3>
            </div>
            <p class="level-group-desc">${chapter.description}</p>
            <div class="level-group-progress"><span>${done}/${levels.length} 已通关</span><span>${stars}/${levels.length * 3} 星</span></div>
          </div>
          <div class="level-grid">${levels.map(renderLevelCard).join('')}</div>
        </section>`;
    })
    .join('');
}

function refreshHome() {
  if (!homeBuilt) return;
  refreshHeaderPlay();
  refreshResumeCard();
  refreshProgressCard();
  refreshChapters();
  refreshFilters();
  refreshLevelGroups();
  refreshLeaderboard();
  refreshAccountCard();
}

// ---------------------------------------------------------------------------
// 本地排行榜与 IMSWeb 账号
// ---------------------------------------------------------------------------

function currentLeaderboardKey() {
  return state.account ? `account:${state.account.uid}` : `guest:${state.leaderboard.guestId}`;
}

function refreshLeaderboard() {
  const mount = refs.homeView.querySelector('#leaderboardList');
  if (!mount) return;
  const countEl = refs.homeView.querySelector('#leaderboardCount');
  const foot = refs.homeView.querySelector('#leaderboardFoot');
  const ranked = rankedLeaderboard(state.leaderboard);
  const shown = ranked.slice(0, LEADERBOARD_SIZE);
  const mineKey = currentLeaderboardKey();
  if (countEl) countEl.textContent = ranked.length ? `共 ${ranked.length} 位制作人` : '';
  if (!shown.length) {
    mount.innerHTML = `
      <div class="leaderboard-empty">
        <span class="leaderboard-empty-icon">${icon('crown')}</span>
        <strong>舞台还在等第一位制作人</strong>
        <span>完成一次演出结算后，你的制作人名会在这里亮起。</span>
      </div>`;
  } else {
    mount.innerHTML = shown
      .map((entry) => {
        const isMe = entry.key === mineKey;
        const initial = Array.from(entry.name)[0] || '★';
        return `
        <div class="lb-row ${entry.rank <= 3 ? 'is-top' : ''} ${isMe ? 'is-me' : ''}" data-rank="${entry.rank}">
          <span class="lb-rank" aria-label="第 ${entry.rank} 名">${entry.rank === 1 ? icon('crown', 'icon-fill') : pad2(entry.rank)}</span>
          <span class="lb-avatar" aria-hidden="true">${esc(initial)}</span>
          <span class="lb-who">
            <span class="lb-name">${esc(entry.name)}${isMe ? '<em class="lb-me">你</em>' : ''}</span>
            <span class="lb-meta">${entry.kind === 'account' ? 'IMSWeb 制作人' : '游客'} · ${entry.cleared} 关 · ${entry.totalStars} 星</span>
          </span>
          <span class="lb-score"><strong>${fmt(entry.totalScore)}</strong><small>星光总分</small></span>
        </div>`;
      })
      .join('');
  }
  if (!foot) return;
  const guest = guestEntryOf(state.leaderboard);
  const pending = Boolean(guest?.pendingName && !state.account);
  const mine = ranked.find((entry) => entry.key === mineKey);
  let html = '';
  if (pending) {
    html += `
      <button class="leaderboard-claim" type="button" data-action="guest-name-open">
        ${icon('crown')}<span>${guest.name ? '游客成绩已更新，确认制作人名' : '为游客成绩填写制作人名'}</span>${icon('arrow-right')}
      </button>`;
  }
  if (mine && mine.rank > LEADERBOARD_SIZE) {
    html += `<p class="leaderboard-mine">你的当前排名：第 ${mine.rank} 名 · ${fmt(mine.totalScore)} 星光总分</p>`;
  }
  html += `<p class="leaderboard-note">${icon('shield')} 榜单与成绩账本保存在本机浏览器；登录会话与制作人名来自 IMSWeb 账号系统。</p>`;
  foot.innerHTML = html;
}

function refreshAccountCard() {
  const mount = refs.homeView.querySelector('#accountCard');
  if (!mount) return;
  if (state.accountStatus === 'checking') {
    mount.innerHTML = `
      <p class="card-kicker">${icon('users')} PRODUCER ACCOUNT</p>
      <div class="account-checking" role="status"><span class="account-spinner" aria-hidden="true"></span>正在检查 IMSWeb 登录状态…</div>`;
    return;
  }
  const account = state.account;
  if (account) {
    const initial = Array.from(account.displayName)[0] || '★';
    mount.classList.add('is-connected');
    mount.innerHTML = `
      <div class="account-head">
        <span class="account-avatar" aria-hidden="true">${esc(initial)}</span>
        <div>
          <p class="card-kicker">${icon('check')} IMSWEB CONNECTED</p>
          <h3 class="account-name">${esc(account.displayName)}</h3>
          <p class="account-uid">制作人名 · UID ${fmt(account.uid)}</p>
        </div>
      </div>
      <p class="account-lead">已登录 IMSWeb。每次通关结算会同时写入本地存档和你的账号成绩账本，排行榜会使用这个注册制作人名展示。</p>
      <div class="account-actions">
        <button class="btn btn-block" type="button" data-action="account-logout">${icon('close')}退出登录</button>
      </div>
      <p class="account-note">${icon('shield')} 当前会话由 IMSWeb 账号服务管理；游戏不读取或保存密码。</p>`;
    return;
  }
  mount.classList.remove('is-connected');
  const error = state.accountError
    ? `<p class="account-error" role="status">${icon('hint')}${esc(state.accountError)}</p>`
    : '';
  mount.innerHTML = `
    <p class="card-kicker">${icon('users')} PRODUCER ACCOUNT</p>
    <h3 class="account-name">制作人登录</h3>
    <p class="account-lead">用 IMSWeb 账号登录后，通关结算会自动使用你的注册制作人名上榜。</p>
    <p class="account-guest-note">不登录也可以继续：当前按<strong>游客</strong>结算，退出关卡时填写制作人名即可入榜。</p>
    ${error}
    <div class="account-actions">
      <button class="btn btn-primary btn-block" type="button" data-action="open-account-login">${icon('users')}登录 IMSWeb 账号</button>
    </div>
    <a class="account-register" href="${imsAccountRegisterUrl}" target="_blank" rel="noopener noreferrer">还没有账号？去 IMSWeb 注册 ${icon('arrow-right')}</a>
    <p class="account-note">${icon('shield')} 登录会话由 IMSWeb 管理；游戏不保存密码，成绩账本与榜单保存在本机。</p>`;
}

function applyAccountProfile(profile) {
  state.account = profile;
  state.accountStatus = 'ready';
  state.accountError = '';
  if (profile) {
    const changed = syncAccountName(state.leaderboard, profile.uid, profile.displayName);
    if (changed) saveLeaderboard(state.leaderboard);
  }
  refreshLeaderboard();
  refreshAccountCard();
}

async function restoreAccountSession() {
  state.accountStatus = 'checking';
  if (state.view === 'home') refreshAccountCard();
  const profile = await accountClient.restore();
  if (profile) {
    applyAccountProfile(profile);
  } else {
    state.account = null;
    state.accountStatus = 'ready';
    state.accountError = accountClient.lastError ? accountErrorMessage(accountClient.lastError) : '';
    refreshLeaderboard();
    refreshAccountCard();
  }
  maybePromptGuestName();
}

function openAccountModal() {
  if (state.modal || state.account) return;
  const html = `
    <button class="modal-close icon-btn" type="button" data-action="close-modal" aria-label="关闭登录窗口">${icon('close')}</button>
    <p class="modal-kicker">${icon('users')} IMSWEB IDENTITY</p>
    <h2 id="modalTitle" class="modal-title">制作人登录</h2>
    <p class="modal-lead">使用 IMSWeb 账号登录。登录成功后，通关结算会直接以您在 IMSWeb 注册的制作人名进入排行榜。</p>
    <form class="account-form" data-form="login" novalidate>
      <label class="form-label" for="accountEmail">IMSWeb 注册邮箱
        <input class="form-input" id="accountEmail" name="email" type="email" inputmode="email" autocomplete="username" placeholder="producer@example.com" required data-autofocus />
      </label>
      <label class="form-label" for="accountPassword">密码
        <input class="form-input" id="accountPassword" name="password" type="password" autocomplete="current-password" placeholder="请输入 IMSWeb 账号密码" required />
      </label>
      <p class="form-error" data-form-error role="alert" hidden></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit" data-submit>登录并连接账号</button>
    </form>
    <p class="account-form-note">还没有账号？<a href="${imsAccountRegisterUrl}" target="_blank" rel="noopener noreferrer">去 IMSWeb 注册</a> 后回来登录。游戏只把邮箱与密码提交给 IMSWeb 的登录接口。</p>
    <p class="modal-footnote">${icon('shield')} 登录使用 IMSWeb 官方 /api/platform/auth/session 会话；不保存密码，不使用第三方登录。</p>`;
  openModal({ type: 'account', html, dismissible: true, className: 'account-panel' });
}

function guestScoreSummary(entry) {
  if (!entry) return '';
  const records = Object.values(entry.records);
  return `已记录 ${records.length} 关 · ${records.reduce((sum, record) => sum + record.bestScore, 0).toLocaleString('zh-CN')} 星光总分`;
}

function openGuestNameModal() {
  if (state.modal || state.account) return;
  const guest = guestEntryOf(state.leaderboard);
  if (!guest?.pendingName) return;
  const savedName = state.leaderboard.guestName || guest.name || '';
  const html = `
    <button class="modal-close icon-btn" type="button" data-action="close-modal" aria-label="稍后填写制作人名">${icon('close')}</button>
    <p class="modal-kicker">${icon('crown')} GUEST ENTRY</p>
    <h2 id="modalTitle" class="modal-title">留下制作人名</h2>
    <p class="modal-lead">本次游客成绩已经保存。填写制作人名后，它会出现在「星光制作人榜」上，之后的游客结算也会沿用这个名字。</p>
    <div class="guest-score-chip">${icon('star', 'icon-fill')} ${esc(guestScoreSummary(guest))}</div>
    <form class="account-form" data-form="guest-name" novalidate>
      <label class="form-label" for="guestNameInput">制作人名
        <input class="form-input" id="guestNameInput" name="producerName" type="text" maxlength="${GUEST_NAME_MAX}" autocomplete="nickname" placeholder="例如：初星制作人" value="${esc(savedName)}" required data-autofocus />
      </label>
      <p class="form-hint">1–${GUEST_NAME_MAX} 个字符，可用中文、英文或数字。</p>
      <p class="form-error" data-form-error role="alert" hidden></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit" data-submit>以这个名字上榜</button>
    </form>
    <p class="modal-footnote">${icon('shield')} 这个制作人名只用于本机排行榜展示；它不会修改你的 IMSWeb 账号资料。下次游客成绩更新并退出时会再次询问；尚未署名时，也可以从首页榜单下的提示再次填写。</p>`;
  openModal({ type: 'guest-name', html, dismissible: true, className: 'guest-name-panel' });
}

function maybePromptGuestName() {
  if (state.view !== 'home' || state.modal || state.account || state.accountStatus === 'checking') return;
  if (guestNeedsName(state.leaderboard)) openGuestNameModal();
}

function showFormError(form, message) {
  const error = form.querySelector('[data-form-error]');
  if (!error) return;
  error.textContent = message || '';
  error.hidden = !message;
}

async function submitAccountLogin(form) {
  if (form.dataset.busy === '1') return;
  const email = String(form.elements.email?.value || '').trim();
  const password = String(form.elements.password?.value || '');
  if (!email || !password) {
    showFormError(form, '请填写 IMSWeb 注册邮箱和密码。');
    return;
  }
  form.dataset.busy = '1';
  form.setAttribute('aria-busy', 'true');
  showFormError(form, '');
  const button = form.querySelector('[data-submit]');
  const original = button?.textContent || '登录并连接账号';
  if (button) {
    button.disabled = true;
    button.textContent = '正在登录…';
  }
  try {
    const profile = await accountClient.login(email, password);
    if (state.modal) closeModal({ skipCallback: true, restoreFocus: false });
    applyAccountProfile(profile);
    showToast(`欢迎回来，${profile.displayName}！结算将自动以你的制作人名上榜。`);
  } catch (error) {
    showFormError(form, accountErrorMessage(error));
  } finally {
    form.dataset.busy = '';
    form.removeAttribute('aria-busy');
    if (button) {
      button.disabled = false;
      button.textContent = original;
    }
  }
}

function submitGuestName(form) {
  const input = form.elements.producerName;
  const result = setGuestName(state.leaderboard, input?.value || '');
  if (!result.ok) {
    showFormError(form, result.message);
    return;
  }
  saveLeaderboard(state.leaderboard);
  refreshLeaderboard();
  refreshAccountCard();
  closeModal({ skipCallback: true, restoreFocus: false });
  showToast(`制作人名已保存：${result.name}，成绩已进入星光制作人榜。`);
}

async function logoutAccount() {
  if (!state.account) return;
  try {
    await accountClient.logout();
  } catch (error) {
    showToast(accountErrorMessage(error));
    return;
  }
  state.account = null;
  state.accountStatus = 'ready';
  state.accountError = '';
  refreshLeaderboard();
  refreshAccountCard();
  showToast('已退出 IMSWeb 账号，接下来使用游客身份。');
  window.setTimeout(maybePromptGuestName, 260);
}

function recordLeaderboardSettlement(session, summary) {
  const account = state.account;
  recordLeaderboardResult(state.leaderboard, {
    kind: account ? 'account' : 'guest',
    uid: account?.uid ?? null,
    name: account?.displayName ?? '',
    levelId: session.levelId,
    score: summary.score,
    stars: summary.stars,
    maxCombo: summary.maxCombo,
  });
  saveLeaderboard(state.leaderboard);
  if (homeBuilt) refreshLeaderboard();
}

function scrollToId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

// ---------------------------------------------------------------------------
// 弹窗系统
// ---------------------------------------------------------------------------

function openModal({ type, html, dismissible = false, className = '', data = {}, onClose = null, restoreFocus = true }) {
  if (state.modal) return;
  const lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.modal = { type, dismissible, className, data, onClose, restoreFocus, lastFocus };
  refs.modalRoot.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop>
      <section class="modal-panel glass-panel ${className}" role="dialog" aria-modal="true" aria-labelledby="modalTitle" tabindex="-1">
        ${html}
      </section>
    </div>`;
  document.body.classList.add('modal-open');
  refs.main.inert = true;
  refs.siteHeader.inert = true;
  const panel = refs.modalRoot.querySelector('.modal-panel');
  const auto = panel.querySelector('[data-autofocus]') || panel;
  requestAnimationFrame(() => {
    if (state.modal) auto.focus({ preventScroll: true });
  });
}

function closeModal({ skipCallback = false, restoreFocus = true } = {}) {
  const modal = state.modal;
  if (!modal) return;
  state.modal = null;
  refs.modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
  refs.main.inert = false;
  refs.siteHeader.inert = false;
  const after = () => {
    if (restoreFocus && modal.restoreFocus && modal.lastFocus?.isConnected) {
      try {
        modal.lastFocus.focus({ preventScroll: true });
      } catch {
        /* 旧焦点已不可用 */
      }
    }
  };
  if (!skipCallback && typeof modal.onClose === 'function') {
    modal.onClose({ reason: 'close' });
  }
  after();
  if (activeSession) refreshHintButtons(activeSession);
}

function openPauseModal(session = activeSession) {
  if (!session || session.aborted || session.finished || state.modal) return;
  if (session.busy) {
    showToast('等这一拍落定，再暂停吧～');
    return;
  }
  session.paused = true;
  clearAutoHint(session);
  clearHints(session);
  audio.setMusicPaused(true);
  const game = session.game;
  const summary = game.getSummary();
  const done = summary.goals.filter((goal) => goal.complete).length;
  const settings = state.progress.settings;
  const html = `
    <button class="modal-close icon-btn" type="button" data-action="close-modal" aria-label="关闭并继续演出">${icon('close')}</button>
    <p class="modal-kicker">${icon('pause')} PAUSED · STAGE ${pad2(session.level.id)}</p>
    <h2 id="modalTitle" class="modal-title">中场休息</h2>
    <p class="modal-lead">${esc(session.level.name)} · ${session.chapter.title}</p>
    <div class="pause-stats">
      <div><span>当前得分</span><strong>${fmt(summary.score)}</strong></div>
      <div><span>剩余步数</span><strong>${summary.movesLeft}</strong></div>
      <div><span>完成目标</span><strong>${done} / ${summary.goals.length}</strong></div>
    </div>
    <div class="pause-actions">
      <button class="btn btn-primary btn-lg btn-block" type="button" data-action="resume-game" data-autofocus>${icon('play', 'icon-fill')}继续演出</button>
      <div class="btn-row">
        <button class="btn" type="button" data-action="restart">${icon('restart')}重新开始</button>
        <button class="btn btn-danger-soft" type="button" data-action="exit-game">${icon('home')}退出关卡</button>
      </div>
    </div>
    <div class="pause-settings">
      <span class="pause-settings-label">声音设置</span>
      <div class="pause-toggles">
        <button class="toggle-chip ${settings.sfx ? 'is-on' : ''}" id="pauseSfxToggle" type="button" data-action="toggle-sfx" aria-pressed="${settings.sfx}">${icon('volume')}音效 <b>${settings.sfx ? '开' : '关'}</b></button>
        <button class="toggle-chip ${settings.music ? 'is-on' : ''}" id="pauseMusicToggle" type="button" data-action="toggle-music" aria-pressed="${settings.music}">${icon('music')}音乐 <b>${settings.music ? '开' : '关'}</b></button>
      </div>
    </div>
    <p class="modal-footnote">${icon('shield')} 进度自动保存在本机浏览器。退出后，本局未通关的步数不会保留，已获得的通关记录不受影响。</p>`;
  openModal({
    type: 'pause',
    html,
    dismissible: true,
    className: 'pause-panel',
    onClose: () => {
      if (activeSession === session && !session.aborted && !session.finished) {
        session.paused = false;
        audio.setMusicPaused(false);
        scheduleAutoHint(session);
      }
    },
  });
}

function openTutorialModal({ fromGame = false } = {}) {
  if (state.modal) return;
  let pausedSession = null;
  if (fromGame && activeSession) {
    pausedSession = activeSession;
    pausedSession.paused = true;
    clearAutoHint(pausedSession);
    clearHints(pausedSession);
    audio.setMusicPaused(true);
  }
  const html = `
    <button class="modal-close icon-btn" type="button" data-action="close-modal" aria-label="关闭玩法说明">${icon('close')}</button>
    <p class="modal-kicker">${icon('sparkles')} PRODUCER'S BRIEFING</p>
    <h2 id="modalTitle" class="modal-title">欢迎来到星尘舞台</h2>
    <p class="modal-lead">三件小事，带你立刻开演。</p>
    <ol class="tutorial-steps">
      <li><span class="tutorial-num">01</span><div><strong>交换相邻伙伴</strong><p>点选一枚，再点它上下左右的伙伴；手机上也可以直接滑动。</p></div></li>
      <li><span class="tutorial-num">02</span><div><strong>三连消除，连出聚光道具</strong><p>四个同款排成直线会变成清行 / 清列的魔杖；五个就是安可星；直角交叉则是 3×3 花球。</p></div></li>
      <li><span class="tutorial-num">03</span><div><strong>完成全部目标就能通关</strong><p>每关有步数上限。融冰、敲箱、收集指定伙伴、冲够目标分数——全部打勾即可解锁下一关。</p></div></li>
    </ol>
    <div class="modal-actions">
      <button class="btn btn-primary btn-lg btn-block" type="button" data-action="dismiss-tutorial" data-autofocus>知道了，开演！${icon('arrow-right')}</button>
    </div>
    <p class="modal-footnote">${icon('hint')} 卡住时，点棋盘下方的「提示」会替你指出一步好棋。</p>`;
  openModal({
    type: 'tutorial',
    html,
    dismissible: true,
    className: 'tutorial-panel',
    onClose: () => {
      state.progress.tutorialSeen = true;
      saveProgress();
      if (pausedSession && activeSession === pausedSession && !pausedSession.finished) {
        pausedSession.paused = false;
        audio.setMusicPaused(false);
        scheduleAutoHint(pausedSession);
      }
    },
  });
}

function openCharacterModal(id) {
  const c = CHARACTER_MAP[id];
  if (!c || state.modal) return;
  const chapters = CHAPTERS.filter((chapter) => chapter.types.includes(c.id));
  const levelCount = LEVELS.filter((level) => level.types.includes(c.id)).length;
  const html = `
    <button class="modal-close icon-btn" type="button" data-action="close-modal" aria-label="关闭伙伴档案">${icon('close')}</button>
    <div class="character-hero" style="--char-tone:${c.tone};--char-soft:${c.soft};--char-ink:${c.ink}">
      <span class="character-hero-letter" aria-hidden="true">${id.toUpperCase()}</span>
      <span class="character-halo" aria-hidden="true"></span>
      <img class="character-hero-art" src="assets/characters/${id}.webp" width="${c.w}" height="${c.h}" alt="${esc(c.name)}的像素立绘">
    </div>
    <p class="modal-kicker">STAGE PARTNER FILE · ${esc(c.types)}</p>
    <h2 id="modalTitle" class="modal-title character-title">${esc(c.name)}<span>${esc(c.role)}</span></h2>
    <p class="modal-lead">${esc(c.desc)}</p>
    <div class="character-meta">
      <div><small>登场章节</small><div class="character-chapters">${chapters
        .map(
          (chapter) =>
            `<span class="cast-chapter" data-tone="${chapter.tone}"><i></i>${pad2(chapter.id)} ${chapter.short}</span>`,
        )
        .join('')}</div></div>
      <div><small>登台次数</small><strong>${levelCount} 场演出</strong></div>
      <div><small>应援色</small><span class="color-swatch" style="background:${c.tone}"></span></div>
    </div>
    <div class="modal-actions"><button class="btn btn-primary btn-block" type="button" data-action="close-modal" data-autofocus>回到舞台</button></div>`;
  openModal({ type: 'character', html, dismissible: true, className: 'character-panel' });
}

function openResetModal() {
  if (state.modal) return;
  const html = `
    <button class="modal-close icon-btn" type="button" data-action="close-modal" aria-label="取消清除进度">${icon('close')}</button>
    <p class="modal-kicker">${icon('shield')} LOCAL SAVE</p>
    <h2 id="modalTitle" class="modal-title">清除本地进度？</h2>
    <p class="modal-lead">36 关的通关记录、星星与解锁进度都会归零，并从第 1 关重新出发。此操作无法撤销；主题与声音设置会保留。</p>
    <div class="btn-row modal-actions">
      <button class="btn" type="button" data-action="close-modal" data-autofocus>先留着</button>
      <button class="btn btn-danger" type="button" data-action="confirm-reset">确认重置</button>
    </div>`;
  openModal({ type: 'reset', html, dismissible: true, className: 'confirm-panel' });
}

function resetProgressKeepSettings() {
  const settings = state.progress.settings;
  state.progress = defaultProgress();
  state.progress.settings = settings;
  audio.settings = settings;
  state.chapterFilter = 'all';
  saveProgress();
}

function openResultModal(session, won) {
  const summary = session.result;
  const level = session.level;
  const chapter = session.chapter;
  const nextLevel = won && level.id < MAX_LEVEL ? LEVEL_MAP[level.id + 1] : null;
  const record = recordOf(level.id);
  const info = session.recordInfo;
  const goalsRecap = summary.goals
    .map(
      (goal) => `
      <div class="result-goal ${goal.complete ? 'is-done' : ''}">
        <span class="result-goal-icon">${goalIconHtml(goal)}</span>
        <span class="result-goal-label">${goalLabelHtml(goal)}</span>
        <span class="result-goal-value">${fmt(Math.min(goal.current, goal.target))} / ${fmt(goal.target)}</span>
        <span class="result-goal-check">${icon(goal.complete ? 'check' : 'close')}</span>
      </div>`,
    )
    .join('');
  const confetti = won
    ? `<span class="result-confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</span>`
    : '';
  if (won) {
    const isFinale = level.id === MAX_LEVEL;
    const html = `
      ${confetti}
      <div class="result-emblem">${icon('trophy')}</div>
      <p class="modal-kicker">STAGE CLEAR · CHAPTER ${pad2(chapter.id)}</p>
      <h2 id="modalTitle" class="modal-title result-title">${isFinale ? '巡演全制霸！' : '演出成功！'}</h2>
      <p class="modal-lead">第 ${level.id} 关 · ${esc(level.name)}</p>
      <div class="result-stars" role="img" aria-label="本场获得 ${summary.stars} 颗星，共 3 颗">
        ${Array.from({ length: 3 }, (_, i) => `<span class="result-star ${i < summary.stars ? 'is-earned' : ''}" style="--i:${i}">${icon('star', 'icon-fill')}</span>`).join('')}
      </div>
      <div class="result-score">
        <span>本场得分</span>
        <strong>${fmt(summary.score)}</strong>
        <div class="result-record">${info?.isNewBest ? `<em>新纪录</em>` : `<span>历史最佳 ${fmt(record?.bestScore ?? summary.score)}</span>`}</div>
      </div>
      <div class="result-metrics">
        <div><span>最高连击</span><strong>×${summary.maxCombo}</strong></div>
        <div><span>剩余步数</span><strong>${summary.movesLeft}</strong></div>
        <div><span>完成目标</span><strong>${summary.goals.filter((goal) => goal.complete).length} / ${summary.goals.length}</strong></div>
      </div>
      <div class="result-goals">${goalsRecap}</div>
      <div class="modal-actions">
        ${
          nextLevel
            ? `<button class="btn btn-primary btn-lg btn-block" type="button" data-action="next-level" data-level="${nextLevel.id}" data-autofocus>下一关 · ${esc(nextLevel.name)}${icon('arrow-right')}</button>`
            : `<button class="btn btn-primary btn-lg btn-block" type="button" data-action="go-home" data-autofocus>巡演谢幕 · 返回关卡${icon('arrow-right')}</button>`
        }
        <div class="btn-row">
          <button class="btn" type="button" data-action="retry-level" data-level="${level.id}">${icon('restart')}重玩本关</button>
          <button class="btn" type="button" data-action="go-home">${icon('home')}返回关卡</button>
        </div>
      </div>
      ${isFinale ? `<p class="modal-footnote">${icon('sparkles')} 36 场演出全部完成。感谢每一位制作人的陪伴，舞台因你而闪耀。</p>` : ''}`;
    openModal({
      type: 'result',
      html,
      dismissible: false,
      className: 'result-panel win-panel',
      restoreFocus: false,
    });
  } else {
    const html = `
      <div class="result-emblem lose-emblem">${icon('target')}</div>
      <p class="modal-kicker">ENCORE NEEDED · CHAPTER ${pad2(chapter.id)}</p>
      <h2 id="modalTitle" class="modal-title result-title">差一点点！</h2>
      <p class="modal-lead">第 ${level.id} 关 · ${esc(level.name)}</p>
      <div class="result-score lose-score">
        <span>本场得分</span>
        <strong>${fmt(summary.score)}</strong>
        <div class="result-record"><span>最高连击 ×${summary.maxCombo}</span></div>
      </div>
      <div class="result-goals">${goalsRecap}</div>
      <p class="result-tip">${icon('hint')} <span>${esc(level.tip)}</span></p>
      <div class="modal-actions">
        <button class="btn btn-primary btn-lg btn-block" type="button" data-action="retry-level" data-level="${level.id}" data-autofocus>${icon('restart')}再试一次${icon('arrow-right')}</button>
        <div class="btn-row"><button class="btn" type="button" data-action="go-home">${icon('home')}返回关卡</button></div>
      </div>
      <p class="modal-footnote">${icon('shield')} 别担心，这次尝试不会影响你已经获得的星星与纪录。</p>`;
    openModal({
      type: 'result',
      html,
      dismissible: false,
      className: 'result-panel lose-panel',
      restoreFocus: false,
    });
  }
}

// ---------------------------------------------------------------------------
// 游戏界面骨架与会话
// ---------------------------------------------------------------------------

function goalsRowsMarkup(goals) {
  return goals
    .map(
      (goal, index) => `
      <div class="goal-row" data-goal-index="${index}">
        <span class="goal-icon">${goalIconHtml(goal)}</span>
        <span class="goal-body">
          <span class="goal-label">${goalLabelHtml(goal)}</span>
          <span class="goal-meter"><i></i></span>
        </span>
        <span class="goal-value">
          <span class="goal-fraction"><b>0</b><small>/${goal.target}</small></span>
          <span class="goal-check">${icon('check')}</span>
        </span>
      </div>`,
    )
    .join('');
}

function buildGameMarkup(level, chapter) {
  const best = recordOf(level.id)?.bestScore;
  const scoreTarget = level.goals[0].target;
  return `
    <div class="game-shell" data-tone="${chapter.tone}">
      <div class="container game-container">
        <div class="game-topbar">
          <button class="btn btn-quiet game-back" type="button" data-action="exit-request" aria-label="退出关卡">${icon('arrow-left')}<span>关卡</span></button>
          <div class="game-heading">
            <p class="game-kicker"><i class="chapter-dot"></i> CHAPTER ${pad2(chapter.id)} · ${chapter.title}<span>/</span>STAGE ${pad2(level.id)}</p>
            <h1 class="game-title" id="gameTitle" tabindex="-1">${esc(level.name)}</h1>
          </div>
          <div class="game-tools">
            <button class="btn btn-quiet" type="button" data-action="restart" aria-label="重新开始本关">${icon('restart')}<span>重开</span></button>
            <button class="btn btn-quiet" type="button" data-action="pause" aria-label="暂停并打开菜单">${icon('pause')}<span>暂停</span></button>
          </div>
        </div>

        <div class="mobile-hud" aria-hidden="true">
          <div class="mobile-hud-cell"><span>得分</span><strong data-hud="score">0</strong><small data-hud="score-target">目标 ${fmt(scoreTarget)}</small></div>
          <div class="mobile-hud-cell mobile-moves"><span>步数</span><strong data-hud="moves">${level.moves}</strong><small>剩余</small></div>
          <div class="mobile-hud-cell mobile-goal-count"><span>目标</span><strong data-hud="goals">0/${level.goals.length}</strong><small>已完成</small></div>
        </div>

        <div class="game-layout" id="gameLayout">
          <aside class="side-panel goals-panel glass-card" aria-label="本关目标">
            <p class="panel-kicker">SHOW GOALS</p>
            <div class="panel-head-row"><h2 class="panel-title">本场目标</h2><span class="panel-badge">${level.goals.length} 项</span></div>
            <p class="panel-sub">全部打勾即可完成演出</p>
            <div class="goals-list" id="goalsList">${goalsRowsMarkup(level.goals)}</div>
            <div class="tip-box">
              <span class="tip-box-icon">${icon('hint')}</span>
              <div><strong>舞台提示</strong><p>${esc(level.tip)}</p></div>
            </div>
          </aside>

          <section class="board-column" aria-label="消消乐棋盘区域">
            <div class="board-frame" id="boardFrame">
              <div class="board" id="board" role="application" tabindex="0" aria-busy="false" aria-label="${esc(level.name)}棋盘，${level.rows} 行 ${level.cols} 列。使用方向键移动光标，Enter 选择，Esc 取消或暂停。">
                <div class="board-cells" id="boardCells" aria-hidden="true"></div>
                <div class="board-tiles" id="tilesLayer"></div>
                <div class="board-ice" id="iceLayer" aria-hidden="true"></div>
                <div class="board-boxes" id="boxesLayer" aria-hidden="true"></div>
                <div class="board-fx" id="fxLayer" aria-hidden="true"></div>
              </div>
            </div>
            <div class="board-actions">
              <button class="btn btn-hint" type="button" data-action="hint">${icon('hint')}<span>提示</span></button>
              <p class="board-help" id="boardKeyboardHelp">点选相邻伙伴，或直接滑动交换<br><span>键盘：方向键移动光标，Enter 选择，Esc 暂停</span></p>
              <button class="btn btn-quiet board-restart" type="button" data-action="restart">${icon('restart')}<span>重开</span></button>
            </div>
            <p class="board-note" id="boardNote" role="status"></p>
          </section>

          <aside class="side-panel stats-panel glass-card" aria-label="得分与步数">
            <p class="panel-kicker">LIVE SCORE</p>
            <div class="score-box">
              <span>当前得分</span>
              <strong data-hud="score">0</strong>
              <small data-hud="score-target">目标 ${fmt(scoreTarget)}</small>
            </div>
            <div class="score-meter"><i data-hud="score-bar" style="width:0%"></i></div>
            <div class="moves-box">
              <div><span class="panel-kicker">MOVES LEFT</span><p>剩余步数</p></div>
              <strong data-hud="moves">${level.moves}</strong>
            </div>
            <div class="mini-stats">
              <div><span>最高连击</span><strong data-hud="combo">×0</strong></div>
              <div><span>历史最佳</span><strong data-hud="best">${best ? fmt(best) : '—'}</strong></div>
            </div>
            <div class="legend-box">
              <p class="panel-kicker">SPECIALS</p>
              <ul class="legend-list">
                <li><span class="legend-badge row">↔</span><span>横四连 · 清一行</span></li>
                <li><span class="legend-badge col">↕</span><span>竖四连 · 清一列</span></li>
                <li><span class="legend-badge bomb">✦</span><span>交叉 · 3×3 爆破</span></li>
                <li><span class="legend-badge rainbow">★</span><span>五连 · 清全场同款</span></li>
              </ul>
            </div>
            <p class="stats-footnote">${icon('swap')} 两枚聚光道具相邻交换，会触发强化组合。</p>
          </aside>
        </div>
      </div>
    </div>`;
}

function makeSeed(levelId) {
  let random = 0;
  try {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    random = array[0];
  } catch {
    random = Math.floor(Math.random() * 0xffffffff);
  }
  return (((random ^ (Date.now() & 0xffffffff) ^ Math.imul(levelId, 2654435761)) >>> 0) || 1);
}

function createSession(game, level, chapter, options = {}) {
  const root = refs.gameView;
  const session = {
    serial: ++sessionSerial,
    game,
    level,
    chapter,
    levelId: level.id,
    root,
    aborted: false,
    busy: false,
    paused: false,
    finished: false,
    resultShown: false,
    selected: null,
    cursor: null,
    pointer: null,
    hintCells: [],
    hintTimer: 0,
    autoHintTimer: 0,
    noteTimer: 0,
    timers: new Map(),
    maxComboSeen: 0,
    hintsUsed: 0,
    startedAt: Date.now(),
    result: null,
    recordInfo: null,
    options,
  };
  session.boardEl = root.querySelector('#board');
  session.frame = root.querySelector('#boardFrame');
  session.cellsLayer = root.querySelector('#boardCells');
  session.tilesLayer = root.querySelector('#tilesLayer');
  session.iceLayer = root.querySelector('#iceLayer');
  session.boxesLayer = root.querySelector('#boxesLayer');
  session.fxLayer = root.querySelector('#fxLayer');
  session.goalsList = root.querySelector('#goalsList');
  session.noteEl = root.querySelector('#boardNote');
  session.actionsEl = root.querySelector('.board-actions');
  session.tileEls = new Map();
  return session;
}

function abortSession(session) {
  if (!session) return;
  session.aborted = true;
  clearAutoHint(session);
  clearHints(session);
  window.clearTimeout(session.noteTimer);
  for (const [id, resolve] of session.timers) {
    window.clearTimeout(id);
    resolve();
  }
  session.timers.clear();
  session.pointer = null;
  session.selected = null;
  session.busy = false;
}

function delay(session, ms) {
  return new Promise((resolve) => {
    if (session.aborted) {
      resolve();
      return;
    }
    const effective = prefersReducedMotion() ? Math.min(ms, 24) : ms;
    const id = window.setTimeout(() => {
      session.timers.delete(id);
      resolve();
    }, effective);
    session.timers.set(id, resolve);
  });
}

function tileAt(session, r, c) {
  const g = session.game;
  if (!g.inBounds(r, c)) return null;
  return g.grid[r][c];
}

function tileElementAt(session, r, c) {
  const tile = tileAt(session, r, c);
  return tile ? session.tileEls.get(tile.id) ?? null : null;
}

function firstTileCell(session) {
  const g = session.game;
  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      if (g.grid[r][c]) return { r, c };
    }
  }
  return { r: 0, c: 0 };
}

function tileAria(tile, r, c) {
  const character = CHARACTER_MAP[tile.type];
  const special = tile.special ? `，${SPECIAL_META[tile.special].name}` : '';
  return `${character.name}，第 ${r + 1} 行第 ${c + 1} 列${special}`;
}

function createTileElement(tile) {
  const character = CHARACTER_MAP[tile.type];
  const special = tile.special || '';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tile';
  button.tabIndex = -1;
  button.id = `tile-${tile.id}`;
  button.dataset.id = String(tile.id);
  button.dataset.type = tile.type;
  button.dataset.special = special;
  button.style.setProperty('--tone', character.tone);
  button.style.setProperty('--soft', character.soft);
  button.style.setProperty('--ink', character.ink);
  button.innerHTML = `
    <span class="tile-face">
      <span class="tile-pattern" aria-hidden="true"></span>
      <img class="tile-art" src="assets/characters/${tile.type}.webp" width="${character.w}" height="${character.h}" alt="" decoding="async" draggable="false">
      <span class="tile-letter" aria-hidden="true">${tile.type.toUpperCase()}</span>
      <span class="special-badge" aria-hidden="true">${special ? SPECIAL_META[special].glyph : ''}</span>
      <span class="tile-gloss" aria-hidden="true"></span>
    </span>`;
  return button;
}

function setTilePosition(el, r, c, { animate = true } = {}) {
  if (!animate) el.classList.add('no-anim');
  el.dataset.r = String(r);
  el.dataset.c = String(c);
  el.style.setProperty('--r', String(r));
  el.style.setProperty('--c', String(c));
  const tile = activeSession?.tileEls.get(Number(el.dataset.id));
  el.setAttribute('aria-label', tileAria({ type: el.dataset.type, special: el.dataset.special || null }, r, c));
}

function updateTileSpecial(el, tile) {
  const special = tile.special || '';
  el.dataset.special = special;
  const badge = el.querySelector('.special-badge');
  if (badge) badge.textContent = special ? SPECIAL_META[special].glyph : '';
}

function updateTileAria(el, tile, r, c) {
  el.setAttribute('aria-label', tileAria(tile, r, c));
}

function renderBlockers(session, ice, boxes) {
  const g = session.game;
  const icePieces = [];
  const boxPieces = [];
  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      const iceHp = ice?.[r]?.[c] ?? 0;
      const boxHp = boxes?.[r]?.[c] ?? 0;
      if (iceHp > 0) {
        icePieces.push(
          `<span class="ice-block ${iceHp > 1 ? 'ice-thick' : ''}" style="--r:${r};--c:${c}"><span class="ice-skin"><span class="ice-glint"></span></span>${iceHp > 1 ? '<b class="block-hp">2</b>' : ''}</span>`,
        );
      }
      if (boxHp > 0) {
        boxPieces.push(
          `<span class="box-block ${boxHp > 1 ? 'box-thick' : ''}" style="--r:${r};--c:${c}"><span class="box-inner">${icon('box')}<b>应援箱</b>${boxHp > 1 ? '<em>×2</em>' : ''}</span></span>`,
        );
      }
    }
  }
  session.iceLayer.innerHTML = icePieces.join('');
  session.boxesLayer.innerHTML = boxPieces.join('');
}

function populateTilesFromSnapshot(session, board) {
  session.tilesLayer.innerHTML = '';
  session.tileEls.clear();
  session.tilesLayer.classList.add('no-anim');
  const g = session.game;
  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      const tile = board[r][c];
      if (!tile) continue;
      const el = createTileElement(tile);
      session.tileEls.set(tile.id, el);
      setTilePosition(el, r, c, { animate: false });
      session.tilesLayer.append(el);
    }
  }
  requestAnimationFrame(() => {
    if (!session.aborted) session.tilesLayer.classList.remove('no-anim');
  });
}

function renderBoardContents(session) {
  const g = session.game;
  session.cellsLayer.innerHTML = g.playable
    .map((row, r) =>
      row
        .map((open, c) =>
          open
            ? `<i class="board-cell ${(r + c) % 2 ? 'is-alt' : ''}" style="--r:${r};--c:${c}"><i class="slot"></i></i>`
            : '',
        )
        .join(''),
    )
    .join('');
  populateTilesFromSnapshot(session, g.grid);
  renderBlockers(session, g.ice, g.boxes);
  session.selected = null;
  session.hintCells = [];
  const hint = g.findHint();
  session.cursor = hint ? { ...hint.a } : firstTileCell(session);
  updateCursor(session, { focusTile: false });
}

function refreshBoardAria(session) {
  const g = session.game;
  let text = `${session.level.name}棋盘，${g.rows} 行 ${g.cols} 列。`;
  if (session.selected) {
    const tile = tileAt(session, session.selected.r, session.selected.c);
    if (tile) text += `已选择第 ${session.selected.r + 1} 行第 ${session.selected.c + 1} 列的${CHARACTER_MAP[tile.type].name}。`;
  }
  if (session.cursor) {
    const tile = tileAt(session, session.cursor.r, session.cursor.c);
    if (tile) text += `光标位于第 ${session.cursor.r + 1} 行第 ${session.cursor.c + 1} 列，${CHARACTER_MAP[tile.type].name}${tile.special ? '，' + SPECIAL_META[tile.special].name : ''}。`;
  }
  text += '方向键移动，Enter 选择相邻伙伴，Esc 暂停。';
  session.boardEl.setAttribute('aria-label', text);
}

function updateCursor(session, { focusTile = false } = {}) {
  if (!session || !session.boardEl) return;
  if (!session.cursor || !tileAt(session, session.cursor.r, session.cursor.c)) {
    session.cursor = firstTileCell(session);
  }
  for (const el of session.tileEls.values()) el.classList.remove('is-cursor');
  const el = tileElementAt(session, session.cursor.r, session.cursor.c);
  if (el) {
    el.classList.add('is-cursor');
    if (focusTile) {
      try {
        el.focus({ preventScroll: true });
      } catch {
        /* 不阻塞键盘操作 */
      }
    }
  }
  refreshBoardAria(session);
}

function refreshCursorValidity(session) {
  if (!session.cursor || !tileAt(session, session.cursor.r, session.cursor.c)) {
    const hint = session.game.findHint();
    session.cursor = hint ? { ...hint.a } : firstTileCell(session);
  }
  updateCursor(session, { focusTile: false });
}

function setSelected(session, cell) {
  session.selected = cell ? { r: cell.r, c: cell.c } : null;
  for (const el of session.tileEls.values()) {
    const on =
      !!session.selected &&
      Number(el.dataset.r) === session.selected.r &&
      Number(el.dataset.c) === session.selected.c;
    el.classList.toggle('is-selected', on);
    if (on) el.setAttribute('aria-pressed', 'true');
    else el.removeAttribute('aria-pressed');
  }
  refreshBoardAria(session);
}

function setBoardBusy(session, busy) {
  session.boardEl.setAttribute('aria-busy', busy ? 'true' : 'false');
  session.boardEl.classList.toggle('is-busy', busy);
  refreshHintButtons(session);
}

function refreshHintButtons(session = activeSession) {
  if (!session || session.aborted) return;
  const disabled = session.busy || session.finished || session.game.status !== 'playing';
  for (const btn of session.root.querySelectorAll('[data-action="hint"]')) btn.disabled = disabled;
}

function updateHud(session, override = null) {
  if (!session || session.aborted) return;
  const g = session.game;
  const score = override?.score ?? g.score;
  const moves = override?.movesLeft ?? g.movesLeft;
  const progress = override?.progress ?? g.progress;
  const maxCombo = override?.maxCombo ?? g.maxCombo;
  const scoreTarget = g.goals[0].target;
  for (const el of session.root.querySelectorAll('[data-hud="score"]')) {
    const next = fmt(score);
    if (el.textContent !== next) {
      el.textContent = next;
      if (override?.bump) {
        el.classList.remove('is-bumped');
        void el.offsetWidth;
        el.classList.add('is-bumped');
      }
    }
  }
  for (const el of session.root.querySelectorAll('[data-hud="score-target"]')) {
    el.textContent = `目标 ${fmt(scoreTarget)}`;
  }
  for (const el of session.root.querySelectorAll('[data-hud="score-bar"]')) {
    el.style.width = `${Math.min(100, (score / scoreTarget) * 100)}%`;
    el.classList.toggle('is-full', score >= scoreTarget);
  }
  for (const el of session.root.querySelectorAll('[data-hud="moves"]')) el.textContent = String(moves);
  for (const el of session.root.querySelectorAll('[data-hud="combo"]')) el.textContent = `×${maxCombo}`;
  const best = recordOf(session.levelId)?.bestScore;
  for (const el of session.root.querySelectorAll('[data-hud="best"]')) el.textContent = best ? fmt(best) : '—';
  for (const el of session.root.querySelectorAll('.moves-box, .mobile-moves')) {
    el.classList.toggle('is-low', moves <= 3);
  }
  let done = 0;
  const rows = session.root.querySelectorAll('.goal-row');
  rows.forEach((row, index) => {
    const goal = g.goals[index];
    if (!goal) return;
    const current = g.goalCurrent(goal, progress);
    const complete = current >= goal.target;
    if (complete) done += 1;
    row.classList.toggle('is-complete', complete);
    const fraction = row.querySelector('.goal-fraction b');
    if (fraction) fraction.textContent = fmt(Math.min(current, goal.target));
    const meter = row.querySelector('.goal-meter i');
    if (meter) meter.style.width = `${Math.min(100, (current / goal.target) * 100)}%`;
  });
  for (const el of session.root.querySelectorAll('[data-hud="goals"]')) {
    el.textContent = `${done}/${g.goals.length}`;
  }
}

function showBoardNote(session, text, { tone = 'info', duration = 3200 } = {}) {
  if (!session?.noteEl) return;
  window.clearTimeout(session.noteTimer);
  session.noteEl.textContent = text;
  session.noteEl.dataset.tone = tone;
  session.noteEl.classList.add('is-visible');
  session.noteTimer = window.setTimeout(() => {
    if (activeSession === session) {
      session.noteEl.classList.remove('is-visible');
      session.noteEl.textContent = '';
    }
  }, duration);
}

function clearHints(session, { keepNote = false } = {}) {
  if (!session) return;
  window.clearTimeout(session.hintTimer);
  session.hintTimer = 0;
  if (session.tileEls) {
    for (const el of session.tileEls.values()) el.classList.remove('is-hint');
  }
  session.hintCells = [];
  if (!keepNote && session.noteEl) {
    window.clearTimeout(session.noteTimer);
    session.noteEl.classList.remove('is-visible');
    session.noteEl.textContent = '';
  }
}

function clearAutoHint(session) {
  if (!session) return;
  window.clearTimeout(session.autoHintTimer);
  session.autoHintTimer = 0;
}

function scheduleAutoHint(session, delayMs = 11000) {
  clearAutoHint(session);
  if (!session || session.aborted || session.finished) return;
  session.autoHintTimer = window.setTimeout(() => {
    if (
      activeSession === session &&
      !session.aborted &&
      !session.busy &&
      !session.paused &&
      !session.finished &&
      !state.modal &&
      state.view === 'game' &&
      session.game.status === 'playing'
    ) {
      showHint(session, { auto: true });
    }
  }, prefersReducedMotion() ? delayMs + 4000 : delayMs);
}

function showHint(session, { auto = false } = {}) {
  if (!session || session.busy || session.finished || session.paused || session.aborted) return;
  if (session.game.status !== 'playing') return;
  clearHints(session);
  const move = session.game.findHint();
  if (!move) {
    showBoardNote(session, '正在寻找下一步…', { duration: 1600 });
    return;
  }
  session.hintCells = [{ ...move.a }, { ...move.b }];
  for (const cell of session.hintCells) tileElementAt(session, cell.r, cell.c)?.classList.add('is-hint');
  session.hintsUsed += 1;
  clearAutoHint(session);
  if (!auto) {
    audio.play('hint');
    showBoardNote(session, '试试交换这两枚闪光的伙伴。', { duration: 4200 });
    announce(
      `提示：交换第 ${move.a.r + 1} 行第 ${move.a.c + 1} 列与第 ${move.b.r + 1} 行第 ${move.b.c + 1} 列的伙伴。`,
    );
  } else {
    showBoardNote(session, '需要一点灵感吗？试试闪光的两枚伙伴。', { tone: 'soft', duration: 4200 });
  }
  session.hintTimer = window.setTimeout(() => {
    if (activeSession === session) clearHints(session, { keepNote: true });
  }, auto ? 5200 : 6500);
}

function canInteract(session) {
  return Boolean(
    session &&
      activeSession === session &&
      !session.aborted &&
      !session.busy &&
      !session.paused &&
      !session.finished &&
      !state.modal &&
      state.view === 'game' &&
      session.game.status === 'playing',
  );
}

function handleTap(session, cell) {
  if (!canInteract(session)) return;
  const tile = tileAt(session, cell.r, cell.c);
  if (!tile) return;
  clearHints(session);
  clearAutoHint(session);
  if (!session.selected) {
    setSelected(session, cell);
    audio.play('select');
    return;
  }
  const selected = session.selected;
  if (selected.r === cell.r && selected.c === cell.c) {
    setSelected(session, null);
    audio.play('deselect');
    scheduleAutoHint(session);
    return;
  }
  if (Math.abs(selected.r - cell.r) + Math.abs(selected.c - cell.c) === 1) {
    attemptPlayerSwap(session, selected, cell);
  } else {
    setSelected(session, cell);
    audio.play('select');
  }
}

function bindBoardEvents(session) {
  const board = session.boardEl;
  board.addEventListener('pointerdown', (event) => {
    if (!canInteract(session)) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const el = event.target.closest?.('.tile');
    if (!el) return;
    event.preventDefault();
    audio.unlock();
    clearHints(session);
    clearAutoHint(session);
    const r = Number(el.dataset.r);
    const c = Number(el.dataset.c);
    session.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, r, c, startEl: el };
    el.classList.add('is-pressing');
    session.cursor = { r, c };
    updateCursor(session, { focusTile: false });
    try {
      board.focus({ preventScroll: true });
    } catch {
      /* 某些浏览器不允许无焦点时聚焦 */
    }
    try {
      board.setPointerCapture(event.pointerId);
    } catch {
      /* 合成事件 / 旧版浏览器可能不支持 */
    }
  });

  board.addEventListener('pointermove', (event) => {
    const pointer = session.pointer;
    if (!pointer || pointer.id !== event.pointerId || !canInteract(session)) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const threshold = event.pointerType === 'mouse' ? 13 : 17;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    pointer.startEl?.classList.remove('is-pressing');
    let nr = pointer.r;
    let nc = pointer.c;
    if (Math.abs(dx) >= Math.abs(dy)) nc += dx > 0 ? 1 : -1;
    else nr += dy > 0 ? 1 : -1;
    session.pointer = null;
    if (tileAt(session, nr, nc)) {
      attemptPlayerSwap(session, { r: pointer.r, c: pointer.c }, { r: nr, c: nc });
    } else {
      showBoardNote(session, '向相邻的伙伴滑动，才能交换位置哦。', { tone: 'invalid', duration: 2200 });
      scheduleAutoHint(session);
    }
  });

  const endPointer = (event) => {
    const pointer = session.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    pointer.startEl?.classList.remove('is-pressing');
    session.pointer = null;
    if (event.type === 'pointerup') handleTap(session, { r: pointer.r, c: pointer.c });
  };
  board.addEventListener('pointerup', endPointer);
  board.addEventListener('pointercancel', endPointer);

  board.addEventListener('keydown', (event) => {
    if (state.modal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (session.selected) {
        setSelected(session, null);
        audio.play('deselect');
      } else if (!session.busy) {
        openPauseModal(session);
      }
      return;
    }
    if (!canInteract(session)) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      clearHints(session);
      clearAutoHint(session);
      if (!session.cursor || !tileAt(session, session.cursor.r, session.cursor.c)) {
        session.cursor = firstTileCell(session);
      }
      let { r, c } = session.cursor;
      const dr = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      const dc = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      const g = session.game;
      for (let step = 0; step < Math.max(g.rows, g.cols); step += 1) {
        r += dr;
        c += dc;
        if (tileAt(session, r, c)) break;
      }
      if (tileAt(session, r, c)) {
        session.cursor = { r, c };
        updateCursor(session, { focusTile: true });
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (session.cursor) handleTap(session, session.cursor);
      return;
    }
    if (event.key.toLowerCase() === 'h') {
      event.preventDefault();
      showHint(session, { auto: false });
    }
  });

  board.addEventListener('focus', () => {
    if (session.cursor) updateCursor(session, { focusTile: false });
  });
}

function moveTileVisual(session, id, r, c, duration) {
  const el = session.tileEls.get(id);
  if (!el) return;
  if (duration != null) el.style.setProperty('--tile-move-dur', `${duration}ms`);
  setTilePosition(el, r, c, { animate: true });
}

async function attemptPlayerSwap(session, a, b) {
  if (!session || session.aborted || activeSession !== session || session.busy || session.finished) {
    return { valid: false, reason: 'busy', steps: [] };
  }
  if (session.paused || state.modal) return { valid: false, reason: 'paused', steps: [] };
  if (session.game.status !== 'playing') return { valid: false, reason: 'over', steps: [] };
  if (!a || !b || !session.game.inBounds(a.r, a.c) || !session.game.inBounds(b.r, b.c)) {
    return { valid: false, reason: 'bounds', steps: [] };
  }
  const idA = session.game.grid[a.r]?.[a.c]?.id;
  const idB = session.game.grid[b.r]?.[b.c]?.id;
  if (idA == null || idB == null) return { valid: false, reason: 'empty', steps: [] };

  session.busy = true;
  setBoardBusy(session, true);
  clearAutoHint(session);
  clearHints(session);
  session.pointer = null;
  setSelected(session, null);
  const result = session.game.attemptSwap(a, b);

  if (!result.valid) {
    audio.play('invalid');
    if (!prefersReducedMotion()) {
      moveTileVisual(session, idA, b.r, b.c, 130);
      moveTileVisual(session, idB, a.r, a.c, 130);
      await delay(session, 135);
      if (session.aborted) return result;
      moveTileVisual(session, idA, a.r, a.c, 150);
      moveTileVisual(session, idB, b.r, b.c, 150);
      await delay(session, 155);
      if (session.aborted) return result;
    }
    const elA = session.tileEls.get(idA);
    const elB = session.tileEls.get(idB);
    for (const el of [elA, elB]) {
      if (el) {
        el.style.removeProperty('--tile-move-dur');
        el.classList.remove('is-invalid');
        void el.offsetWidth;
        el.classList.add('is-invalid');
        window.setTimeout(() => el.classList.remove('is-invalid'), 360);
      }
    }
    session.busy = false;
    setBoardBusy(session, false);
    updateCursor(session, { focusTile: false });
    showBoardNote(session, '这一步还连不成三颗，换个位置试试吧。', { tone: 'invalid', duration: 2600 });
    announce('这一步不能消除，换一对相邻伙伴试试。');
    scheduleAutoHint(session);
    return result;
  }

  audio.play('swap');
  // 引擎已完成交换：原 a 格伙伴现在位于 b，原 b 格伙伴现在位于 a。
  moveTileVisual(session, idA, b.r, b.c, 180);
  moveTileVisual(session, idB, a.r, a.c, 180);
  await delay(session, prefersReducedMotion() ? 18 : 188);
  if (session.aborted) return result;
  for (const id of [idA, idB]) {
    const el = session.tileEls.get(id);
    if (el) el.style.removeProperty('--tile-move-dur');
  }
  try {
    await animateValidResult(session, result);
  } catch (error) {
    // 极少数浏览器若拒绝某段过渡动画，则直接用逻辑棋盘的最终状态重绘，避免界面卡在忙碌态。
    console.error('animation recovery:', error);
    if (!session.aborted && activeSession === session) {
      clearHints(session);
      renderBoardContents(session);
      updateHud(session);
      session.busy = false;
      setBoardBusy(session, false);
      if (session.game.status === 'playing') {
        scheduleAutoHint(session);
      } else if (!session.resultShown) {
        finishSession(session);
      }
    }
  }
  return result;
}

async function animateValidResult(session, result) {
  for (const step of result.steps) {
    if (session.aborted) return;
    if (step.kind === 'clear') await animateClearStep(session, step);
    else if (step.kind === 'settle') await animateSettleStep(session, step);
    else if (step.kind === 'shuffle') await animateShuffleStep(session, step);
  }
  if (session.aborted) return;
  await afterMoveAnimation(session, result);
}

function createFxAnchor(className, r, c, inner = '', extraStyle = '') {
  const span = document.createElement('span');
  span.className = `fx-anchor ${className}`;
  span.style.setProperty('--r', String(r));
  span.style.setProperty('--c', String(c));
  if (extraStyle) span.setAttribute('style', `${span.getAttribute('style') || ''};${extraStyle}`);
  span.innerHTML = inner;
  return span;
}

function scheduleFxCleanup(nodes, ttl = 1100) {
  window.setTimeout(() => {
    for (const node of nodes) node.remove();
  }, ttl);
}

function renderClearFx(session, step) {
  const fx = session.fxLayer;
  const g = session.game;
  const cols = g.cols;
  const rows = g.rows;
  const nodes = [];
  const add = (node) => {
    fx.append(node);
    nodes.push(node);
    return node;
  };

  if (step.gained > 0) {
    let sumR = 0;
    let sumC = 0;
    const cells = step.clears.length ? step.clears : step.pivots;
    for (const cell of cells) {
      sumR += cell.r;
      sumC += cell.c;
    }
    const denom = Math.max(1, cells.length);
    const pop = document.createElement('span');
    pop.className = 'fx-score-pop';
    pop.style.left = `${((sumC / denom + 0.5) / cols) * 100}%`;
    pop.style.top = `${((sumR / denom + 0.5) / rows) * 100}%`;
    pop.textContent = `+${fmt(step.gained)}`;
    add(pop);
  }

  if (step.combo >= 2) {
    const combo = document.createElement('span');
    combo.className = `fx-combo combo-${Math.min(6, step.combo)}`;
    combo.textContent = comboHeadline(step.combo);
    add(combo);
  }

  for (const effect of step.effects) {
    if (effect.kind === 'row') {
      const beam = document.createElement('span');
      beam.className = 'fx-beam fx-beam-row';
      beam.style.top = `${((effect.r + 0.5) / rows) * 100}%`;
      add(beam);
    } else if (effect.kind === 'col') {
      const beam = document.createElement('span');
      beam.className = 'fx-beam fx-beam-col';
      beam.style.left = `${((effect.c + 0.5) / cols) * 100}%`;
      add(beam);
    } else if (effect.kind === 'bomb') {
      const radius = effect.radius ?? 1;
      const span = radius * 2 + 1;
      const burst = document.createElement('span');
      burst.className = 'fx-burst';
      burst.style.left = `${((effect.c + 0.5) / cols) * 100}%`;
      burst.style.top = `${((effect.r + 0.5) / rows) * 100}%`;
      burst.style.width = `${(span / cols) * 100}%`;
      burst.style.height = `${(span / rows) * 100}%`;
      add(burst);
    } else if (effect.kind === 'rainbow') {
      const sweep = document.createElement('span');
      sweep.className = 'fx-sweep';
      const color = effect.targetType ? CHARACTER_MAP[effect.targetType].tone : '#ffd15c';
      sweep.style.setProperty('--sweep-color', color);
      add(sweep);
    }
  }

  for (const pivot of step.pivots) {
    const tone = CHARACTER_MAP[pivot.type]?.tone || '#fff';
    add(
      createFxAnchor(
        'fx-forge-anchor',
        pivot.r,
        pivot.c,
        `<span class="fx-forge" style="--tone:${tone}"></span>`,
      ),
    );
  }

  for (const hit of step.iceHits || []) {
    add(createFxAnchor('fx-hit-anchor', hit.r, hit.c, '<span class="fx-hit ice-hit"></span>'));
  }
  for (const hit of step.boxHits || []) {
    add(createFxAnchor('fx-hit-anchor', hit.r, hit.c, '<span class="fx-hit box-hit"></span>'));
  }

  const sparkDensity = step.clears.length > 18 ? 1 : 2;
  for (const cell of step.clears.slice(0, 30)) {
    const character = CHARACTER_MAP[cell.type];
    for (let i = 0; i < sparkDensity; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 14 + Math.random() * 28;
      const spark = document.createElement('i');
      spark.className = 'fx-spark-anchor';
      spark.style.setProperty('--r', String(cell.r));
      spark.style.setProperty('--c', String(cell.c));
      spark.innerHTML = `<b class="fx-spark" style="--dx:${(Math.cos(angle) * distance).toFixed(1)}px;--dy:${(Math.sin(angle) * distance).toFixed(1)}px;--col:${character.tone};--delay:${(Math.random() * 0.05).toFixed(2)}s"></b>`;
      add(spark);
    }
  }

  scheduleFxCleanup(nodes, 1250);
}

function triggerShake(session) {
  session.frame.classList.remove('is-shaking');
  void session.frame.offsetWidth;
  session.frame.classList.add('is-shaking');
  window.setTimeout(() => session.frame.classList.remove('is-shaking'), 360);
}

async function animateClearStep(session, step) {
  session.maxComboSeen = Math.max(session.maxComboSeen || 0, step.combo);
  updateHud(session, {
    score: step.score,
    movesLeft: step.movesLeft,
    progress: step.progress,
    maxCombo: session.maxComboSeen,
    bump: true,
  });

  for (const cell of step.clears) {
    const el = session.tileEls.get(cell.id);
    if (el) {
      el.classList.remove('is-selected', 'is-hint', 'is-pressing', 'is-invalid');
      el.classList.add('is-clearing');
    }
  }
  renderClearFx(session, step);

  audio.play('match', { combo: step.combo });
  const effectKinds = new Set();
  for (const effect of step.effects) {
    if (effect.kind === 'row' || effect.kind === 'col') effectKinds.add('line');
    else if (effect.kind === 'bomb') effectKinds.add('bomb');
    else if (effect.kind === 'rainbow') effectKinds.add('rainbow');
  }
  for (const kind of effectKinds) audio.play(kind);
  if (step.pivots.some((pivot) => pivot.special === 'rainbow')) audio.play('rainbow');
  else if (step.pivots.some((pivot) => pivot.special === 'bomb')) audio.play('bomb');
  if (step.iceHits?.length) audio.play('ice');
  if (step.boxHits?.length) audio.play('box');

  const strong =
    step.clears.length >= 10 ||
    step.effects.some((effect) => effect.kind === 'bomb' || effect.kind === 'rainbow') ||
    step.combo >= 3;
  if (strong) triggerShake(session);

  await delay(session, 235);
  if (session.aborted) return;

  for (const cell of step.clears) {
    const el = session.tileEls.get(cell.id);
    if (el) {
      el.remove();
      session.tileEls.delete(cell.id);
    }
  }
  for (const pivot of step.pivots) {
    const el = session.tileEls.get(pivot.id);
    if (!el) continue;
    updateTileSpecial(el, { special: pivot.special });
    el.dataset.r = String(pivot.r);
    el.dataset.c = String(pivot.c);
    el.style.setProperty('--r', String(pivot.r));
    el.style.setProperty('--c', String(pivot.c));
    updateTileAria(el, { type: pivot.type, special: pivot.special }, pivot.r, pivot.c);
    el.classList.remove('is-forged');
    void el.offsetWidth;
    el.classList.add('is-forged');
    window.setTimeout(() => el.classList.remove('is-forged'), 650);
  }
  renderBlockers(session, step.ice, step.boxes);
  refreshCursorValidity(session);
  await delay(session, 35);
}

async function animateSettleStep(session, step) {
  const layer = session.tilesLayer;
  const spawnById = new Map((step.spawns || []).map((spawn) => [spawn.id, spawn]));
  const g = session.game;
  const newEntries = [];
  const movedEls = [];
  let maxDur = 0;

  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      const tile = step.board[r][c];
      if (!tile) continue;
      let el = session.tileEls.get(tile.id);
      if (!el) {
        el = createTileElement(tile);
        session.tileEls.set(tile.id, el);
        const spawn = spawnById.get(tile.id);
        const fromR = spawn ? spawn.fromR : r - 2;
        el.classList.add('no-anim', 'is-spawning');
        el.style.setProperty('--r', String(fromR));
        el.style.setProperty('--c', String(c));
        el.dataset.r = String(fromR);
        el.dataset.c = String(c);
        layer.append(el);
        newEntries.push({ el, r, c, fromR, dist: Math.max(0, r - fromR) });
        continue;
      }
      updateTileSpecial(el, tile);
      const oldR = Number(el.dataset.r);
      const oldC = Number(el.dataset.c);
      const dist = Math.abs(r - oldR) + Math.abs(c - oldC);
      if (dist > 0) {
        const dur = Math.min(470, 190 + dist * 52);
        maxDur = Math.max(maxDur, dur);
        el.style.setProperty('--tile-move-dur', `${dur}ms`);
        el.classList.remove('no-anim');
        setTilePosition(el, r, c, { animate: true });
        movedEls.push(el);
      } else {
        setTilePosition(el, r, c, { animate: false });
      }
    }
  }

  const aliveIds = new Set();
  for (const row of step.board) for (const tile of row) if (tile) aliveIds.add(tile.id);
  for (const [id, el] of [...session.tileEls]) {
    if (!aliveIds.has(id)) {
      el.remove();
      session.tileEls.delete(id);
    }
  }

  if (newEntries.length) {
    void layer.offsetWidth;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (session.aborted) return;
    for (const entry of newEntries) {
      const dur = Math.min(500, 220 + entry.dist * 52);
      maxDur = Math.max(maxDur, dur);
      entry.el.classList.remove('no-anim');
      entry.el.style.setProperty('--tile-move-dur', `${dur}ms`);
      entry.el.dataset.r = String(entry.r);
      entry.el.dataset.c = String(entry.c);
      entry.el.style.setProperty('--r', String(entry.r));
      entry.el.style.setProperty('--c', String(entry.c));
      entry.el.setAttribute(
        'aria-label',
        tileAria({ type: entry.el.dataset.type, special: entry.el.dataset.special || null }, entry.r, entry.c),
      );
      movedEls.push(entry.el);
    }
  }

  const waitMs = maxDur > 0 ? maxDur + 34 : 42;
  await delay(session, waitMs);
  if (session.aborted) return;
  for (const entry of newEntries) entry.el.classList.remove('is-spawning');
  for (const el of layer.children) el.classList.remove('no-anim');
  for (const el of movedEls) {
    el.style.removeProperty('--tile-move-dur');
  }
  renderBlockers(session, step.ice, step.boxes);
  updateCursor(session, { focusTile: false });
}

async function animateShuffleStep(session, step) {
  showBoardNote(session, '没有可交换的伙伴了，舞台自动洗牌！', { tone: 'soft', duration: 3000 });
  audio.play('shuffle');
  session.tilesLayer.classList.add('is-shuffling');
  await delay(session, 190);
  if (session.aborted) return;
  populateTilesFromSnapshot(session, step.board);
  renderBlockers(session, step.ice, step.boxes);
  session.selected = null;
  const hint = session.game.findHint();
  session.cursor = hint ? { ...hint.a } : firstTileCell(session);
  updateCursor(session, { focusTile: false });
  updateHud(session, {
    score: step.score,
    movesLeft: step.movesLeft,
    progress: step.progress,
    maxCombo: session.maxComboSeen || 0,
  });
  await delay(session, 260);
  if (session.aborted) return;
  session.tilesLayer.classList.remove('is-shuffling');
}

async function afterMoveAnimation(session, result) {
  session.maxComboSeen = Math.max(session.maxComboSeen || 0, session.game.maxCombo);
  updateHud(session);
  if (session.game.status === 'playing') {
    session.busy = false;
    setBoardBusy(session, false);
    session.selected = null;
    refreshCursorValidity(session);
    clearHints(session);
    scheduleAutoHint(session);
    const summary = session.game.getSummary();
    announce(
      `本步完成。当前 ${fmt(summary.score)} 分，还剩 ${summary.movesLeft} 步。${summary.goals
        .filter((goal) => goal.complete)
        .map((goal) => `${goalLabelHtml(goal)}已完成`)
        .join('，')}`,
    );
  } else {
    await delay(session, prefersReducedMotion() ? 24 : 320);
    if (session.aborted) return;
    session.busy = false;
    setBoardBusy(session, false);
    finishSession(session);
  }
}

function finishSession(session) {
  if (!session || session.aborted || session.resultShown) return;
  session.resultShown = true;
  session.finished = true;
  session.paused = true;
  clearAutoHint(session);
  clearHints(session);
  audio.setMusicWanted(false);
  const summary = session.game.getSummary();
  session.result = summary;
  if (summary.status === 'won') {
    session.recordInfo = recordWin(
      session.levelId,
      summary.stars,
      summary.score,
      summary.maxCombo,
    );
    recordLeaderboardSettlement(session, summary);
    audio.play('win');
    if (navigator.vibrate) {
      try {
        navigator.vibrate([24, 40, 24]);
      } catch {
        /* 部分浏览器在无用户手势时禁用震动 */
      }
    }
    announce(
      `演出成功！获得 ${summary.stars} 颗星，本场 ${fmt(summary.score)} 分。${session.levelId < MAX_LEVEL ? '已解锁下一关。' : '三十六关巡演全部完成！'}`,
    );
    openResultModal(session, true);
  } else {
    audio.play('lose');
    announce('步数用完了，这次还没有完成全部目标。再试一次吧。');
    openResultModal(session, false);
  }
}

function fitBoard(session) {
  if (!session || session.aborted || state.view !== 'game') return;
  const frame = session.frame;
  const column = session.root.querySelector('.board-column');
  if (!frame || !column || !frame.isConnected) return;
  const columnWidth = column.clientWidth;
  if (columnWidth <= 0) return;
  const style = getComputedStyle(frame);
  const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  const rect = frame.getBoundingClientRect();
  const actionsHeight = session.actionsEl?.offsetHeight || 46;
  const noteHeight = session.noteEl?.offsetHeight || 26;
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const availableHeight = viewportHeight - rect.top - actionsHeight - noteHeight - 26;
  const aspect = session.game.cols / session.game.rows;
  let target = Math.min(columnWidth, 650);
  if (availableHeight > 180) {
    target = Math.min(target, (availableHeight - padY) * aspect + padX);
  }
  target = Math.max(230, Math.floor(target));
  const next = `${Math.round(target)}px`;
  if (frame.style.width !== next) frame.style.width = next;
}

function queueFitBoard() {
  if (fitRaf) cancelAnimationFrame(fitRaf);
  fitRaf = requestAnimationFrame(() => {
    fitRaf = 0;
    if (activeSession && state.view === 'game') fitBoard(activeSession);
  });
}

// ---------------------------------------------------------------------------
// 路由与关卡切换
// ---------------------------------------------------------------------------

function enterLevel(levelId) {
  const id = Number(levelId);
  if (!LEVEL_MAP[id]) return;
  if (!isUnlocked(id)) {
    showToast(`第 ${id} 关还没解锁，先完成第 ${Math.min(id - 1, MAX_LEVEL)} 关吧。`);
    return;
  }
  if (state.view === 'home' && !state.modal) state.homeScrollY = window.scrollY;
  const targetHash = `#play/${id}`;
  if (location.hash === targetHash) {
    startLevel(id, { fromRoute: false });
  } else {
    location.hash = targetHash;
  }
}

function startLevel(levelId, options = {}) {
  const id = Number(levelId);
  const level = LEVEL_MAP[id];
  if (!level) return null;
  if (!options.force && !isUnlocked(id)) {
    showToast(`第 ${id} 关还没解锁，先完成第 ${Math.min(id - 1, MAX_LEVEL)} 关吧。`);
    return null;
  }
  if (state.modal) closeModal({ skipCallback: true, restoreFocus: false });
  if (activeSession) {
    abortSession(activeSession);
    activeSession = null;
  }
  state.view = 'game';
  document.body.dataset.view = 'game';
  refs.homeView.hidden = true;
  refs.gameView.hidden = false;
  const chapter = CHAPTER_MAP[level.chapterId];
  refs.gameView.innerHTML = buildGameMarkup(level, chapter);
  let game;
  try {
    game = new MatchGame(level, { seed: options.seed ?? makeSeed(id) });
  } catch (error) {
    console.error(error);
    showToast('棋盘生成遇到问题，正在返回关卡列表。');
    location.hash = '#home';
    return null;
  }
  const session = createSession(game, level, chapter, options);
  activeSession = session;
  bindBoardEvents(session);
  renderBoardContents(session);
  updateHud(session);
  refreshHintButtons(session);
  audio.settings = state.progress.settings;
  audio.setMusicPaused(false);
  syncMusicWanted();
  audio.unlock();
  window.scrollTo({ top: 0, behavior: 'auto' });
  requestAnimationFrame(() => {
    if (activeSession === session) fitBoard(session);
  });
  announce(
    `第 ${id} 关，${level.name}。${level.goals.map(goalFullText).join('，')}。共 ${level.moves} 步。`,
  );
  if (!state.progress.tutorialSeen && id === 1 && !options.skipTutorial) {
    openTutorialModal({ fromGame: true });
  } else {
    scheduleAutoHint(session);
  }
  window.setTimeout(() => {
    if (activeSession !== session || session.aborted) return;
    fitBoard(session);
    if (!state.modal) {
      try {
        session.root.querySelector('#gameTitle')?.focus({ preventScroll: true });
      } catch {
        /* 忽略焦点异常 */
      }
    }
  }, 280);
  return session;
}

function showHomeView(targetId = null) {
  if (state.modal) closeModal({ skipCallback: true, restoreFocus: false });
  if (activeSession) {
    abortSession(activeSession);
    activeSession = null;
  }
  audio.setMusicWanted(false);
  audio.setMusicPaused(false);
  state.view = 'home';
  document.body.dataset.view = 'home';
  refs.homeView.hidden = false;
  refs.gameView.hidden = true;
  refs.gameView.innerHTML = '';
  refreshHome();
  const target = targetId || state.pendingHomeTarget || null;
  state.pendingHomeTarget = null;
  requestAnimationFrame(() => {
    const y = target ? 0 : state.homeScrollY ?? 0;
    window.scrollTo({ top: y, behavior: 'auto' });
    if (target) {
      window.setTimeout(() => scrollToId(target), 50);
    }
  });
  window.setTimeout(maybePromptGuestName, 420);
}

function goHome(target = 'top') {
  state.pendingHomeTarget = target === 'top' ? null : target;
  if (target === 'top') state.homeScrollY = 0;
  if (location.hash.startsWith('#play/')) {
    location.hash = '#home';
  } else {
    showHomeView(state.pendingHomeTarget);
  }
}

function handleRoute() {
  const hash = location.hash || '';
  const match = hash.match(/^#play\/(\d+)$/);
  if (match) {
    const id = Number(match[1]);
    const level = LEVEL_MAP[id];
    if (!level) {
      history.replaceState(null, '', '#home');
      showHomeView('top');
      return;
    }
    if (!isUnlocked(id)) {
      showToast(`第 ${id} 关还没解锁，先完成第 ${Math.min(id - 1, MAX_LEVEL)} 关吧。`);
      history.replaceState(null, '', '#home');
      state.pendingHomeTarget = 'stages';
      showHomeView('stages');
      return;
    }
    startLevel(id, { fromRoute: true });
    return;
  }
  let target = state.pendingHomeTarget;
  if (!target && hash.length > 1 && hash !== '#home') {
    const candidate = hash.slice(1);
    if (document.getElementById(candidate)) target = candidate;
  }
  state.pendingHomeTarget = null;
  showHomeView(target);
}

// ---------------------------------------------------------------------------
// 全局事件
// ---------------------------------------------------------------------------

function handleAction(actionEl, event) {
  const action = actionEl.dataset.action;
  switch (action) {
    case 'play-current':
      enterLevel(currentLevelId());
      break;
    case 'start-level':
      enterLevel(Number(actionEl.dataset.level));
      break;
    case 'filter-levels':
      state.chapterFilter = actionEl.dataset.chapter || 'all';
      refreshFilters();
      refreshLevelGroups();
      break;
    case 'filter-chapter':
      state.chapterFilter = actionEl.dataset.chapter || 'all';
      state.homeScrollY = window.scrollY;
      refreshFilters();
      refreshLevelGroups();
      scrollToId('stages');
      break;
    case 'scroll':
      scrollToId(actionEl.dataset.target);
      break;
    case 'back-to-top':
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      break;
    case 'open-character':
      openCharacterModal(actionEl.dataset.character);
      break;
    case 'open-account-login':
      openAccountModal();
      break;
    case 'account-logout':
      void logoutAccount();
      break;
    case 'guest-name-open':
      openGuestNameModal();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'resume-game':
      closeModal();
      break;
    case 'dismiss-tutorial':
      closeModal();
      break;
    case 'pause':
      openPauseModal(activeSession);
      break;
    case 'exit-request':
      if (activeSession && !activeSession.finished) openPauseModal(activeSession);
      else goHome('stages');
      break;
    case 'exit-game':
      closeModal({ skipCallback: true, restoreFocus: false });
      goHome('stages');
      break;
    case 'restart': {
      if (activeSession?.busy) {
        showToast('等这一拍落定再重新开始吧～');
        break;
      }
      const id = activeSession?.levelId ?? currentLevelId();
      if (state.modal) closeModal({ skipCallback: true, restoreFocus: false });
      enterLevel(id);
      break;
    }
    case 'hint':
      if (activeSession) showHint(activeSession, { auto: false });
      break;
    case 'next-level': {
      const id = Number(actionEl.dataset.level);
      closeModal({ skipCallback: true, restoreFocus: false });
      enterLevel(id);
      break;
    }
    case 'retry-level': {
      const id = Number(actionEl.dataset.level || activeSession?.levelId);
      closeModal({ skipCallback: true, restoreFocus: false });
      enterLevel(id);
      break;
    }
    case 'go-home':
      closeModal({ skipCallback: true, restoreFocus: false });
      goHome('stages');
      break;
    case 'toggle-sfx':
      toggleSetting('sfx');
      break;
    case 'toggle-music':
      toggleSetting('music');
      break;
    case 'reset-progress':
      openResetModal();
      break;
    case 'confirm-reset':
      closeModal({ skipCallback: true, restoreFocus: false });
      resetProgressKeepSettings();
      state.pendingHomeTarget = null;
      if (location.hash.startsWith('#play/')) {
        location.hash = '#home';
      } else {
        showHomeView('top');
      }
      showToast('本地进度已重置，重新从第 1 关出发吧！');
      break;
    case 'show-tutorial':
      openTutorialModal({ fromGame: false });
      break;
    default:
      break;
  }
  // 阻止某些按钮在 form 内或旧浏览器中的默认行为（目前没有 form，留作防御）。
  void event;
}

function initGlobalEvents() {
  document.addEventListener('click', (event) => {
    const homeLink = event.target.closest('[data-home-link]');
    if (homeLink) {
      event.preventDefault();
      if (state.view === 'game') {
        if (activeSession && !activeSession.finished) openPauseModal(activeSession);
        else goHome('top');
      } else {
        if (state.modal) closeModal();
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
      return;
    }
    const sectionLink = event.target.closest('[data-section-link]');
    if (sectionLink) {
      event.preventDefault();
      if (state.view === 'home' && !state.modal) scrollToId(sectionLink.dataset.sectionLink);
      return;
    }
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    if (actionEl.disabled) return;
    handleAction(actionEl, event);
  });

  document.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    if (form.dataset.form === 'login') void submitAccountLogin(form);
    else if (form.dataset.form === 'guest-name') submitGuestName(form);
  });

  refs.themeToggle.addEventListener('click', () => {
    const current = effectiveTheme();
    state.progress.settings.theme = current === 'dark' ? 'light' : 'dark';
    saveProgress();
    applyTheme();
  });
  refs.soundToggle.addEventListener('click', toggleAllSound);

  refs.modalRoot.addEventListener('click', (event) => {
    if (event.target.matches('[data-modal-backdrop]') && state.modal?.dismissible) {
      closeModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;
    if (state.modal) {
      if (event.key === 'Escape') {
        if (state.modal.dismissible) {
          event.preventDefault();
          closeModal();
        }
        return;
      }
      if (event.key === 'Tab') {
        const panel = refs.modalRoot.querySelector('.modal-panel');
        if (!panel) return;
        const focusables = [...panel.querySelectorAll('button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
          (el) => el.offsetParent !== null || el === document.activeElement,
        );
        if (!focusables.length) {
          event.preventDefault();
          panel.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
          event.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
      return;
    }
    if (event.key === 'Escape' && state.view === 'game' && activeSession && !activeSession.finished) {
      if (!activeSession.busy) openPauseModal(activeSession);
    }
  });

  const unlockAudio = () => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
  window.addEventListener('keydown', unlockAudio, { capture: true });

  window.addEventListener('resize', queueFitBoard);
  window.addEventListener('orientationchange', () => window.setTimeout(queueFitBoard, 160));
  window.visualViewport?.addEventListener('resize', queueFitBoard);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (state.progress.settings.theme === 'system') applyTheme();
  });
  window.addEventListener('hashchange', handleRoute);

  if ('fonts' in document) {
    document.fonts.ready.then(queueFitBoard).catch(() => {});
  }
}

function initPwa() {
  if (!('serviceWorker' in navigator)) return;
  if (window.self !== window.top) return;
  if (new URLSearchParams(location.search).has('nosw')) return;
  const allowed = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!allowed) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
}

function initApp() {
  applyTheme();
  updateHeaderSound();
  buildHome();
  initGlobalEvents();
  initPwa();
  handleRoute();
  void restoreAccountSession();
  window.__idolMatch = {
    get state() {
      return {
        view: state.view,
        modal: state.modal?.type ?? null,
        progress: structuredClone(state.progress),
        account: state.account ? { ...state.account } : null,
        accountStatus: state.accountStatus,
        leaderboard: rankedLeaderboard(state.leaderboard).slice(0, 12),
        session: activeSession
          ? {
              levelId: activeSession.levelId,
              busy: activeSession.busy,
              paused: activeSession.paused,
              finished: activeSession.finished,
              selected: activeSession.selected ? { ...activeSession.selected } : null,
              summary: activeSession.game.getSummary(),
            }
          : null,
      };
    },
    getSession: () => activeSession,
    startLevel: (id, options = {}) =>
      startLevel(Number(id), { ...options, force: options.force !== false }),
    enterLevel,
    goHome,
    showHint: (auto = false) => showHint(activeSession, { auto }),
    swap: (a, b) => attemptPlayerSwap(activeSession, a, b),
    openCharacter: openCharacterModal,
    refreshHome,
  };
}

initApp();
