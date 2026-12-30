/**
 * 本地制作人排行榜。
 *
 * 数据仅保存在当前浏览器。榜单把“游客成绩”和“IMSWeb 账号成绩”分别记在
 * 同一本账里；账号显示名来自 IMSWeb 账号会话（profile.displayName），
 * 游客显示名在离开关卡时由玩家填写。两者都同时写入原有的本地进度存档。
 */

export const LEADERBOARD_KEY = 'idol-match-leaderboard-v1';
export const GUEST_NAME_MAX = 20;
export const LEADERBOARD_SIZE = 10;
const MAX_LEVEL = 36;

function newGuestId() {
  try {
    return `g-${crypto.randomUUID()}`;
  } catch {
    return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function defaultStore() {
  return { v: 1, guestId: newGuestId(), guestName: '', entries: {} };
}

function safeName(value, max = 80) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function mergeRecord(previous, result) {
  const old = previous && typeof previous === 'object' ? previous : null;
  const score = Math.max(0, Math.floor(Number(result.score) || 0));
  const stars = Math.min(3, Math.max(1, Math.floor(Number(result.stars) || 1)));
  const maxCombo = Math.max(0, Math.floor(Number(result.maxCombo) || 0));
  return {
    cleared: true,
    bestScore: Math.max(old?.bestScore ?? 0, score),
    stars: Math.max(old?.stars ?? 0, stars),
    maxCombo: Math.max(old?.maxCombo ?? 0, maxCombo),
    playedAt: Date.now(),
  };
}

export function normalizeLeaderboard(raw) {
  const store = defaultStore();
  if (!raw || typeof raw !== 'object') return store;
  if (typeof raw.guestId === 'string' && /^g-[a-z0-9-]{8,}$/i.test(raw.guestId)) store.guestId = raw.guestId;
  store.guestName = safeName(raw.guestName, GUEST_NAME_MAX);
  if (!raw.entries || typeof raw.entries !== 'object') return store;
  for (const candidate of Object.values(raw.entries)) {
    if (!candidate || typeof candidate !== 'object') continue;
    const kind = candidate.kind === 'account' ? 'account' : candidate.kind === 'guest' ? 'guest' : null;
    if (!kind) continue;
    if (kind === 'guest' && candidate.key !== `guest:${store.guestId}`) continue;
    if (kind === 'account' && !Number.isFinite(Number(candidate.uid))) continue;
    const uid = kind === 'account' ? Math.floor(Number(candidate.uid)) : null;
    const key = kind === 'account' ? `account:${uid}` : `guest:${store.guestId}`;
    const records = {};
    if (candidate.records && typeof candidate.records === 'object') {
      for (let levelId = 1; levelId <= MAX_LEVEL; levelId += 1) {
        const record = candidate.records[levelId] ?? candidate.records[String(levelId)];
        if (!record || record.cleared !== true) continue;
        records[levelId] = {
          cleared: true,
          bestScore: Math.max(0, Math.floor(Number(record.bestScore) || 0)),
          stars: Math.min(3, Math.max(1, Math.floor(Number(record.stars) || 1))),
          maxCombo: Math.max(0, Math.floor(Number(record.maxCombo) || 0)),
          playedAt: Math.max(0, Math.floor(Number(record.playedAt) || 0)),
        };
      }
    }
    store.entries[key] = {
      key,
      kind,
      uid,
      name: kind === 'account' ? safeName(candidate.name, 80) : safeName(store.guestName || candidate.name, GUEST_NAME_MAX),
      pendingName: kind === 'guest' ? Boolean(candidate.pendingName) : false,
      records,
      updatedAt: Math.max(0, Math.floor(Number(candidate.updatedAt) || 0)),
    };
  }
  return store;
}

export function loadLeaderboard() {
  try {
    return normalizeLeaderboard(JSON.parse(localStorage.getItem(LEADERBOARD_KEY) || 'null'));
  } catch {
    return defaultStore();
  }
}

export function saveLeaderboard(store) {
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(store));
  } catch {
    /* 存储禁用或配额不足时游戏仍可进行，只是榜单不会跨刷新保留 */
  }
}

export function guestEntryOf(store) {
  return store.entries[`guest:${store.guestId}`] ?? null;
}

export function guestNeedsName(store) {
  return Boolean(guestEntryOf(store)?.pendingName);
}

/**
 * 一局胜利结算时调用：把每个关卡的历史最高成绩合并进对应身份的账本。
 * 本地 progress 的 recordWin 与此函数相互独立，两份数据都会保存。
 */
export function recordLeaderboardResult(store, result) {
  const kind = result.kind === 'account' ? 'account' : 'guest';
  const uid = kind === 'account' ? Math.floor(Number(result.uid)) : null;
  const key = kind === 'account' ? `account:${uid}` : `guest:${store.guestId}`;
  const entry = store.entries[key] ?? {
    key,
    kind,
    uid,
    name: '',
    pendingName: false,
    records: {},
    updatedAt: 0,
  };
  if (kind === 'account') {
    entry.name = safeName(result.name, 80);
  } else {
    entry.name = safeName(store.guestName || entry.name, GUEST_NAME_MAX);
    entry.pendingName = true;
  }
  entry.records[result.levelId] = mergeRecord(entry.records[result.levelId], result);
  entry.updatedAt = Date.now();
  store.entries[key] = entry;
  return entry;
}

/** 登录/恢复会话后把账号账本上的显示名同步为最新的 IMSWeb 制作人名。 */
export function syncAccountName(store, uid, displayName) {
  const entry = store.entries[`account:${Math.floor(Number(uid))}`];
  if (!entry) return false;
  const next = safeName(displayName, 80);
  if (!next || entry.name === next) return false;
  entry.name = next;
  entry.updatedAt = Date.now();
  return true;
}

/** 游客离开游戏时填写/确认制作人名；已有游客成绩会一起改为这个名字。 */
export function setGuestName(store, rawName) {
  const name = safeName(rawName, GUEST_NAME_MAX);
  if (!name) return { ok: false, message: '请填写制作人名（1–20 个字符）。' };
  store.guestName = name;
  const entry = guestEntryOf(store);
  if (entry) {
    entry.name = name;
    entry.pendingName = false;
    entry.updatedAt = Date.now();
  }
  return { ok: true, name };
}

export function rankedLeaderboard(store) {
  return Object.values(store.entries)
    .filter((entry) => entry.name && Object.keys(entry.records).length > 0)
    .map((entry) => {
      const records = Object.values(entry.records);
      return {
        key: entry.key,
        kind: entry.kind,
        uid: entry.uid,
        name: entry.name,
        totalScore: records.reduce((sum, record) => sum + record.bestScore, 0),
        totalStars: records.reduce((sum, record) => sum + record.stars, 0),
        cleared: records.length,
        maxCombo: Math.max(0, ...records.map((record) => record.maxCombo)),
        updatedAt: entry.updatedAt,
        pendingName: Boolean(entry.pendingName),
      };
    })
    .sort(
      (left, right) =>
        right.totalScore - left.totalScore ||
        right.totalStars - left.totalStars ||
        right.cleared - left.cleared ||
        left.updatedAt - right.updatedAt ||
        left.name.localeCompare(right.name, 'zh-CN'),
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}
