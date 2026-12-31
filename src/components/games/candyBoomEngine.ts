export const BOARD_SIZE = 8;

export type CandyKind =
  | 'strawberry'
  | 'lemon'
  | 'mint'
  | 'berry'
  | 'caramel'
  | 'plum';

export type SpecialKind =
  | 'none'
  | 'striped_h'
  | 'striped_v'
  | 'bomb'
  | 'prism';

export interface CandyTile {
  uid: number;
  kind: CandyKind;
  special: SpecialKind;
  dropRows: number;
  justForged?: boolean;
}

export type CandyBoard = CandyTile[][];
export type FrostGrid = number[][];
export type NetGrid = boolean[][];

export interface Coord {
  r: number;
  c: number;
}

export interface SwapPair {
  a: Coord;
  b: Coord;
}

export interface LevelConfig {
  level: number;
  name: string;
  subtitle: string;
  targetScore: number;
  moves: number;
  frostPattern: FrostGrid;
  netPattern: NetGrid;
  requireFrostClear: boolean;
  requireNetClear: boolean;
}

export interface BoosterInventory {
  hammer: number;
  shuffle: number;
  extraMoves: number;
}

export interface CandyBoomStats {
  totalCrushed: number;
  bombsDetonated: number;
  maxCombo: number;
  levelsCleared: number;
}

export interface CandyBoomSave {
  bestScore: number;
  highestLevel: number;
  currentLevel: number;
  levelStars: Record<number, number>;
  muted: boolean;
  autoHint: boolean;
  boosters: BoosterInventory;
  stats: CandyBoomStats;
}

export const CANDY_KINDS: CandyKind[] = [
  'strawberry',
  'lemon',
  'mint',
  'berry',
  'caramel',
  'plum',
];

export const CANDY_PALETTE: Record<
  CandyKind,
  { primary: string; secondary: string; glow: string; label: string }
> = {
  strawberry: {
    primary: '#FF4D6D',
    secondary: '#9D0208',
    glow: 'rgba(255, 77, 109, 0.55)',
    label: 'فراولة',
  },
  lemon: {
    primary: '#FFD166',
    secondary: '#E07A00',
    glow: 'rgba(255, 209, 102, 0.55)',
    label: 'ليمون',
  },
  mint: {
    primary: '#2DD4BF',
    secondary: '#0F766E',
    glow: 'rgba(45, 212, 191, 0.55)',
    label: 'نعناع',
  },
  berry: {
    primary: '#38BDF8',
    secondary: '#1D4ED8',
    glow: 'rgba(56, 189, 248, 0.55)',
    label: 'توت أزرق',
  },
  caramel: {
    primary: '#FB923C',
    secondary: '#9A3412',
    glow: 'rgba(251, 146, 60, 0.55)',
    label: 'كراميل',
  },
  plum: {
    primary: '#C084FC',
    secondary: '#6B21A8',
    glow: 'rgba(192, 132, 252, 0.55)',
    label: 'برقوق',
  },
};

const SAVE_STORAGE_KEY = 'fff_candy_boom_save_v1';
let nextUidCounter = 1;

function createUid(): number {
  nextUidCounter += 1;
  return nextUidCounter;
}

export function loadCandyBoomSave(): CandyBoomSave {
  const fallback: CandyBoomSave = {
    bestScore: 0,
    highestLevel: 1,
    currentLevel: 1,
    levelStars: {},
    muted: false,
    autoHint: true,
    boosters: {
      hammer: 3,
      shuffle: 3,
      extraMoves: 2,
    },
    stats: {
      totalCrushed: 0,
      bombsDetonated: 0,
      maxCombo: 1,
      levelsCleared: 0,
    },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CandyBoomSave>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && parsed.bestScore >= 0 ? parsed.bestScore : 0,
      highestLevel:
        typeof parsed.highestLevel === 'number' && parsed.highestLevel >= 1
          ? Math.floor(parsed.highestLevel)
          : 1,
      currentLevel:
        typeof parsed.currentLevel === 'number' && parsed.currentLevel >= 1
          ? Math.floor(parsed.currentLevel)
          : 1,
      levelStars:
        parsed.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
      muted: Boolean(parsed.muted),
      autoHint: parsed.autoHint === undefined ? true : Boolean(parsed.autoHint),
      boosters: {
        hammer:
          typeof parsed.boosters?.hammer === 'number' && parsed.boosters.hammer >= 0
            ? parsed.boosters.hammer
            : 3,
        shuffle:
          typeof parsed.boosters?.shuffle === 'number' && parsed.boosters.shuffle >= 0
            ? parsed.boosters.shuffle
            : 3,
        extraMoves:
          typeof parsed.boosters?.extraMoves === 'number' && parsed.boosters.extraMoves >= 0
            ? parsed.boosters.extraMoves
            : 2,
      },
      stats: {
        totalCrushed: parsed.stats?.totalCrushed ?? 0,
        bombsDetonated: parsed.stats?.bombsDetonated ?? 0,
        maxCombo: parsed.stats?.maxCombo ?? 1,
        levelsCleared: parsed.stats?.levelsCleared ?? 0,
      },
    };
  } catch {
    return fallback;
  }
}

export function saveCandyBoomProgress(save: CandyBoomSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota issues gracefully
  }
}

function emptyFrost(): FrostGrid {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0));
}

function emptyNets(): NetGrid {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(false));
}

function createFrostFromCoords(coords: Array<[number, number, number]>): FrostGrid {
  const grid = emptyFrost();
  for (const [r, c, depth] of coords) {
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
      grid[r][c] = depth;
    }
  }
  return grid;
}

function createNetsFromCoords(coords: Array<[number, number]>): NetGrid {
  const grid = emptyNets();
  for (const [r, c] of coords) {
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
      grid[r][c] = true;
    }
  }
  return grid;
}

const LEVEL_NAMES = [
  { name: 'أولى الشرارات', subtitle: 'طابق 3 حلوى أو أكثر واشحن شريط الحماس' },
  { name: 'حبات الكراميل', subtitle: 'طابق 4 حلوى لصنع شعاع متفجر' },
  { name: 'صقيع التوت', subtitle: 'اكسر طبقات السكر الجليدية بتفجير الحلوى فوقها' },
  { name: 'شبكة الكراميل', subtitle: 'حرر الحلوى المأسورة عبر مطابقتها أو تفجيرها' },
  { name: 'بلورة قوس قزح', subtitle: 'طابق 5 حلوى في صف لإطلاق جوهرة الطيف' },
  { name: 'ليلة الكاكاو', subtitle: 'اجمع بين القنابل والأشعة لمضاعفة الدمار' },
  { name: 'عاصفة النعناع', subtitle: 'اكسر الشبكات وحطم الجليد في قلب اللوح' },
  { name: 'برج الحلوى', subtitle: 'طبقات جليد مزدوجة وشبكات متقاطعة' },
  { name: 'توهج البرقوق', subtitle: 'كل كومبو يرفع شريط الحماس لضعف النقاط' },
  { name: 'مهرجان السكر', subtitle: 'ادمج جوهرة الطيف مع قنبلة مخططة' },
  { name: 'قلعة الشوكولاتة', subtitle: 'تحدي الألواح الجليدية الكثيفة' },
  { name: 'عرش كاندي بوم', subtitle: 'الاختبار الملكي الأقصى لخبير الألغاز' },
];

export function getLevelConfig(levelInput: number): LevelConfig {
  const level = Math.max(1, Math.floor(levelInput));
  const meta = LEVEL_NAMES[(level - 1) % LEVEL_NAMES.length];

  if (level === 1) {
    return {
      level,
      ...meta,
      targetScore: 1500,
      moves: 20,
      frostPattern: emptyFrost(),
      netPattern: emptyNets(),
      requireFrostClear: false,
      requireNetClear: false,
    };
  }
  if (level === 2) {
    return {
      level,
      ...meta,
      targetScore: 2300,
      moves: 21,
      frostPattern: createFrostFromCoords([
        [3, 3, 1],
        [3, 4, 1],
        [4, 3, 1],
        [4, 4, 1],
      ]),
      netPattern: emptyNets(),
      requireFrostClear: true,
      requireNetClear: false,
    };
  }
  if (level === 3) {
    return {
      level,
      ...meta,
      targetScore: 3100,
      moves: 22,
      frostPattern: createFrostFromCoords([
        [2, 2, 1],
        [2, 5, 1],
        [3, 3, 1],
        [3, 4, 1],
        [4, 3, 1],
        [4, 4, 1],
        [5, 2, 1],
        [5, 5, 1],
      ]),
      netPattern: emptyNets(),
      requireFrostClear: true,
      requireNetClear: false,
    };
  }
  if (level === 4) {
    return {
      level,
      ...meta,
      targetScore: 3800,
      moves: 23,
      frostPattern: createFrostFromCoords([
        [3, 2, 1],
        [3, 5, 1],
        [4, 2, 1],
        [4, 5, 1],
      ]),
      netPattern: createNetsFromCoords([
        [2, 3],
        [2, 4],
        [5, 3],
        [5, 4],
      ]),
      requireFrostClear: true,
      requireNetClear: true,
    };
  }
  if (level === 5) {
    return {
      level,
      ...meta,
      targetScore: 4600,
      moves: 24,
      frostPattern: createFrostFromCoords([
        [2, 2, 2],
        [2, 3, 1],
        [2, 4, 1],
        [2, 5, 2],
        [5, 2, 2],
        [5, 3, 1],
        [5, 4, 1],
        [5, 5, 2],
      ]),
      netPattern: createNetsFromCoords([
        [3, 3],
        [3, 4],
        [4, 3],
        [4, 4],
      ]),
      requireFrostClear: true,
      requireNetClear: true,
    };
  }

  // Balanced progressive generator for level 6+
  const frostCoords: Array<[number, number, number]> = [];
  const netCoords: Array<[number, number]> = [];
  const ringDepth = level >= 8 ? 2 : 1;
  const bandRows = level % 2 === 0 ? [2, 5] : [3, 4];
  for (const r of bandRows) {
    for (let c = 1; c <= 6; c++) {
      frostCoords.push([r, c, (r + c + level) % 3 === 0 ? ringDepth : 1]);
    }
  }
  if (level >= 6) {
    const netRowA = level % 2 === 0 ? 3 : 2;
    const netRowB = level % 2 === 0 ? 4 : 5;
    netCoords.push([netRowA, 2], [netRowA, 5], [netRowB, 2], [netRowB, 5]);
  }
  return {
    level,
    ...meta,
    targetScore: 4700 + (level - 5) * 950,
    moves: Math.min(28, 22 + Math.floor(level / 3)),
    frostPattern: createFrostFromCoords(frostCoords),
    netPattern: createNetsFromCoords(netCoords),
    requireFrostClear: frostCoords.length > 0,
    requireNetClear: netCoords.length > 0,
  };
}

export function countRemainingFrost(frostGrid: FrostGrid): number {
  let total = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (frostGrid[r][c] > 0) total += 1;
    }
  }
  return total;
}

export function countRemainingNets(netGrid: NetGrid): number {
  let total = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (netGrid[r][c]) total += 1;
    }
  }
  return total;
}

export function cloneBoard(board: CandyBoard): CandyBoard {
  return board.map((row) =>
    row.map((tile) => ({ ...tile, dropRows: 0, justForged: false }))
  );
}

export function cloneFrost(frost: FrostGrid): FrostGrid {
  return frost.map((row) => [...row]);
}

export function cloneNets(nets: NetGrid): NetGrid {
  return nets.map((row) => [...row]);
}

function randomKind(exclude: CandyKind[] = []): CandyKind {
  const pool = CANDY_KINDS.filter((k) => !exclude.includes(k));
  const list = pool.length > 0 ? pool : CANDY_KINDS;
  return list[Math.floor(Math.random() * list.length)];
}

export function createTile(
  kind?: CandyKind,
  special: SpecialKind = 'none',
  dropRows = 0,
  justForged = false
): CandyTile {
  return {
    uid: createUid(),
    kind: kind ?? randomKind(),
    special,
    dropRows,
    justForged,
  };
}

export function createInitialBoard(netGrid?: NetGrid): CandyBoard {
  const board: CandyBoard = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row: CandyTile[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      const excluded: CandyKind[] = [];
      if (c >= 2 && row[c - 1].kind === row[c - 2].kind) {
        excluded.push(row[c - 1].kind);
      }
      if (r >= 2 && board[r - 1][c].kind === board[r - 2][c].kind) {
        excluded.push(board[r - 1][c].kind);
      }
      row.push(createTile(randomKind(excluded), 'none', 0, false));
    }
    board.push(row);
  }
  return ensureAtLeastOneValidMove(board, netGrid);
}

export function areAdjacent(a: Coord, b: Coord): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
}

export function swapOnBoard(board: CandyBoard, a: Coord, b: Coord): CandyBoard {
  const next = cloneBoard(board);
  const temp = next[a.r][a.c];
  next[a.r][a.c] = next[b.r][b.c];
  next[b.r][b.c] = temp;
  return next;
}

interface MatchLine {
  coords: Coord[];
  axis: 'h' | 'v';
  kind: CandyKind;
}

export interface MatchGroup {
  coords: Coord[];
  kind: CandyKind;
  hasH: boolean;
  hasV: boolean;
  maxRun: number;
  spawnSpecial: SpecialKind;
}

export function findMatchGroups(board: CandyBoard): MatchGroup[] {
  const lines: MatchLine[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    let c = 0;
    while (c < BOARD_SIZE) {
      const kind = board[r][c].kind;
      let end = c + 1;
      while (end < BOARD_SIZE && board[r][end].kind === kind) {
        end++;
      }
      if (end - c >= 3) {
        const coords: Coord[] = [];
        for (let k = c; k < end; k++) coords.push({ r, c: k });
        lines.push({ coords, axis: 'h', kind });
      }
      c = end;
    }
  }

  for (let c = 0; c < BOARD_SIZE; c++) {
    let r = 0;
    while (r < BOARD_SIZE) {
      const kind = board[r][c].kind;
      let end = r + 1;
      while (end < BOARD_SIZE && board[end][c].kind === kind) {
        end++;
      }
      if (end - r >= 3) {
        const coords: Coord[] = [];
        for (let k = r; k < end; k++) coords.push({ r: k, c });
        lines.push({ coords, axis: 'v', kind });
      }
      r = end;
    }
  }

  if (lines.length === 0) return [];

  const visited = new Array(lines.length).fill(false);
  const groups: MatchGroup[] = [];

  const shareCell = (l1: MatchLine, l2: MatchLine) =>
    l1.kind === l2.kind &&
    l1.coords.some((p1) => l2.coords.some((p2) => p1.r === p2.r && p1.c === p2.c));

  for (let i = 0; i < lines.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const queue = [lines[i]];
    const mergedLines: MatchLine[] = [lines[i]];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (let j = 0; j < lines.length; j++) {
        if (!visited[j] && shareCell(curr, lines[j])) {
          visited[j] = true;
          queue.push(lines[j]);
          mergedLines.push(lines[j]);
        }
      }
    }

    const coordMap = new Map<string, Coord>();
    let hasH = false;
    let hasV = false;
    let maxRun = 0;

    for (const ml of mergedLines) {
      if (ml.axis === 'h') hasH = true;
      if (ml.axis === 'v') hasV = true;
      if (ml.coords.length > maxRun) maxRun = ml.coords.length;
      for (const p of ml.coords) {
        coordMap.set(`${p.r},${p.c}`, p);
      }
    }

    let spawnSpecial: SpecialKind = 'none';
    if (maxRun >= 5) {
      spawnSpecial = 'prism';
    } else if (hasH && hasV) {
      spawnSpecial = 'bomb';
    } else if (maxRun === 4) {
      spawnSpecial = hasH ? 'striped_v' : 'striped_h';
    }

    groups.push({
      coords: Array.from(coordMap.values()),
      kind: mergedLines[0].kind,
      hasH,
      hasV,
      maxRun,
      spawnSpecial,
    });
  }

  return groups;
}

function countMatchPotentialAt(board: CandyBoard, r: number, c: number): number {
  const kind = board[r][c].kind;
  let hCount = 1;
  for (let nc = c - 1; nc >= 0 && board[r][nc].kind === kind; nc--) hCount++;
  for (let nc = c + 1; nc < BOARD_SIZE && board[r][nc].kind === kind; nc++) hCount++;

  let vCount = 1;
  for (let nr = r - 1; nr >= 0 && board[nr][c].kind === kind; nr--) vCount++;
  for (let nr = r + 1; nr < BOARD_SIZE && board[nr][c].kind === kind; nr++) vCount++;

  let score = 0;
  if (hCount >= 3) score += hCount + (hCount >= 4 ? 5 : 0);
  if (vCount >= 3) score += vCount + (vCount >= 4 ? 5 : 0);
  if (hCount >= 3 && vCount >= 3) score += 6;
  return score;
}

export function hasAnyMatchFast(board: CandyBoard): boolean {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE - 2; c++) {
      const k = board[r][c].kind;
      if (k === board[r][c + 1].kind && k === board[r][c + 2].kind) return true;
    }
  }
  for (let c = 0; c < BOARD_SIZE; c++) {
    for (let r = 0; r < BOARD_SIZE - 2; r++) {
      const k = board[r][c].kind;
      if (k === board[r + 1][c].kind && k === board[r + 2][c].kind) return true;
    }
  }
  return false;
}

export function findHintMove(board: CandyBoard, netGrid?: NetGrid): SwapPair | null {
  let bestPair: SwapPair | null = null;
  let bestScore = -1;

  const isLocked = (r: number, c: number) => Boolean(netGrid?.[r]?.[c]);

  const evaluateSwap = (r1: number, c1: number, r2: number, c2: number) => {
    if (isLocked(r1, c1) || isLocked(r2, c2)) return;
    const tA = board[r1][c1];
    const tB = board[r2][c2];

    if (tA.special === 'prism' || tB.special === 'prism') {
      const score = tA.special === 'prism' && tB.special === 'prism' ? 120 : 85;
      if (score > bestScore) {
        bestScore = score;
        bestPair = { a: { r: r1, c: c1 }, b: { r: r2, c: c2 } };
      }
      return;
    }

    if (tA.special !== 'none' && tB.special !== 'none') {
      const score = 65;
      if (score > bestScore) {
        bestScore = score;
        bestPair = { a: { r: r1, c: c1 }, b: { r: r2, c: c2 } };
      }
      return;
    }

    if (tA.kind === tB.kind) return;

    // Zero-allocation temporary in-place swap, always restored immediately
    board[r1][c1] = tB;
    board[r2][c2] = tA;
    const score = countMatchPotentialAt(board, r1, c1) + countMatchPotentialAt(board, r2, c2);
    board[r1][c1] = tA;
    board[r2][c2] = tB;

    if (score > 0 && score > bestScore) {
      bestScore = score;
      bestPair = { a: { r: r1, c: c1 }, b: { r: r2, c: c2 } };
    }
  };

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (c + 1 < BOARD_SIZE) evaluateSwap(r, c, r, c + 1);
      if (r + 1 < BOARD_SIZE) evaluateSwap(r, c, r + 1, c);
    }
  }

  return bestPair;
}

export function shuffleBoard(board: CandyBoard, netGrid?: NetGrid): CandyBoard {
  const freeTiles: CandyTile[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!netGrid?.[r]?.[c]) {
        freeTiles.push({ ...board[r][c], dropRows: 1, justForged: false });
      }
    }
  }

  const candidate: CandyBoard = Array.from({ length: BOARD_SIZE }, () =>
    new Array<CandyTile>(BOARD_SIZE)
  );

  for (let attempt = 0; attempt < 24; attempt++) {
    for (let i = freeTiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = freeTiles[i];
      freeTiles[i] = freeTiles[j];
      freeTiles[j] = tmp;
    }
    let idx = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        candidate[r][c] = netGrid?.[r]?.[c] ? board[r][c] : freeTiles[idx++];
      }
    }
    if (!hasAnyMatchFast(candidate) && findHintMove(candidate, netGrid) !== null) {
      return candidate.map((row, r) =>
        row.map((tile, c) => ({
          ...tile,
          dropRows: netGrid?.[r]?.[c] ? 0 : 1,
          justForged: false,
        }))
      );
    }
  }

  // Fallback keeping locked tiles intact
  const fallback: CandyBoard = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row: CandyTile[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (netGrid?.[r]?.[c]) {
        row.push({ ...board[r][c], dropRows: 0, justForged: false });
      } else {
        const excluded: CandyKind[] = [];
        if (c >= 2 && row[c - 1].kind === row[c - 2].kind) excluded.push(row[c - 1].kind);
        if (r >= 2 && fallback[r - 1][c].kind === fallback[r - 2][c].kind) excluded.push(fallback[r - 1][c].kind);
        row.push(createTile(randomKind(excluded), 'none', 1, false));
      }
    }
    fallback.push(row);
  }
  return fallback;
}

export function ensureAtLeastOneValidMove(board: CandyBoard, netGrid?: NetGrid): CandyBoard {
  if (findHintMove(board, netGrid) !== null) return board;
  return shuffleBoard(board, netGrid);
}

export interface LaserFx {
  axis: 'h' | 'v';
  index: number;
  color: string;
}

export interface ShockwaveFx {
  r: number;
  c: number;
  color: string;
  size: 'md' | 'lg';
}

export interface PrismBeamFx {
  from: Coord;
  to: Coord;
  color: string;
}

export interface ClearStepResult {
  clearedKeys: Set<string>;
  spawnedSpecials: Array<{ coord: Coord; tile: CandyTile }>;
  nextFrost: FrostGrid;
  nextNets: NetGrid;
  scoreGain: number;
  frostCracked: number;
  netsBroken: number;
  bombsUsed: number;
  boomIntensity: 'none' | 'medium' | 'heavy';
  callout: string | null;
  primaryBlastCoord: Coord | null;
  lasers: LaserFx[];
  shockwaves: ShockwaveFx[];
  prismBeams: PrismBeamFx[];
}

function expandSpecialClear(
  board: CandyBoard,
  initialCoords: Coord[],
  skipTriggerKeys: Set<string> = new Set(),
  precomputedBeams: PrismBeamFx[] = []
): {
  cleared: Set<string>;
  heavyBoom: boolean;
  mediumBoom: boolean;
  bombsUsed: number;
  lasers: LaserFx[];
  shockwaves: ShockwaveFx[];
  prismBeams: PrismBeamFx[];
} {
  const cleared = new Set<string>();
  const queue: Coord[] = [...initialCoords];
  const triggeredSpecials = new Set<string>();
  let heavyBoom = false;
  let mediumBoom = false;
  let bombsUsed = 0;
  const lasers: LaserFx[] = [];
  const shockwaves: ShockwaveFx[] = [];
  const prismBeams: PrismBeamFx[] = [...precomputedBeams];

  const enqueue = (r: number, c: number) => {
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return;
    const key = `${r},${c}`;
    if (!cleared.has(key)) {
      cleared.add(key);
      queue.push({ r, c });
    }
  };

  for (const p of initialCoords) {
    cleared.add(`${p.r},${p.c}`);
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const key = `${curr.r},${curr.c}`;
    if (skipTriggerKeys.has(key) || triggeredSpecials.has(key)) continue;

    const tile = board[curr.r][curr.c];
    if (tile.special === 'none') continue;
    triggeredSpecials.add(key);
    bombsUsed += 1;

    const color = CANDY_PALETTE[tile.kind].primary;

    if (tile.special === 'striped_h') {
      mediumBoom = true;
      if (lasers.length < 8) lasers.push({ axis: 'h', index: curr.r, color });
      for (let c = 0; c < BOARD_SIZE; c++) enqueue(curr.r, c);
    } else if (tile.special === 'striped_v') {
      mediumBoom = true;
      if (lasers.length < 8) lasers.push({ axis: 'v', index: curr.c, color });
      for (let r = 0; r < BOARD_SIZE; r++) enqueue(r, curr.c);
    } else if (tile.special === 'bomb') {
      heavyBoom = true;
      if (shockwaves.length < 5) shockwaves.push({ r: curr.r, c: curr.c, color, size: 'md' });
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          enqueue(curr.r + dr, curr.c + dc);
        }
      }
    } else if (tile.special === 'prism') {
      heavyBoom = true;
      if (shockwaves.length < 5) shockwaves.push({ r: curr.r, c: curr.c, color: '#FDE047', size: 'lg' });
      const targetKind = CANDY_KINDS[Math.floor(Math.random() * CANDY_KINDS.length)];
      const beamColor = CANDY_PALETTE[targetKind].primary;
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (board[r][c].kind === targetKind) {
            if (prismBeams.length < 18) {
              prismBeams.push({ from: curr, to: { r, c }, color: beamColor });
            }
            enqueue(r, c);
          }
        }
      }
    }
  }

  return { cleared, heavyBoom, mediumBoom, bombsUsed, lasers, shockwaves, prismBeams };
}

function applyObstacleDamage(
  frost: FrostGrid,
  nets: NetGrid,
  clearedKeys: Set<string>
): {
  nextFrost: FrostGrid;
  nextNets: NetGrid;
  actualClearedKeys: Set<string>;
  frostCracked: number;
  netsBroken: number;
} {
  const nextFrost = cloneFrost(frost);
  const nextNets = cloneNets(nets);
  const actualClearedKeys = new Set<string>();
  let frostCracked = 0;
  let netsBroken = 0;

  clearedKeys.forEach((key) => {
    const [rStr, cStr] = key.split(',');
    const r = Number(rStr);
    const c = Number(cStr);

    // If cell has a caramel net, matching/blasting breaks the net first & preserves tile cleanly
    if (nextNets[r]?.[c]) {
      nextNets[r][c] = false;
      netsBroken += 1;
      if (nextFrost[r]?.[c] > 0) {
        nextFrost[r][c] -= 1;
        frostCracked += 1;
      }
      return;
    }

    actualClearedKeys.add(key);
    if (nextFrost[r]?.[c] > 0) {
      nextFrost[r][c] -= 1;
      frostCracked += 1;
    }
  });

  return { nextFrost, nextNets, actualClearedKeys, frostCracked, netsBroken };
}

export function resolveSpecialSwapStep(
  boardAfterSwap: CandyBoard,
  frost: FrostGrid,
  nets: NetGrid,
  a: Coord,
  b: Coord,
  feverActive: boolean
): ClearStepResult | null {
  const tileA = boardAfterSwap[a.r][a.c];
  const tileB = boardAfterSwap[b.r][b.c];

  const isPrismCombo = tileA.special === 'prism' || tileB.special === 'prism';
  const isDualSpecial = tileA.special !== 'none' && tileB.special !== 'none';
  if (!isPrismCombo && !isDualSpecial) return null;

  const seedCoords: Coord[] = [a, b];
  const nextBoard = cloneBoard(boardAfterSwap);
  const skipTrigger = new Set<string>([`${a.r},${a.c}`, `${b.r},${b.c}`]);
  const extraLasers: LaserFx[] = [];
  const extraShockwaves: ShockwaveFx[] = [];
  const preBeams: PrismBeamFx[] = [];
  let bonusScore = 0;
  let callout: string | null = null;
  let boomIntensity: 'medium' | 'heavy' = 'heavy';
  let pairBombs = 2;

  if (tileA.special === 'prism' && tileB.special === 'prism') {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        seedCoords.push({ r, c });
      }
    }
    extraShockwaves.push({ r: b.r, c: b.c, color: '#FEF08A', size: 'lg' });
    bonusScore = 1800;
    callout = 'MEGA BOOM!';
  } else if (tileA.special === 'prism' || tileB.special === 'prism') {
    const prismCoord = tileA.special === 'prism' ? a : b;
    const partner = tileA.special === 'prism' ? tileB : tileA;
    const targetKind = partner.kind;
    const color = CANDY_PALETTE[targetKind].primary;
    extraShockwaves.push({ r: prismCoord.r, c: prismCoord.c, color, size: 'lg' });

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (nextBoard[r][c].kind === targetKind) {
          preBeams.push({ from: prismCoord, to: { r, c }, color });
          if (partner.special === 'bomb') {
            nextBoard[r][c] = { ...nextBoard[r][c], special: 'bomb' };
            skipTrigger.delete(`${r},${c}`);
          } else if (partner.special === 'striped_h' || partner.special === 'striped_v') {
            nextBoard[r][c] = {
              ...nextBoard[r][c],
              special: (r + c) % 2 === 0 ? 'striped_h' : 'striped_v',
            };
            skipTrigger.delete(`${r},${c}`);
          }
          seedCoords.push({ r, c });
        }
      }
    }
    bonusScore = 700;
    callout = 'طيف متفجر!';
  } else if (tileA.special === 'bomb' && tileB.special === 'bomb') {
    extraShockwaves.push({ r: b.r, c: b.c, color: '#F5B82E', size: 'lg' });
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const rr = b.r + dr;
        const cc = b.c + dc;
        if (rr >= 0 && rr < BOARD_SIZE && cc >= 0 && cc < BOARD_SIZE) {
          seedCoords.push({ r: rr, c: cc });
        }
      }
    }
    bonusScore = 750;
    callout = 'انفجار مضاعف!';
  } else if (
    (tileA.special === 'bomb' && (tileB.special === 'striped_h' || tileB.special === 'striped_v')) ||
    (tileB.special === 'bomb' && (tileA.special === 'striped_h' || tileA.special === 'striped_v'))
  ) {
    extraShockwaves.push({ r: b.r, c: b.c, color: '#FF4D8D', size: 'lg' });
    for (let d = -1; d <= 1; d++) {
      const rr = b.r + d;
      const cc = b.c + d;
      if (rr >= 0 && rr < BOARD_SIZE) {
        extraLasers.push({ axis: 'h', index: rr, color: '#FF4D8D' });
        for (let c = 0; c < BOARD_SIZE; c++) seedCoords.push({ r: rr, c });
      }
      if (cc >= 0 && cc < BOARD_SIZE) {
        extraLasers.push({ axis: 'v', index: cc, color: '#F5B82E' });
        for (let r = 0; r < BOARD_SIZE; r++) seedCoords.push({ r, c: cc });
      }
    }
    bonusScore = 800;
    callout = 'صدمة عملاقة!';
  } else {
    extraLasers.push({ axis: 'h', index: b.r, color: '#2DD4BF' });
    extraLasers.push({ axis: 'v', index: b.c, color: '#FDE047' });
    for (let c = 0; c < BOARD_SIZE; c++) seedCoords.push({ r: b.r, c });
    for (let r = 0; r < BOARD_SIZE; r++) seedCoords.push({ r, c: b.c });
    bonusScore = 480;
    boomIntensity = 'medium';
    callout = 'صاعقة متقاطعة!';
  }

  const expanded = expandSpecialClear(nextBoard, seedCoords, skipTrigger, preBeams);
  const { nextFrost, nextNets, actualClearedKeys, frostCracked, netsBroken } = applyObstacleDamage(
    frost,
    nets,
    expanded.cleared
  );
  const rawGain =
    actualClearedKeys.size * 55 + bonusScore + frostCracked * 130 + netsBroken * 160;
  const scoreGain = feverActive ? rawGain * 2 : rawGain;

  return {
    clearedKeys: actualClearedKeys,
    spawnedSpecials: [],
    nextFrost,
    nextNets,
    scoreGain,
    frostCracked,
    netsBroken,
    bombsUsed: pairBombs + expanded.bombsUsed,
    boomIntensity,
    callout,
    primaryBlastCoord: b,
    lasers: [...extraLasers, ...expanded.lasers],
    shockwaves: [...extraShockwaves, ...expanded.shockwaves],
    prismBeams: expanded.prismBeams,
  };
}

export function resolveHammerStrikeStep(
  board: CandyBoard,
  frost: FrostGrid,
  nets: NetGrid,
  coord: Coord,
  feverActive: boolean
): ClearStepResult {
  const { r, c } = coord;
  const targetTile = board[r][c];
  const hasNet = Boolean(nets[r]?.[c]);
  const hasFrost = (frost[r]?.[c] ?? 0) > 0;

  if (hasNet) {
    const nextNets = cloneNets(nets);
    nextNets[r][c] = false;
    const rawGain = 180;
    return {
      clearedKeys: new Set(),
      spawnedSpecials: [],
      nextFrost: cloneFrost(frost),
      nextNets,
      scoreGain: feverActive ? rawGain * 2 : rawGain,
      frostCracked: 0,
      netsBroken: 1,
      bombsUsed: 0,
      boomIntensity: 'medium',
      callout: 'تحطيم الشبكة!',
      primaryBlastCoord: coord,
      lasers: [],
      shockwaves: [{ r, c, color: '#FB923C', size: 'md' }],
      prismBeams: [],
    };
  }

  if (hasFrost && frost[r][c] === 2) {
    const nextFrost = cloneFrost(frost);
    nextFrost[r][c] = 1;
    const rawGain = 160;
    return {
      clearedKeys: new Set(),
      spawnedSpecials: [],
      nextFrost,
      nextNets: cloneNets(nets),
      scoreGain: feverActive ? rawGain * 2 : rawGain,
      frostCracked: 1,
      netsBroken: 0,
      bombsUsed: 0,
      boomIntensity: 'medium',
      callout: 'تكسير الجليد!',
      primaryBlastCoord: coord,
      lasers: [],
      shockwaves: [{ r, c, color: '#38BDF8', size: 'md' }],
      prismBeams: [],
    };
  }

  const expanded = expandSpecialClear(board, [coord]);
  const { nextFrost, nextNets, actualClearedKeys, frostCracked, netsBroken } = applyObstacleDamage(
    frost,
    nets,
    expanded.cleared
  );
  const rawGain =
    Math.max(1, actualClearedKeys.size) * 65 +
    120 +
    frostCracked * 130 +
    netsBroken * 160;

  return {
    clearedKeys: actualClearedKeys,
    spawnedSpecials: [],
    nextFrost,
    nextNets,
    scoreGain: feverActive ? rawGain * 2 : rawGain,
    frostCracked,
    netsBroken,
    bombsUsed: expanded.bombsUsed,
    boomIntensity: expanded.heavyBoom ? 'heavy' : 'medium',
    callout: 'ضربة المطرقة!',
    primaryBlastCoord: coord,
    lasers: expanded.lasers,
    shockwaves: [
      { r, c, color: CANDY_PALETTE[targetTile.kind].primary, size: 'md' },
      ...expanded.shockwaves,
    ],
    prismBeams: expanded.prismBeams,
  };
}

export function resolveMatchGroupsStep(
  board: CandyBoard,
  frost: FrostGrid,
  nets: NetGrid,
  comboMultiplier: number,
  feverActive: boolean,
  preferredCoords: Coord[] = []
): ClearStepResult | null {
  const groups = findMatchGroups(board);
  if (groups.length === 0) return null;

  const initialMatched: Coord[] = [];
  const spawnedSpecials: Array<{ coord: Coord; tile: CandyTile }> = [];
  const skipTriggerKeys = new Set<string>();

  for (const group of groups) {
    let spawnCoord: Coord | null = null;
    if (group.spawnSpecial !== 'none') {
      const freePreferred = group.coords.find(
        (gc) =>
          !nets[gc.r]?.[gc.c] &&
          preferredCoords.some((pc) => pc.r === gc.r && pc.c === gc.c)
      );
      const anyFree = group.coords.find((gc) => !nets[gc.r]?.[gc.c]);
      spawnCoord = freePreferred ?? anyFree ?? null;
    }

    for (const p of group.coords) {
      if (spawnCoord && p.r === spawnCoord.r && p.c === spawnCoord.c && group.spawnSpecial !== 'none') {
        const key = `${p.r},${p.c}`;
        skipTriggerKeys.add(key);
        spawnedSpecials.push({
          coord: p,
          tile: createTile(group.kind, group.spawnSpecial, 0, true),
        });
      } else {
        initialMatched.push(p);
      }
    }
  }

  const expanded = expandSpecialClear(board, initialMatched, skipTriggerKeys);
  for (const sp of spawnedSpecials) {
    expanded.cleared.delete(`${sp.coord.r},${sp.coord.c}`);
  }

  const { nextFrost, nextNets, actualClearedKeys, frostCracked, netsBroken } = applyObstacleDamage(
    frost,
    nets,
    expanded.cleared
  );

  const basePoints =
    actualClearedKeys.size * 50 + spawnedSpecials.length * 150 + netsBroken * 160;
  const feverMult = feverActive ? 2 : 1;
  const scoreGain =
    Math.round(basePoints * comboMultiplier * feverMult) + frostCracked * 130 * feverMult;

  let boomIntensity: 'none' | 'medium' | 'heavy' = 'none';
  if (expanded.heavyBoom || comboMultiplier >= 3) boomIntensity = 'heavy';
  else if (expanded.mediumBoom || spawnedSpecials.length > 0 || comboMultiplier >= 2)
    boomIntensity = 'medium';

  let callout: string | null = null;
  if (comboMultiplier >= 4) callout = `أسطوري ×${comboMultiplier}!`;
  else if (comboMultiplier === 3) callout = 'كومبو ×3!';
  else if (expanded.heavyBoom) callout = 'BOOM!';
  else if (spawnedSpecials.some((s) => s.tile.special === 'prism')) callout = 'جوهرة الطيف!';
  else if (netsBroken > 0) callout = 'تم تحرير الحلوى!';

  const firstGroupCoord = groups[0]?.coords[0] ?? null;

  return {
    clearedKeys: actualClearedKeys,
    spawnedSpecials,
    nextFrost,
    nextNets,
    scoreGain,
    frostCracked,
    netsBroken,
    bombsUsed: expanded.bombsUsed,
    boomIntensity,
    callout,
    primaryBlastCoord: spawnedSpecials[0]?.coord ?? firstGroupCoord,
    lasers: expanded.lasers,
    shockwaves: expanded.shockwaves,
    prismBeams: expanded.prismBeams,
  };
}

export function applyClearAndDrop(
  board: CandyBoard,
  step: ClearStepResult,
  netsAfterStep: NetGrid
): CandyBoard {
  const working = cloneBoard(board);

  for (const sp of step.spawnedSpecials) {
    working[sp.coord.r][sp.coord.c] = sp.tile;
  }

  const next: (CandyTile | null)[][] = Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) =>
      step.clearedKeys.has(`${r},${c}`) ? null : working[r][c]
    )
  );

  // Column gravity preserving net-locked tiles in place while non-locked candies cascade past them smoothly
  for (let c = 0; c < BOARD_SIZE; c++) {
    const unlockedSlots: number[] = [];
    const unlockedSurvivors: Array<{ tile: CandyTile; origRow: number }> = [];

    for (let r = BOARD_SIZE - 1; r >= 0; r--) {
      if (netsAfterStep[r]?.[c]) continue;
      unlockedSlots.push(r);
      const tile = next[r][c];
      if (tile !== null) {
        unlockedSurvivors.push({ tile, origRow: r });
      }
    }

    let newSpawnIdx = 0;
    for (let sIdx = 0; sIdx < unlockedSlots.length; sIdx++) {
      const targetRow = unlockedSlots[sIdx];
      if (sIdx < unlockedSurvivors.length) {
        const { tile, origRow } = unlockedSurvivors[sIdx];
        const dropDist = Math.max(0, targetRow - origRow);
        next[targetRow][c] = {
          ...tile,
          dropRows: dropDist,
          justForged: tile.justForged,
        };
      } else {
        newSpawnIdx += 1;
        const dropDist = targetRow + newSpawnIdx;
        next[targetRow][c] = createTile(undefined, 'none', Math.min(5, dropDist), false);
      }
    }
  }

  return next as CandyBoard;
}

export function computeLevelStars(score: number, targetScore: number): number {
  if (score >= targetScore * 1.75) return 3;
  if (score >= targetScore * 1.3) return 2;
  return 1;
}
