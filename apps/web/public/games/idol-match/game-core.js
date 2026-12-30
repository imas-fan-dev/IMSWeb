/**
 * 星屑消消乐 · 纯逻辑三消引擎
 * 不依赖 DOM，可同时在浏览器和 Node.js 中运行。
 *
 * 规则速览：
 *  - 交换相邻的两枚舞台伙伴，连成 3 枚及以上即可消除。
 *  - 横向 / 纵向四连 → 生成清整行 / 整列的「聚光魔杖」。
 *  - 五连 → 生成「安可星」，与普通伙伴交换可清除场上全部同款。
 *  - 直角 / T 形交叉 → 生成「聚光花球」，引爆周围 3×3。
 *  - 两个道具相邻交换（无需普通三连）也能触发组合效果。
 *  - 冰块随所在格子的伙伴被消除而融化；应援箱被相邻消除或道具扫到时打开。
 */

export const POINTS_PER_TILE = 10;

export const SPECIAL_META = {
  row: { name: '聚光横笛', short: '横', glyph: '↔' },
  col: { name: '聚光竖琴', short: '竖', glyph: '↕' },
  bomb: { name: '聚光花球', short: '爆', glyph: '✦' },
  rainbow: { name: '安可星', short: '星', glyph: '★' },
};

export class SeededRng {
  constructor(seed = 1) {
    this.state = (Number(seed) >>> 0) || 1;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(max) {
    return Math.floor(this.next() * max);
  }

  pick(list) {
    return list[this.int(list.length)];
  }

  shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = this.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  clone() {
    const copy = new SeededRng(1);
    copy.state = this.state;
    return copy;
  }
}

export function comboMultiplier(combo) {
  return Math.min(5, 1 + Math.max(0, combo - 1) * 0.5);
}

export function cloneTiles(grid) {
  return grid.map((row) =>
    row.map((tile) => (tile ? { id: tile.id, type: tile.type, special: tile.special } : null)),
  );
}

export function cloneMatrix(matrix) {
  return matrix.map((row) => row.slice());
}

function countMatrix(matrix) {
  let count = 0;
  for (const row of matrix) for (const value of row) if (value > 0) count += 1;
  return count;
}

function parseDigits(rows, cols, source) {
  const out = Array.from({ length: rows }, () => Array(cols).fill(0));
  if (!source) return out;
  for (let r = 0; r < rows; r += 1) {
    const line = source[r] ?? '';
    for (let c = 0; c < cols; c += 1) {
      const value = Number(line[c] ?? 0);
      if (Number.isFinite(value) && value > 0) out[r][c] = value;
    }
  }
  return out;
}

export class MatchGame {
  /**
   * @param {object} level 关卡定义（见 levels.js）
   * @param {{seed?: number}} options
   */
  constructor(level, options = {}) {
    this.level = level;
    this.rows = level.rows;
    this.cols = level.cols;
    this.types = level.types.slice();
    this.rng = new SeededRng(options.seed ?? level.seed ?? 1);
    this.seed = options.seed ?? level.seed ?? 1;

    const mask = level.mask ?? Array(this.rows).fill('1'.repeat(this.cols));
    this.playable = Array.from({ length: this.rows }, (_, r) =>
      Array.from({ length: this.cols }, (_, c) => mask[r]?.[c] === '1'),
    );
    this.ice = parseDigits(this.rows, this.cols, level.ice);
    this.boxes = parseDigits(this.rows, this.cols, level.boxes);

    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c < this.cols; c += 1) {
        if (!this.playable[r][c]) {
          this.ice[r][c] = 0;
          this.boxes[r][c] = 0;
        }
        if (this.ice[r][c] > 0) this.boxes[r][c] = 0;
      }
    }

    this.initialIce = countMatrix(this.ice);
    this.initialBoxes = countMatrix(this.boxes);
    this.goals = level.goals.map((goal) => ({ ...goal }));
    this.movesLeft = level.moves;
    this.movesMade = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.status = 'playing';
    this.nextTileId = 1;
    this.lastSwap = null;
    this.progress = { score: 0, collected: {}, ice: 0, box: 0 };
    for (const goal of this.goals) {
      if (goal.kind === 'collect' && !(goal.type in this.progress.collected)) {
        this.progress.collected[goal.type] = 0;
      }
    }
    this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
    this._generatePlayableLayout();
  }

  // ---------------------------------------------------------------------------
  // Board generation / helpers
  // ---------------------------------------------------------------------------

  key(r, c) {
    return r * this.cols + c;
  }

  posOf(key) {
    return { r: Math.floor(key / this.cols), c: key % this.cols };
  }

  inBounds(r, c) {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  isPlayable(r, c) {
    return this.inBounds(r, c) && this.playable[r][c];
  }

  tileAt(r, c) {
    return this.inBounds(r, c) ? this.grid[r][c] : null;
  }

  canHoldTile(r, c) {
    return this.isPlayable(r, c) && this.boxes[r][c] === 0;
  }

  _wrapSpecial(tile, special) {
    return { ...tile, special };
  }

  _randomType(exclude = []) {
    const pool = this.types.filter((type) => !exclude.includes(type));
    return this.rng.pick(pool.length ? pool : this.types);
  }

  _newTile(type = null, special = null) {
    return {
      id: this.nextTileId++,
      type: type ?? this._randomType(),
      special,
    };
  }

  /**
   * 生成一个不包含初始三连、且至少有一步可走的棋盘。
   * 冰块和应援箱保持关卡设定不变。
   */
  _generatePlayableLayout() {
    for (let attempt = 0; attempt < 600; attempt += 1) {
      this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
      let ok = true;
      for (let r = 0; r < this.rows && ok; r += 1) {
        for (let c = 0; c < this.cols; c += 1) {
          if (!this.canHoldTile(r, c)) continue;
          const banned = new Set();
          const l1 = c >= 1 ? this.grid[r][c - 1] : null;
          const l2 = c >= 2 ? this.grid[r][c - 2] : null;
          if (l1 && l2 && l1.type === l2.type) banned.add(l1.type);
          const u1 = r >= 1 ? this.grid[r - 1][c] : null;
          const u2 = r >= 2 ? this.grid[r - 2][c] : null;
          if (u1 && u2 && u1.type === u2.type) banned.add(u1.type);
          const pool = this.types.filter((type) => !banned.has(type));
          if (!pool.length) {
            ok = false;
            break;
          }
          this.grid[r][c] = this._newTile(this.rng.pick(pool));
        }
      }
      if (!ok) continue;
      if (this.findRuns().length > 0) continue;
      if (this.findHint()) return;
    }
    throw new Error(`无法为关卡 ${this.level.id ?? this.level.name} 生成可玩棋盘`);
  }

  _reshuffle() {
    this._generatePlayableLayout();
    return {
      kind: 'shuffle',
      board: cloneTiles(this.grid),
      score: this.score,
      movesLeft: this.movesLeft,
      progress: structuredClone(this.progress),
    };
  }

  // ---------------------------------------------------------------------------
  // Match detection
  // ---------------------------------------------------------------------------

  findRuns() {
    const runs = [];
    for (let r = 0; r < this.rows; r += 1) {
      let c = 0;
      while (c < this.cols) {
        const first = this.grid[r][c];
        if (!first) {
          c += 1;
          continue;
        }
        let end = c + 1;
        while (end < this.cols && this.grid[r][end]?.type === first.type) end += 1;
        const len = end - c;
        if (len >= 3) {
          runs.push({
            dir: 'h',
            len,
            type: first.type,
            cells: Array.from({ length: len }, (_, i) => ({ r, c: c + i })),
          });
        }
        c = end;
      }
    }
    for (let c = 0; c < this.cols; c += 1) {
      let r = 0;
      while (r < this.rows) {
        const first = this.grid[r][c];
        if (!first) {
          r += 1;
          continue;
        }
        let end = r + 1;
        while (end < this.rows && this.grid[end][c]?.type === first.type) end += 1;
        const len = end - r;
        if (len >= 3) {
          runs.push({
            dir: 'v',
            len,
            type: first.type,
            cells: Array.from({ length: len }, (_, i) => ({ r: r + i, c })),
          });
        }
        r = end;
      }
    }
    return runs;
  }

  _hasMatchAt(r, c) {
    const tile = this.grid[r][c];
    if (!tile) return false;
    const type = tile.type;
    let horizontal = 1;
    for (let cc = c - 1; cc >= 0 && this.grid[r][cc]?.type === type; cc -= 1) horizontal += 1;
    for (let cc = c + 1; cc < this.cols && this.grid[r][cc]?.type === type; cc += 1) horizontal += 1;
    if (horizontal >= 3) return true;
    let vertical = 1;
    for (let rr = r - 1; rr >= 0 && this.grid[rr][c]?.type === type; rr -= 1) vertical += 1;
    for (let rr = r + 1; rr < this.rows && this.grid[rr][c]?.type === type; rr += 1) vertical += 1;
    return vertical >= 3;
  }

  _swapCells(a, b) {
    const temp = this.grid[a.r][a.c];
    this.grid[a.r][a.c] = this.grid[b.r][b.c];
    this.grid[b.r][b.c] = temp;
  }

  _pairIsSpecialMove(ta, tb) {
    if (!ta || !tb) return false;
    if (ta.special === 'rainbow' || tb.special === 'rainbow') return true;
    return Boolean(ta.special && tb.special);
  }

  _pairWouldMatch(a, b) {
    const ta = this.grid[a.r]?.[a.c];
    const tb = this.grid[b.r]?.[b.c];
    if (!ta || !tb) return false;
    if (this._pairIsSpecialMove(ta, tb)) return true;
    this._swapCells(a, b);
    const ok = this._hasMatchAt(a.r, a.c) || this._hasMatchAt(b.r, b.c);
    this._swapCells(a, b);
    return ok;
  }

  getLegalMoves() {
    const moves = [];
    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c < this.cols; c += 1) {
        if (!this.grid[r][c]) continue;
        for (const [dr, dc] of [
          [0, 1],
          [1, 0],
        ]) {
          const nr = r + dr;
          const nc = c + dc;
          if (!this.inBounds(nr, nc) || !this.grid[nr][nc]) continue;
          const a = { r, c };
          const b = { r: nr, c: nc };
          if (this._pairWouldMatch(a, b)) moves.push({ a, b });
        }
      }
    }
    return moves;
  }

  /**
   * 返回一个合法交换；若棋盘上仍有可消步骤则绝不会返回 null。
   */
  findHint() {
    let best = null;
    let bestValue = -1;
    const moves = this.getLegalMoves();
    for (const move of moves) {
      // 对提示做一层轻量加权：优先提示能生成道具或触发道具的交换。
      const ta = this.grid[move.a.r][move.a.c];
      const tb = this.grid[move.b.r][move.b.c];
      let value = 0;
      if (ta.special === 'rainbow' || tb.special === 'rainbow') value = 6;
      else if (ta.special && tb.special) value = 5;
      else {
        this._swapCells(move.a, move.b);
        const runs = this.findRuns();
        this._swapCells(move.a, move.b);
        for (const run of runs) {
          if (run.len >= 5) value += 4;
          else if (run.len === 4) value += 2;
          else value += 1;
        }
        if (ta.special || tb.special) value += 1;
      }
      if (value > bestValue) {
        bestValue = value;
        best = move;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Goal progress
  // ---------------------------------------------------------------------------

  goalCurrent(goal, progress = this.progress) {
    switch (goal.kind) {
      case 'score':
        return progress.score;
      case 'collect':
        return progress.collected[goal.type] ?? 0;
      case 'ice':
        return progress.ice;
      case 'box':
        return progress.box;
      default:
        return 0;
    }
  }

  isGoalComplete(goal, progress = this.progress) {
    return this.goalCurrent(goal, progress) >= goal.target;
  }

  allGoalsComplete(progress = this.progress) {
    return this.goals.every((goal) => this.isGoalComplete(goal, progress));
  }

  starsFor(score = this.score) {
    if (this.status !== 'won') return 0;
    return 1 + (score >= this.level.star2 ? 1 : 0) + (score >= this.level.star3 ? 1 : 0);
  }

  _updateStatus() {
    if (this.status === 'won' || this.status === 'lost') return;
    if (this.allGoalsComplete()) this.status = 'won';
    else if (this.movesLeft <= 0) this.status = 'lost';
  }

  // ---------------------------------------------------------------------------
  // Special creation / combo planning
  // ---------------------------------------------------------------------------

  _choosePivots(runs, swappedCells = []) {
    const cellRunsH = new Map();
    const cellRunsV = new Map();
    const runCells = new Set();
    const seenRuns = new Set();
    for (const run of runs) {
      if (seenRuns.has(run)) continue;
      seenRuns.add(run);
      for (const cell of run.cells) {
        const k = this.key(cell.r, cell.c);
        runCells.add(k);
        if (run.dir === 'h') cellRunsH.set(k, run);
        else cellRunsV.set(k, run);
      }
    }

    const swappedKeys = new Set(swappedCells.map((cell) => this.key(cell.r, cell.c)));
    const pivots = new Map();
    const handled = new Set();

    // 先处理交叉点：L / T 形 → 花球；包含五连的交叉 → 安可星。
    for (const k of runCells) {
      const hr = cellRunsH.get(k);
      const vr = cellRunsV.get(k);
      if (!hr || !vr) continue;
      if (handled.has(hr) || handled.has(vr)) continue;
      const { r, c } = this.posOf(k);
      const tile = this.grid[r][c];
      if (!tile || tile.special) continue;
      const special = hr.len >= 5 || vr.len >= 5 ? 'rainbow' : 'bomb';
      pivots.set(k, { r, c, id: tile.id, type: tile.type, special });
      handled.add(hr);
      handled.add(vr);
    }

    // 再处理未生成道具的四连 / 五连直线。
    for (const run of runs) {
      if (handled.has(run) || run.len < 4) continue;
      const candidates = run.cells.filter((cell) => {
        const k = this.key(cell.r, cell.c);
        const tile = this.grid[cell.r][cell.c];
        return !pivots.has(k) && tile && !tile.special;
      });
      if (!candidates.length) continue;
      let pivotCell =
        candidates.find((cell) => swappedKeys.has(this.key(cell.r, cell.c))) ??
        candidates[Math.floor((candidates.length - 1) / 2)];
      const { r, c } = pivotCell;
      const tile = this.grid[r][c];
      const special = run.len >= 5 ? 'rainbow' : run.dir === 'h' ? 'row' : 'col';
      pivots.set(this.key(r, c), { r, c, id: tile.id, type: tile.type, special });
      handled.add(run);
    }

    return { runCells, pivots };
  }

  _mostCommonType() {
    const counts = new Map();
    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c < this.cols; c += 1) {
        const tile = this.grid[r][c];
        if (!tile || tile.special === 'rainbow') continue;
        counts.set(tile.type, (counts.get(tile.type) ?? 0) + 1);
      }
    }
    let bestType = this.types[0];
    let bestCount = -1;
    for (const type of this.types) {
      const count = counts.get(type) ?? 0;
      if (count > bestCount) {
        bestType = type;
        bestCount = count;
      }
    }
    return bestType;
  }

  /**
   * 分析交换位置上的两枚伙伴是否构成道具组合。
   * 必须在交换完成后调用。可能将「安可星 + 魔杖/花球」范围内的同款暂时转成道具。
   */
  _planSpecialCombo(a, b) {
    const ta = this.grid[a.r][a.c];
    const tb = this.grid[b.r][b.c];
    if (!ta || !tb) return null;
    const ka = this.key(a.r, a.c);
    const kb = this.key(b.r, b.c);
    const plan = { seeds: new Set(), preActivated: new Set(), effects: [], directBoxes: new Set() };

    const specialsA = ta.special === 'rainbow';
    const specialsB = tb.special === 'rainbow';

    if (specialsA && specialsB) {
      for (let r = 0; r < this.rows; r += 1) {
        for (let c = 0; c < this.cols; c += 1) {
          if (this.grid[r][c]) plan.seeds.add(this.key(r, c));
          if (this.boxes[r][c] > 0) plan.directBoxes.add(this.key(r, c));
        }
      }
      plan.preActivated.add(ka);
      plan.preActivated.add(kb);
      plan.effects.push({ kind: 'rainbow', r: a.r, c: a.c, targetType: null });
      plan.effects.push({ kind: 'rainbow', r: b.r, c: b.c, targetType: null });
      return plan;
    }

    if (specialsA || specialsB) {
      const pr = specialsA ? a : b;
      const po = specialsA ? b : a;
      const rainbowTile = this.grid[pr.r][pr.c];
      const other = this.grid[po.r][po.c];
      const rk = this.key(pr.r, pr.c);
      plan.preActivated.add(rk);
      plan.seeds.add(rk);

      if (other.special) {
        // 安可星 + 聚光道具：全场同款升级为同类聚光道具并依次引爆。
        for (let r = 0; r < this.rows; r += 1) {
          for (let c = 0; c < this.cols; c += 1) {
            const tile = this.grid[r][c];
            if (!tile || tile.type !== other.type || tile.special === 'rainbow') continue;
            tile.special = other.special;
            plan.seeds.add(this.key(r, c));
          }
        }
        plan.effects.push({
          kind: 'rainbow',
          r: pr.r,
          c: pr.c,
          targetType: other.type,
          converted: other.special,
        });
      } else {
        for (let r = 0; r < this.rows; r += 1) {
          for (let c = 0; c < this.cols; c += 1) {
            const tile = this.grid[r][c];
            if (tile && tile.type === other.type) plan.seeds.add(this.key(r, c));
          }
        }
        plan.effects.push({ kind: 'rainbow', r: pr.r, c: pr.c, targetType: other.type });
      }
      return plan;
    }

    if (!ta.special || !tb.special) return null;

    // 两个非安可道具相邻交换：触发强化组合。
    plan.preActivated.add(ka);
    plan.preActivated.add(kb);
    const seedRow = (r) => {
      for (let c = 0; c < this.cols; c += 1) {
        const k = this.key(r, c);
        if (this.grid[r][c]) plan.seeds.add(k);
        if (this.boxes[r][c] > 0) plan.directBoxes.add(k);
      }
      plan.effects.push({ kind: 'row', r, c: 0, combo: true });
    };
    const seedCol = (c) => {
      for (let r = 0; r < this.rows; r += 1) {
        const k = this.key(r, c);
        if (this.grid[r][c]) plan.seeds.add(k);
        if (this.boxes[r][c] > 0) plan.directBoxes.add(k);
      }
      plan.effects.push({ kind: 'col', r: 0, c, combo: true });
    };
    const seedArea = (centerR, centerC, radius, effectKind = 'bomb') => {
      for (let r = centerR - radius; r <= centerR + radius; r += 1) {
        for (let c = centerC - radius; c <= centerC + radius; c += 1) {
          if (!this.inBounds(r, c)) continue;
          const k = this.key(r, c);
          if (this.grid[r][c]) plan.seeds.add(k);
          if (this.boxes[r][c] > 0) plan.directBoxes.add(k);
        }
      }
      plan.effects.push({ kind: effectKind, r: centerR, c: centerC, radius, combo: true });
    };

    const aIsBomb = ta.special === 'bomb';
    const bIsBomb = tb.special === 'bomb';
    if (aIsBomb && bIsBomb) {
      seedArea(a.r, a.c, 2);
      seedArea(b.r, b.c, 2);
    } else if (aIsBomb || bIsBomb) {
      const center = aIsBomb ? a : b;
      for (let dr = -1; dr <= 1; dr += 1) {
        if (center.r + dr >= 0 && center.r + dr < this.rows) seedRow(center.r + dr);
      }
      for (let dc = -1; dc <= 1; dc += 1) {
        if (center.c + dc >= 0 && center.c + dc < this.cols) seedCol(center.c + dc);
      }
    } else {
      // 任意两根魔杖：清掉两条所在行和两条所在列。
      seedRow(a.r);
      seedRow(b.r);
      seedCol(a.c);
      seedCol(b.c);
    }
    return plan;
  }

  // ---------------------------------------------------------------------------
  // Resolution
  // ---------------------------------------------------------------------------

  _resolveClear(runs, plan, combo, swapInfo) {
    const { runCells, pivots } = this._choosePivots(runs, [swapInfo.a, swapInfo.b]);
    const toClear = new Set();
    const queue = [];
    const activated = new Set();
    const effects = [];
    const directBoxes = new Set();
    const pivotKeys = new Set(pivots.keys());

    for (const key of runCells) if (!pivotKeys.has(key)) toClear.add(key);

    if (plan) {
      for (const key of plan.preActivated) activated.add(key);
      for (const key of plan.seeds) {
        if (pivotKeys.has(key)) continue;
        if (this.grid[this.posOf(key).r]?.[this.posOf(key).c]) toClear.add(key);
      }
      for (const key of plan.directBoxes) directBoxes.add(key);
      effects.push(...plan.effects);
    }

    const queueSpecialAt = (key) => {
      if (activated.has(key)) return;
      const { r, c } = this.posOf(key);
      const tile = this.grid[r][c];
      if (tile?.special) queue.push(key);
    };
    for (const key of toClear) queueSpecialAt(key);

    const addClear = (r, c) => {
      if (!this.inBounds(r, c)) return;
      const key = this.key(r, c);
      if (pivotKeys.has(key)) return;
      if (!this.grid[r][c]) return;
      if (!toClear.has(key)) {
        toClear.add(key);
        queueSpecialAt(key);
      }
    };
    const addDirectBox = (r, c) => {
      if (this.inBounds(r, c) && this.boxes[r][c] > 0) directBoxes.add(this.key(r, c));
    };
    const addEffect = (effect) => effects.push(effect);

    while (queue.length) {
      const key = queue.pop();
      if (activated.has(key)) continue;
      const { r, c } = this.posOf(key);
      const tile = this.grid[r][c];
      if (!tile?.special) continue;
      activated.add(key);
      switch (tile.special) {
        case 'row': {
          addEffect({ kind: 'row', r, c });
          for (let cc = 0; cc < this.cols; cc += 1) {
            addClear(r, cc);
            addDirectBox(r, cc);
          }
          break;
        }
        case 'col': {
          addEffect({ kind: 'col', r, c });
          for (let rr = 0; rr < this.rows; rr += 1) {
            addClear(rr, c);
            addDirectBox(rr, c);
          }
          break;
        }
        case 'bomb': {
          addEffect({ kind: 'bomb', r, c, radius: 1 });
          for (let rr = r - 1; rr <= r + 1; rr += 1) {
            for (let cc = c - 1; cc <= c + 1; cc += 1) {
              if (!this.inBounds(rr, cc)) continue;
              addClear(rr, cc);
              addDirectBox(rr, cc);
            }
          }
          break;
        }
        case 'rainbow': {
          const targetType = this._mostCommonType();
          addEffect({ kind: 'rainbow', r, c, targetType });
          for (let rr = 0; rr < this.rows; rr += 1) {
            for (let cc = 0; cc < this.cols; cc += 1) {
              if (this.grid[rr][cc]?.type === targetType) addClear(rr, cc);
            }
          }
          break;
        }
        default:
          break;
      }
    }

    // 清除格子四邻的应援箱也会被敲开。
    const clearedPositions = [];
    for (const key of toClear) {
      const pos = this.posOf(key);
      clearedPositions.push(pos);
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const rr = pos.r + dr;
        const cc = pos.c + dc;
        if (this.inBounds(rr, cc) && this.boxes[rr][cc] > 0) {
          directBoxes.add(this.key(rr, cc));
        }
      }
    }

    clearedPositions.sort((p, q) => p.r - q.r || p.c - q.c);
    const clears = clearedPositions.map(({ r, c }) => {
      const tile = this.grid[r][c];
      return { r, c, id: tile.id, type: tile.type, special: tile.special };
    });

    const iceHits = [];
    const boxHits = [];
    const gained = Math.round(clears.length * POINTS_PER_TILE * comboMultiplier(combo));
    this.score += gained;
    this.progress.score = this.score;

    for (const cell of clearedPositions) {
      const tile = this.grid[cell.r][cell.c];
      if (Object.hasOwn(this.progress.collected, tile.type)) {
        this.progress.collected[tile.type] += 1;
      }
      if (this.ice[cell.r][cell.c] > 0) {
        this.ice[cell.r][cell.c] -= 1;
        iceHits.push({ r: cell.r, c: cell.c, hp: this.ice[cell.r][cell.c] });
        if (this.ice[cell.r][cell.c] === 0) this.progress.ice += 1;
      }
    }

    for (const key of directBoxes) {
      const { r, c } = this.posOf(key);
      if (this.boxes[r][c] > 0) {
        this.boxes[r][c] -= 1;
        boxHits.push({ r, c, hp: this.boxes[r][c] });
        if (this.boxes[r][c] === 0) this.progress.box += 1;
      }
    }

    for (const key of toClear) {
      const { r, c } = this.posOf(key);
      this.grid[r][c] = null;
    }

    const pivotRecords = [];
    for (const [key, pivot] of pivots) {
      const { r, c } = this.posOf(key);
      const tile = this.grid[r][c];
      if (!tile) continue;
      tile.special = pivot.special;
      pivotRecords.push({
        r,
        c,
        id: tile.id,
        type: tile.type,
        special: pivot.special,
      });
    }

    return {
      kind: 'clear',
      combo,
      gained,
      score: this.score,
      movesLeft: this.movesLeft,
      clears,
      pivots: pivotRecords,
      effects,
      iceHits,
      boxHits,
      progressed: gained > 0 || pivotRecords.length > 0 || iceHits.length > 0 || boxHits.length > 0,
      board: cloneTiles(this.grid),
      ice: cloneMatrix(this.ice),
      boxes: cloneMatrix(this.boxes),
      progress: structuredClone(this.progress),
    };
  }

  _settleAndRefill() {
    const falls = [];
    const spawns = [];
    for (let c = 0; c < this.cols; c += 1) {
      let r = 0;
      while (r < this.rows) {
        if (!this.playable[r][c] || this.boxes[r][c] > 0) {
          r += 1;
          continue;
        }
        const start = r;
        while (r < this.rows && this.playable[r][c] && this.boxes[r][c] === 0) r += 1;
        const end = r; // exclusive
        const segmentTiles = [];
        for (let rr = start; rr < end; rr += 1) {
          if (this.grid[rr][c]) segmentTiles.push({ tile: this.grid[rr][c], fromR: rr });
        }
        for (let rr = start; rr < end; rr += 1) this.grid[rr][c] = null;
        const tileCount = segmentTiles.length;
        const emptyCount = end - start - tileCount;
        for (let i = 0; i < tileCount; i += 1) {
          const { tile, fromR } = segmentTiles[i];
          const toR = start + emptyCount + i;
          this.grid[toR][c] = tile;
          if (fromR !== toR) {
            falls.push({
              id: tile.id,
              type: tile.type,
              special: tile.special,
              fromR,
              fromC: c,
              toR,
              toC: c,
            });
          }
        }
        for (let j = 0; j < emptyCount; j += 1) {
          const toR = start + j;
          const fromR = start - (emptyCount - j);
          const tile = this._newTile(this._randomType(), null);
          this.grid[toR][c] = tile;
          spawns.push({
            id: tile.id,
            type: tile.type,
            special: null,
            r: toR,
            c,
            fromR,
          });
        }
      }
    }
    return {
      kind: 'settle',
      falls,
      spawns,
      score: this.score,
      movesLeft: this.movesLeft,
      board: cloneTiles(this.grid),
      ice: cloneMatrix(this.ice),
      boxes: cloneMatrix(this.boxes),
      progress: structuredClone(this.progress),
    };
  }

  // ---------------------------------------------------------------------------
  // Public move API
  // ---------------------------------------------------------------------------

  attemptSwap(a, b) {
    if (this.status !== 'playing') {
      return { valid: false, reason: 'over', steps: [], status: this.status };
    }
    if (!a || !b || !this.inBounds(a.r, a.c) || !this.inBounds(b.r, b.c)) {
      return { valid: false, reason: 'bounds', steps: [] };
    }
    if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) {
      return { valid: false, reason: 'not-adjacent', steps: [] };
    }
    if (!this.grid[a.r][a.c] || !this.grid[b.r][b.c]) {
      return { valid: false, reason: 'empty', steps: [] };
    }

    this._swapCells(a, b);
    const runs = this.findRuns();
    const plan = this._planSpecialCombo(a, b);
    if (!runs.length && !plan) {
      this._swapCells(a, b);
      return { valid: false, reason: 'no-match', steps: [] };
    }

    this.movesLeft -= 1;
    this.movesMade += 1;
    this.lastSwap = { a: { ...a }, b: { ...b } };
    const startScore = this.score;
    const steps = [];
    let combo = 0;
    let first = true;

    let pendingRuns = runs;
    while (first || pendingRuns.length > 0) {
      combo += 1;
      this.combo = combo;
      this.maxCombo = Math.max(this.maxCombo, combo);
      const clearStep = this._resolveClear(
        pendingRuns,
        first ? plan : null,
        combo,
        { a, b },
      );
      steps.push(clearStep);
      steps.push(this._settleAndRefill());
      first = false;
      pendingRuns = this.findRuns();
    }

    this.combo = 0;
    this._updateStatus();
    if (this.status === 'playing') {
      let shuffles = 0;
      while (!this.findHint() && shuffles < 24) {
        steps.push(this._reshuffle());
        shuffles += 1;
      }
    }

    return {
      valid: true,
      steps,
      scoreGained: this.score - startScore,
      status: this.status,
      score: this.score,
      movesLeft: this.movesLeft,
      maxCombo: this.maxCombo,
      stars: this.starsFor(),
      progress: structuredClone(this.progress),
    };
  }

  getSummary() {
    return {
      status: this.status,
      score: this.score,
      movesLeft: this.movesLeft,
      maxCombo: this.maxCombo,
      stars: this.starsFor(),
      progress: structuredClone(this.progress),
      goals: this.goals.map((goal) => ({
        ...goal,
        current: this.goalCurrent(goal),
        complete: this.isGoalComplete(goal),
      })),
    };
  }

  clone() {
    const copy = Object.create(MatchGame.prototype);
    copy.level = this.level;
    copy.rows = this.rows;
    copy.cols = this.cols;
    copy.types = this.types;
    copy.rng = this.rng.clone();
    copy.seed = this.seed;
    copy.playable = this.playable;
    copy.ice = cloneMatrix(this.ice);
    copy.boxes = cloneMatrix(this.boxes);
    copy.initialIce = this.initialIce;
    copy.initialBoxes = this.initialBoxes;
    copy.goals = this.goals.map((goal) => ({ ...goal }));
    copy.movesLeft = this.movesLeft;
    copy.movesMade = this.movesMade;
    copy.score = this.score;
    copy.combo = this.combo;
    copy.maxCombo = this.maxCombo;
    copy.status = this.status;
    copy.nextTileId = this.nextTileId;
    copy.lastSwap = this.lastSwap ? structuredClone(this.lastSwap) : null;
    copy.progress = structuredClone(this.progress);
    copy.grid = this.grid.map((row) => row.map((tile) => (tile ? { ...tile } : null)));
    return copy;
  }
}

export function createGame(level, options = {}) {
  return new MatchGame(level, options);
}
