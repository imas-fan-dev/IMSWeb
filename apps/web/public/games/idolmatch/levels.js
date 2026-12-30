import { CHAPTERS, CHAPTER_MAP, MECHANIC_TIPS } from './content.js';

/**
 * 棋盘形状：1 = 可放置伙伴的舞台格。
 * 所有形状都保证每一列的可玩格连续，便于稳定掉落与移动端操作。
 */
const SHAPES = {
  full7: Array(7).fill('1111111'),
  full8: Array(8).fill('11111111'),
  capsule8: ['01111110', ...Array(6).fill('11111111'), '01111110'],
  arch8: ['..1111..', '.111111.', ...Array(6).fill('11111111')],
  stage8: ['..1111..', '.111111.', ...Array(4).fill('11111111'), '.111111.', '..1111..'],
  capsule9: ['011111110', ...Array(7).fill('111111111'), '011111110'],
  arch9: ['..11111..', '.1111111.', ...Array(7).fill('111111111')],
  stage9: [
    '..11111..',
    '.1111111.',
    ...Array(5).fill('111111111'),
    '.1111111.',
    '..11111..',
  ],
  vase9: [
    '.1111111.',
    '.1111111.',
    ...Array(5).fill('111111111'),
    '.1111111.',
    '.1111111.',
  ],
};

/**
 * 将一组坐标按棋盘水平、垂直中心线镜像，加快手动关卡设计。
 * 每个元素为 [row, col, hp?]，返回去重后的坐标与层数。
 */
function sym(rows, cols, base) {
  const map = new Map();
  for (const [r, c, hp = 1] of base) {
    for (const rr of [r, rows - 1 - r]) {
      for (const cc of [c, cols - 1 - c]) {
        const key = `${rr},${cc}`;
        const previous = map.get(key);
        map.set(key, [rr, cc, Math.max(previous?.[2] ?? 0, hp)]);
      }
    }
  }
  return [...map.values()];
}

function digitGrid(rows, cols, entries) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (const [r, c, hp = 1] of entries) {
    if (!grid[r] || grid[r][c] === undefined) {
      throw new Error(`阻挡物坐标越界：${r},${c}`);
    }
    grid[r][c] = Math.max(grid[r][c], hp);
  }
  return grid.map((row) => row.join(''));
}

function makeLevel(config) {
  const {
    id,
    chapterId,
    name,
    shape,
    moves,
    score,
    collect = {},
    ice = [],
    box = [],
    seed = 1000 + id * 37,
    star2 = null,
    star3 = null,
    tipKey = 'basic',
    subtitle = '',
  } = config;
  const chapter = CHAPTER_MAP[chapterId];
  if (!chapter) throw new Error(`未知章节：${chapterId}`);
  const mask = SHAPES[shape];
  if (!mask) throw new Error(`未知棋盘形状：${shape}`);
  const rows = mask.length;
  const cols = mask[0].length;
  const playable = mask.map((line) => line.split('').map((ch) => ch === '1'));

  const validateCells = (cells, kind) => {
    const seen = new Set();
    for (const [r, c, hp = 1] of cells) {
      if (!playable[r]?.[c]) {
        throw new Error(`关卡 ${id} 的${kind}落在不可用格：${r},${c}（${shape}）`);
      }
      const key = `${r},${c}`;
      if (seen.has(key)) {
        throw new Error(`关卡 ${id} 的${kind}坐标重复：${r},${c}`);
      }
      seen.add(key);
      if (![1, 2].includes(hp)) throw new Error(`关卡 ${id} 的${kind}层数只能是 1 或 2`);
    }
  };
  validateCells(ice, '冰块');
  validateCells(box, '应援箱');
  const iceKeys = new Set(ice.map(([r, c]) => `${r},${c}`));
  for (const [r, c] of box) {
    if (iceKeys.has(`${r},${c}`)) {
      throw new Error(`关卡 ${id} 的冰块与应援箱重叠：${r},${c}`);
    }
  }
  for (const type of Object.keys(collect)) {
    if (!chapter.types.includes(type)) {
      throw new Error(`关卡 ${id} 要收集的伙伴 ${type} 不在本章阵容中`);
    }
  }

  const goals = [{ kind: 'score', target: score }];
  for (const [type, target] of Object.entries(collect)) {
    if (target > 0) goals.push({ kind: 'collect', type, target });
  }
  if (ice.length) goals.push({ kind: 'ice', target: ice.length });
  if (box.length) goals.push({ kind: 'box', target: box.length });

  const roundFifty = (value) => Math.round(value / 50) * 50;
  return {
    id,
    chapterId,
    name,
    subtitle,
    shape,
    rows,
    cols,
    types: chapter.types.slice(),
    mask,
    moves,
    goals,
    ice: digitGrid(rows, cols, ice),
    boxes: digitGrid(rows, cols, box),
    iceCount: ice.length,
    boxCount: box.length,
    iceLayers: ice.reduce((sum, [, , hp = 1]) => sum + hp, 0),
    boxLayers: box.reduce((sum, [, , hp = 1]) => sum + hp, 0),
    star2: star2 ?? roundFifty(score + 50),
    star3: star3 ?? roundFifty(score + 150),
    difficulty: Math.min(5, Math.ceil((id - 0.01) / 7.2)),
    seed,
    tipKey,
    tip: MECHANIC_TIPS[tipKey] ?? MECHANIC_TIPS.basic,
    accentTone: chapter.tone,
  };
}

const rawLevels = [
  // ───────────────────────── 第一章 · 初星序曲 ─────────────────────────
  {
    id: 1,
    chapterId: 1,
    name: '初次登台',
    subtitle: '把三颗星连成第一束光',
    shape: 'full7',
    moves: 24,
    score: 800,
    tipKey: 'basic',
    seed: 1101,
  },
  {
    id: 2,
    chapterId: 1,
    name: '三颗星的约定',
    subtitle: '先定一个小目标：收集果然芽',
    shape: 'full7',
    moves: 22,
    score: 900,
    collect: { f: 14 },
    tipKey: 'basic',
    seed: 1202,
  },
  {
    id: 3,
    chapterId: 1,
    name: '四连的魔法',
    subtitle: '连出第一根聚光魔杖',
    shape: 'full8',
    moves: 22,
    score: 1100,
    collect: { e: 15, g: 12 },
    tipKey: 'four',
    seed: 1303,
  },
  {
    id: 4,
    chapterId: 1,
    name: '安可预演',
    subtitle: '五连会掉下一颗安可星',
    shape: 'full8',
    moves: 21,
    score: 1300,
    collect: { f: 16, h: 14 },
    tipKey: 'five',
    seed: 1404,
  },
  {
    id: 5,
    chapterId: 1,
    name: '直角聚光',
    subtitle: '让横竖两束光在中心交叉',
    shape: 'full8',
    moves: 21,
    score: 1500,
    collect: { a: 16, e: 14 },
    tipKey: 'cross',
    seed: 1505,
  },
  {
    id: 6,
    chapterId: 1,
    name: '序曲终章',
    subtitle: '带着三种聚光道具完成首演',
    shape: 'capsule8',
    moves: 19,
    score: 1650,
    collect: { g: 15, h: 15, f: 17 },
    tipKey: 'combo',
    seed: 1606,
  },

  // ───────────────────────── 第二章 · 晴空浪游 ─────────────────────────
  {
    id: 7,
    chapterId: 2,
    name: '融冰序章',
    subtitle: '让冰块格上的伙伴参与消除',
    shape: 'full8',
    moves: 25,
    score: 1100,
    collect: { b: 9 },
    ice: sym(8, 8, [
      [1, 2],
      [3, 3],
    ]),
    tipKey: 'ice',
    seed: 2707,
  },
  {
    id: 8,
    chapterId: 2,
    name: '蓝调涟漪',
    subtitle: '别让边角的冰块被遗忘',
    shape: 'capsule8',
    moves: 24,
    score: 1400,
    collect: { c: 13 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 1],
      [3, 3],
    ]),
    tipKey: 'ice',
    seed: 2808,
  },
  {
    id: 9,
    chapterId: 2,
    name: '冻结的节拍',
    subtitle: '用四连魔杖一次扫过一排冰',
    shape: 'full8',
    moves: 23,
    score: 1650,
    collect: { i: 14, k: 10 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 3],
      [3, 1],
    ]),
    tipKey: 'four',
    seed: 2909,
  },
  {
    id: 10,
    chapterId: 2,
    name: '滑冰练习曲',
    subtitle: '把角落的冰留到最后处理也不迟',
    shape: 'capsule8',
    moves: 21,
    score: 2100,
    collect: { b: 16 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 1],
      [2, 3],
      [3, 2],
    ]),
    tipKey: 'ice',
    seed: 21010,
  },
  {
    id: 11,
    chapterId: 2,
    name: '电光破冰',
    subtitle: '组合道具，把融冰进度追回来',
    shape: 'full8',
    moves: 20,
    score: 2200,
    collect: { a: 17, i: 15 },
    ice: sym(8, 8, [
      [1, 1],
      [2, 2],
      [3, 1],
      [3, 3],
    ]),
    tipKey: 'combo',
    seed: 21111,
  },
  {
    id: 12,
    chapterId: 2,
    name: '晴空破晓',
    subtitle: '在最后一步前把整片冰面点亮',
    shape: 'capsule8',
    moves: 19,
    score: 2300,
    collect: { c: 17, k: 14 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 1],
      [2, 3],
      [3, 2],
      [4, 3],
    ]),
    tipKey: 'ice',
    seed: 21212,
  },

  // ───────────────────────── 第三章 · 柠檬电波 ─────────────────────────
  {
    id: 13,
    chapterId: 3,
    name: '后台的应援箱',
    subtitle: '消除箱子四周的伙伴就能敲开它',
    shape: 'full8',
    moves: 17,
    score: 2000,
    collect: { n: 19 },
    box: sym(8, 8, [
      [2, 2],
      [4, 3],
    ]),
    tipKey: 'box',
    seed: 31313,
  },
  {
    id: 14,
    chapterId: 3,
    name: '柑橘汽水',
    subtitle: '把魔杖横过来，扫开一排应援箱',
    shape: 'capsule8',
    moves: 18,
    score: 2100,
    collect: { o: 17, m: 14 },
    box: sym(8, 8, [
      [1, 2],
      [3, 3],
    ]),
    tipKey: 'box',
    seed: 31414,
  },
  {
    id: 15,
    chapterId: 3,
    name: '电波干扰',
    subtitle: '箱子和收集目标，两边都要顾到',
    shape: 'full8',
    moves: 17,
    score: 2300,
    collect: { c: 18, f: 16 },
    box: sym(8, 8, [
      [2, 2],
      [3, 3],
    ]),
    tipKey: 'combo',
    seed: 31515,
  },
  {
    id: 16,
    chapterId: 3,
    name: '柠檬回旋',
    subtitle: '从边路绕进去，别被箱子堵住节奏',
    shape: 'capsule8',
    moves: 19,
    score: 2600,
    collect: { n: 20, o: 16 },
    box: sym(8, 8, [
      [1, 3],
      [3, 1],
      [4, 2],
    ]),
    tipKey: 'box',
    seed: 31616,
  },
  {
    id: 17,
    chapterId: 3,
    name: '满格信号',
    subtitle: '五连安可星会是你清场的好帮手',
    shape: 'full8',
    moves: 20,
    score: 2450,
    collect: { m: 17, g: 16 },
    box: sym(8, 8, [
      [1, 1],
      [2, 3],
      [3, 2],
    ]),
    tipKey: 'five',
    seed: 31717,
  },
  {
    id: 18,
    chapterId: 3,
    name: '金色落幕',
    subtitle: '电波终点站，带着三份收集目标冲刺',
    shape: 'capsule8',
    moves: 19,
    score: 2500,
    collect: { f: 18, n: 16, c: 16 },
    box: sym(8, 8, [
      [1, 2],
      [2, 3],
      [3, 1],
    ]),
    tipKey: 'combo',
    seed: 31818,
  },

  // ───────────────────────── 第四章 · 薄荷奇遇 ─────────────────────────
  {
    id: 19,
    chapterId: 4,
    name: '薄荷初遇',
    subtitle: '冰块和应援箱第一次同台',
    shape: 'capsule8',
    moves: 16,
    score: 2100,
    collect: { e: 17 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 1],
    ]),
    box: sym(8, 8, [[3, 3]]),
    tipKey: 'combo',
    seed: 41919,
  },
  {
    id: 20,
    chapterId: 4,
    name: '双倍清凉',
    subtitle: '厚冰块要命中两次，别在半路停手',
    shape: 'arch8',
    moves: 20,
    score: 2300,
    collect: { g: 17, p: 12 },
    ice: sym(8, 8, [
      [1, 2, 1],
      [2, 1, 1],
      [2, 3, 1],
      [3, 3, 2],
    ]),
    box: sym(8, 8, [
      [3, 1, 1],
      [4, 2, 2],
    ]),
    tipKey: 'heavy',
    seed: 42020,
  },
  {
    id: 21,
    chapterId: 4,
    name: '雾中节拍',
    subtitle: '双层应援箱挡路，先敲开一个缺口',
    shape: 'stage8',
    moves: 22,
    score: 2350,
    collect: { h: 16, l: 13 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 1],
      [3, 3],
      [4, 2],
    ]),
    box: sym(8, 8, [
      [1, 1],
      [5, 3],
    ]),
    tipKey: 'heavy',
    seed: 42121,
  },
  {
    id: 22,
    chapterId: 4,
    name: '绿意漫游',
    subtitle: '让安可星与魔杖替你扫清厚冰',
    shape: 'full8',
    moves: 18,
    score: 2600,
    collect: { k: 17, e: 17 },
    ice: sym(8, 8, [
      [1, 1],
      [1, 3],
      [2, 2],
      [3, 1],
      [4, 3],
    ]),
    box: sym(8, 8, [
      [2, 3],
      [4, 2],
      [5, 3],
    ]),
    tipKey: 'combo',
    seed: 42222,
  },
  {
    id: 23,
    chapterId: 4,
    name: '薄荷风暴',
    subtitle: '在菱形舞台上找回属于你的节奏',
    shape: 'stage8',
    moves: 21,
    score: 2750,
    collect: { p: 17, g: 16 },
    ice: sym(8, 8, [
      [1, 3],
      [2, 1],
      [2, 3, 2],
      [3, 2],
      [4, 1],
    ]),
    box: sym(8, 8, [
      [3, 3],
      [5, 2],
    ]),
    tipKey: 'heavy',
    seed: 42323,
  },
  {
    id: 24,
    chapterId: 4,
    name: '清凉终幕',
    subtitle: '所有新机制一起上场，稳住最后的节拍',
    shape: 'arch8',
    moves: 21,
    score: 2700,
    collect: { e: 16, h: 14, l: 12 },
    ice: sym(8, 8, [
      [1, 2],
      [2, 1, 2],
      [2, 3],
      [3, 2],
      [4, 1],
    ]),
    box: sym(8, 8, [
      [1, 3],
      [5, 2],
    ]),
    tipKey: 'combo',
    seed: 42424,
  },

  // ───────────────────────── 第五章 · 星夜梦游 ─────────────────────────
  {
    id: 25,
    chapterId: 5,
    name: '星光入场',
    subtitle: '九宫舞台亮灯，七位伙伴初次集结',
    shape: 'capsule9',
    moves: 20,
    score: 1900,
    collect: { d: 11 },
    ice: sym(9, 9, [
      [1, 2],
      [2, 4],
      [3, 1],
    ]),
    box: sym(9, 9, [
      [2, 2],
    ]),
    tipKey: 'ice',
    seed: 52525,
  },
  {
    id: 26,
    chapterId: 5,
    name: '月下摇篮',
    subtitle: '把两枚梦境伙伴都收进演出名单',
    shape: 'capsule9',
    moves: 21,
    score: 2300,
    collect: { j: 14, m: 14 },
    ice: sym(9, 9, [
      [1, 2],
      [1, 4],
      [2, 2],
    ]),
    box: sym(9, 9, [
      [2, 3],
      [4, 2],
    ]),
    tipKey: 'combo',
    seed: 52626,
  },
  {
    id: 27,
    chapterId: 5,
    name: '星图折页',
    subtitle: '厚冰挡在星图中央，从四角拆开它',
    shape: 'stage9',
    moves: 23,
    score: 2300,
    collect: { l: 14, o: 14 },
    ice: sym(9, 9, [
      [1, 3],
      [2, 1],
      [2, 4, 2],
      [3, 2],
    ]),
    box: sym(9, 9, [
      [2, 3],
      [4, 2],
    ]),
    tipKey: 'heavy',
    seed: 52727,
  },
  {
    id: 28,
    chapterId: 5,
    name: '云上梦游',
    subtitle: '在拱顶舞台上完成收集与清障的双重任务',
    shape: 'arch9',
    moves: 23,
    score: 2700,
    collect: { n: 17, d: 13 },
    ice: sym(9, 9, [
      [1, 2],
      [2, 1],
      [3, 2],
    ]),
    box: sym(9, 9, [
      [2, 2],
      [4, 4],
    ]),
    tipKey: 'combo',
    seed: 52828,
  },
  {
    id: 29,
    chapterId: 5,
    name: '梦境变奏',
    subtitle: '把中央的阻碍化成一次漂亮的连击',
    shape: 'vase9',
    moves: 22,
    score: 2750,
    collect: { p: 16, j: 14 },
    ice: sym(9, 9, [
      [1, 2],
      [1, 4],
      [2, 1],
      [2, 3, 2],
    ]),
    box: sym(9, 9, [
      [2, 2],
      [4, 1],
    ]),
    tipKey: 'heavy',
    seed: 52929,
  },
  {
    id: 30,
    chapterId: 5,
    name: '星夜终曲',
    subtitle: '梦醒之前，把星图上的阻碍全部点亮',
    shape: 'stage9',
    moves: 22,
    score: 2500,
    collect: { m: 14, d: 12, o: 12 },
    ice: sym(9, 9, [
      [1, 3],
      [2, 1],
      [3, 2],
    ]),
    box: sym(9, 9, [
      [2, 2],
      [4, 4],
    ]),
    tipKey: 'combo',
    seed: 53030,
  },

  // ───────────────────────── 第六章 · 终场安可 ─────────────────────────
  {
    id: 31,
    chapterId: 6,
    name: '全员集合',
    subtitle: '八位伙伴登上九宫舞台，安可开始',
    shape: 'capsule9',
    moves: 24,
    score: 1900,
    collect: { a: 13, b: 12 },
    ice: sym(9, 9, [
      [2, 4],
      [3, 3],
    ]),
    box: sym(9, 9, [
      [4, 2],
    ]),
    tipKey: 'heavy',
    seed: 63131,
  },
  {
    id: 32,
    chapterId: 6,
    name: '全速前进',
    subtitle: '冰面与箱阵轮流出现，别让节奏散掉',
    shape: 'arch9',
    moves: 24,
    score: 1700,
    collect: { c: 12, d: 10 },
    ice: sym(9, 9, [
      [2, 4],
      [3, 3],
      [4, 1],
    ]),
    box: sym(9, 9, [
      [4, 2],
    ]),
    tipKey: 'combo',
    seed: 63232,
  },
  {
    id: 33,
    chapterId: 6,
    name: '闪耀焦点',
    subtitle: '让每一次连锁都把进度往前推一大步',
    shape: 'vase9',
    moves: 24,
    score: 1950,
    collect: { f: 13, j: 12 },
    ice: sym(9, 9, [
      [2, 4],
      [3, 3],
      [4, 2],
    ]),
    box: sym(9, 9, [
      [3, 4],
      [4, 1],
    ]),
    tipKey: 'heavy',
    seed: 63333,
  },
  {
    id: 34,
    chapterId: 6,
    name: '极光风暴',
    subtitle: '把道具组合留到最关键的一拍',
    shape: 'stage9',
    moves: 24,
    score: 1800,
    collect: { p: 13, n: 11 },
    ice: sym(9, 9, [
      [2, 4],
      [3, 3],
      [4, 1],
    ]),
    box: sym(9, 9, [
      [4, 2],
      [3, 4],
    ]),
    tipKey: 'combo',
    seed: 63434,
  },
  {
    id: 35,
    chapterId: 6,
    name: '最后一束光',
    subtitle: '三种收集、两片阻碍，把每一拍都算清楚',
    shape: 'arch9',
    moves: 24,
    score: 2000,
    collect: { b: 14, d: 12, c: 12 },
    ice: sym(9, 9, [
      [2, 4],
      [3, 3],
      [4, 1],
    ]),
    box: sym(9, 9, [
      [3, 4],
      [4, 2],
    ]),
    tipKey: 'heavy',
    seed: 63535,
  },
  {
    id: 36,
    chapterId: 6,
    name: '终场安可',
    subtitle: '把整场巡演最亮的节拍，留在这一刻',
    shape: 'capsule9',
    moves: 24,
    score: 2000,
    collect: { a: 13, f: 13, j: 11, p: 11 },
    ice: sym(9, 9, [
      [2, 4],
      [3, 3],
      [4, 1],
      [4, 2],
    ]),
    box: sym(9, 9, [
      [3, 4],
      [4, 4],
    ]),
    tipKey: 'combo',
    seed: 63636,
  },
];

export const LEVELS = rawLevels.map(makeLevel);
export const LEVEL_MAP = Object.fromEntries(LEVELS.map((level) => [level.id, level]));
export { CHAPTERS };

export const CHAPTER_LEVELS = Object.fromEntries(
  CHAPTERS.map((chapter) => [chapter.id, LEVELS.filter((level) => level.chapterId === chapter.id)]),
);

export const GAME_STATS = {
  levelCount: LEVELS.length,
  chapterCount: CHAPTERS.length,
  characterCount: 16,
  maxRows: Math.max(...LEVELS.map((level) => level.rows)),
  maxCols: Math.max(...LEVELS.map((level) => level.cols)),
};

/** 给界面使用的短目标说明（不依赖任何 DOM）。 */
export function goalText(goal) {
  switch (goal.kind) {
    case 'score':
      return `达到 ${Number(goal.target).toLocaleString('zh-CN')} 分`;
    case 'collect':
      return `收集 ${goal.target} 位伙伴`;
    case 'ice':
      return `融化解锁 ${goal.target} 块冰`;
    case 'box':
      return `敲开 ${goal.target} 个应援箱`;
    default:
      return '';
  }
}

export function levelUnlockInfo(levelId) {
  return LEVEL_MAP[levelId] ?? null;
}
