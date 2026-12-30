// CFOP Research, Best-Practice Solver & Solve Reconstruction Critique Engine
// Pure TypeScript — runs in < 30ms client-side using exact 54-sticker cube simulation.

import { CFOP_HANDBOOK, type CfopCase } from '../data/cfopHandbook';

export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export type StickerCube = Record<Face, Face[]>;

export type CrossColorKey = 'white' | 'yellow' | 'green' | 'blue' | 'red' | 'orange';

export interface CrossColorMeta {
  key: CrossColorKey;
  label: string;
  hex: string;
  inspectionMove: string; // applied after x2 <wcaScramble> x2 so this color is on D
}

// Solving orientation matches rubik3dEngine.ts:
// Solved state has U=Yellow, D=White, F=Blue, R=Red, B=Green, L=Orange.
export const CROSS_COLORS: CrossColorMeta[] = [
  { key: 'white', label: 'Trắng (Chuẩn)', hex: '#f3f4f6', inspectionMove: '' },
  { key: 'yellow', label: 'Vàng', hex: '#facc15', inspectionMove: 'x2' },
  { key: 'green', label: 'Xanh lá', hex: '#16a34a', inspectionMove: 'x' },
  { key: 'blue', label: 'Xanh dương', hex: '#2563eb', inspectionMove: "x'" },
  { key: 'red', label: 'Đỏ', hex: '#dc2626', inspectionMove: 'z' },
  { key: 'orange', label: 'Cam', hex: '#ea580c', inspectionMove: "z'" },
];

export type F2LSlotKey = 'FR' | 'FL' | 'BR' | 'BL';

export interface CrossCandidate {
  moves: string;
  moveCount: number;
  ergoScore: number;
  tags: string[];
  colorKey: CrossColorKey;
  inspectionMove: string;
}

export interface CfopStageStep {
  stage: 'cross' | 'f2l1' | 'f2l2' | 'f2l3' | 'f2l4' | 'oll' | 'pll';
  label: string;
  slot?: F2LSlotKey;
  caseCode?: string;
  moves: string;
  moveCount: number;
  rotations: number;
  startStepIdx: number;
  endStepIdx: number;
  reasons: string[];
}

export interface CfopBestPracticeResult {
  scramble: string;
  crossColor: CrossColorMeta;
  setupMoves: string; // exact setup for MatteRubik3DController
  crossCandidates: CrossCandidate[];
  selectedCrossIdx: number;
  colorNeutralScan: Array<{
    color: CrossColorMeta;
    bestMoves: string;
    moveCount: number;
    ergoScore: number;
  }>;
  stages: CfopStageStep[];
  fullSolution: string;
  totalHtm: number;
  totalRotations: number;
  solved: boolean;
  backSlotsFirst: boolean;
  ollCase: CfopCase | null;
  pllCase: CfopCase | null;
  computeMs: number;
}

export interface ReconPhaseSegment {
  stage: 'cross' | 'f2l1' | 'f2l2' | 'f2l3' | 'f2l4' | 'oll' | 'pll' | 'unclassified';
  label: string;
  moves: string;
  htm: number;
  rotations: number;
  bMoves: number;
  startStepIdx: number;
  endStepIdx: number;
  slot?: F2LSlotKey;
  benchmarkMaxHtm?: number;
  status: 'great' | 'ok' | 'warn';
}

export interface ReconCritiqueItem {
  severity: 'good' | 'warn' | 'tip';
  phase: string;
  title: string;
  detail: string;
}

export interface UserReconAnalysis {
  scramble: string;
  setupMoves: string;
  cleanedMoves: string;
  totalHtm: number;
  totalRotations: number;
  bMoveCount: number;
  redundantPairs: string[];
  solved: boolean;
  crossSolved: boolean;
  f2lSolvedCount: number;
  ollSolved: boolean;
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  segments: ReconPhaseSegment[];
  critiques: ReconCritiqueItem[];
  bestPracticeRef: CfopBestPracticeResult;
}

export interface BestPracticeLesson {
  id: string;
  phase: 'cross' | 'f2l' | 'oll' | 'pll';
  title: string;
  subtitle: string;
  principle: string;
  setupMoves: string;
  badLabel: string;
  badMoves: string;
  badNote: string;
  goodLabel: string;
  goodMoves: string;
  goodNote: string;
}

// ============================================================================
// 1. EXACT 54-STICKER CUBE ENGINE (supports U D R L F B, r l u d f b, M E S, x y z)
// ============================================================================

export function createSolvedStickerCube(): StickerCube {
  return {
    U: Array(9).fill('U'),
    R: Array(9).fill('R'),
    F: Array(9).fill('F'),
    D: Array(9).fill('D'),
    L: Array(9).fill('L'),
    B: Array(9).fill('B'),
  };
}

export function cloneCube(c: StickerCube): StickerCube {
  return {
    U: c.U.slice(),
    R: c.R.slice(),
    F: c.F.slice(),
    D: c.D.slice(),
    L: c.L.slice(),
    B: c.B.slice(),
  };
}

function rotCW(f: Face[]): Face[] {
  return [f[6], f[3], f[0], f[7], f[4], f[1], f[8], f[5], f[2]];
}

function rotCCW(f: Face[]): Face[] {
  return [f[2], f[5], f[8], f[1], f[4], f[7], f[0], f[3], f[6]];
}

function rot180(f: Face[]): Face[] {
  return [f[8], f[7], f[6], f[5], f[4], f[3], f[2], f[1], f[0]];
}

function applyFaceCW(c: StickerCube, face: Face): void {
  c[face] = rotCW(c[face]);
  let t: Face[];
  switch (face) {
    case 'U':
      t = [c.F[0], c.F[1], c.F[2]];
      [c.F[0], c.F[1], c.F[2]] = [c.R[0], c.R[1], c.R[2]];
      [c.R[0], c.R[1], c.R[2]] = [c.B[0], c.B[1], c.B[2]];
      [c.B[0], c.B[1], c.B[2]] = [c.L[0], c.L[1], c.L[2]];
      [c.L[0], c.L[1], c.L[2]] = t;
      break;
    case 'D':
      t = [c.F[6], c.F[7], c.F[8]];
      [c.F[6], c.F[7], c.F[8]] = [c.L[6], c.L[7], c.L[8]];
      [c.L[6], c.L[7], c.L[8]] = [c.B[6], c.B[7], c.B[8]];
      [c.B[6], c.B[7], c.B[8]] = [c.R[6], c.R[7], c.R[8]];
      [c.R[6], c.R[7], c.R[8]] = t;
      break;
    case 'F':
      t = [c.U[6], c.U[7], c.U[8]];
      [c.U[6], c.U[7], c.U[8]] = [c.L[8], c.L[5], c.L[2]];
      [c.L[8], c.L[5], c.L[2]] = [c.D[2], c.D[1], c.D[0]];
      [c.D[2], c.D[1], c.D[0]] = [c.R[0], c.R[3], c.R[6]];
      [c.R[0], c.R[3], c.R[6]] = t;
      break;
    case 'B':
      t = [c.U[0], c.U[1], c.U[2]];
      [c.U[0], c.U[1], c.U[2]] = [c.R[2], c.R[5], c.R[8]];
      [c.R[2], c.R[5], c.R[8]] = [c.D[8], c.D[7], c.D[6]];
      [c.D[8], c.D[7], c.D[6]] = [c.L[6], c.L[3], c.L[0]];
      [c.L[6], c.L[3], c.L[0]] = t;
      break;
    case 'R':
      t = [c.U[2], c.U[5], c.U[8]];
      [c.U[2], c.U[5], c.U[8]] = [c.F[2], c.F[5], c.F[8]];
      [c.F[2], c.F[5], c.F[8]] = [c.D[2], c.D[5], c.D[8]];
      [c.D[2], c.D[5], c.D[8]] = [c.B[6], c.B[3], c.B[0]];
      [c.B[6], c.B[3], c.B[0]] = t;
      break;
    case 'L':
      t = [c.U[0], c.U[3], c.U[6]];
      [c.U[0], c.U[3], c.U[6]] = [c.B[8], c.B[5], c.B[2]];
      [c.B[8], c.B[5], c.B[2]] = [c.D[0], c.D[3], c.D[6]];
      [c.D[0], c.D[3], c.D[6]] = [c.F[0], c.F[3], c.F[6]];
      [c.F[0], c.F[3], c.F[6]] = t;
      break;
  }
}

function applySliceCW(c: StickerCube, slice: 'M' | 'E' | 'S'): void {
  let t: Face[];
  if (slice === 'M') {
    // Follows L: U[1,4,7] -> F[1,4,7] -> D[1,4,7] -> B[7,4,1] -> U[1,4,7]
    t = [c.U[1], c.U[4], c.U[7]];
    [c.U[1], c.U[4], c.U[7]] = [c.B[7], c.B[4], c.B[1]];
    [c.B[7], c.B[4], c.B[1]] = [c.D[1], c.D[4], c.D[7]];
    [c.D[1], c.D[4], c.D[7]] = [c.F[1], c.F[4], c.F[7]];
    [c.F[1], c.F[4], c.F[7]] = t;
  } else if (slice === 'E') {
    // Follows D: F[3,4,5] -> R[3,4,5] -> B[3,4,5] -> L[3,4,5] -> F[3,4,5]
    t = [c.F[3], c.F[4], c.F[5]];
    [c.F[3], c.F[4], c.F[5]] = [c.L[3], c.L[4], c.L[5]];
    [c.L[3], c.L[4], c.L[5]] = [c.B[3], c.B[4], c.B[5]];
    [c.B[3], c.B[4], c.B[5]] = [c.R[3], c.R[4], c.R[5]];
    [c.R[3], c.R[4], c.R[5]] = t;
  } else {
    // S follows F: U[3,4,5] -> R[1,4,7] -> D[5,4,3] -> L[7,4,1] -> U[3,4,5]
    t = [c.U[3], c.U[4], c.U[5]];
    [c.U[3], c.U[4], c.U[5]] = [c.L[7], c.L[4], c.L[1]];
    [c.L[7], c.L[4], c.L[1]] = [c.D[5], c.D[4], c.D[3]];
    [c.D[5], c.D[4], c.D[3]] = [c.R[1], c.R[4], c.R[7]];
    [c.R[1], c.R[4], c.R[7]] = t;
  }
}

function applyRotationCW(c: StickerCube, rot: 'x' | 'y' | 'z'): void {
  if (rot === 'y') {
    c.U = rotCW(c.U);
    c.D = rotCCW(c.D);
    const t = c.F;
    c.F = c.R;
    c.R = c.B;
    c.B = c.L;
    c.L = t;
  } else if (rot === 'x') {
    c.R = rotCW(c.R);
    c.L = rotCCW(c.L);
    const u = c.U;
    c.U = c.F;
    c.F = c.D;
    c.D = rot180(c.B);
    c.B = rot180(u);
  } else {
    c.F = rotCW(c.F);
    c.B = rotCCW(c.B);
    const u = c.U;
    c.U = rotCW(c.L);
    c.L = rotCW(c.D);
    c.D = rotCW(c.R);
    c.R = rotCW(u);
  }
}

export function applyMoveToken(c: StickerCube, rawToken: string): boolean {
  const token = rawToken.trim().replace(/^([XYZ])/, (m) => m.toLowerCase());
  const match = token.match(/^([RLUDFBrludfbMESxyz])(2'?|'|2)?$/);
  if (!match) return false;
  const base = match[1];
  const mod = match[2] ?? '';
  const turns = mod.startsWith('2') ? 2 : mod === "'" ? 3 : 1;

  for (let i = 0; i < turns; i++) {
    switch (base) {
      case 'U':
      case 'D':
      case 'R':
      case 'L':
      case 'F':
      case 'B':
        applyFaceCW(c, base);
        break;
      case 'M':
      case 'E':
      case 'S':
        applySliceCW(c, base);
        break;
      case 'x':
      case 'y':
      case 'z':
        applyRotationCW(c, base);
        break;
      case 'r':
        applyFaceCW(c, 'R');
        applySliceCW(c, 'M');
        applySliceCW(c, 'M');
        applySliceCW(c, 'M');
        break;
      case 'l':
        applyFaceCW(c, 'L');
        applySliceCW(c, 'M');
        break;
      case 'u':
        applyFaceCW(c, 'U');
        applySliceCW(c, 'E');
        applySliceCW(c, 'E');
        applySliceCW(c, 'E');
        break;
      case 'd':
        applyFaceCW(c, 'D');
        applySliceCW(c, 'E');
        break;
      case 'f':
        applyFaceCW(c, 'F');
        applySliceCW(c, 'S');
        break;
      case 'b':
        applyFaceCW(c, 'B');
        applySliceCW(c, 'S');
        applySliceCW(c, 'S');
        applySliceCW(c, 'S');
        break;
    }
  }
  return true;
}

export function tokenizeMoves(raw: string): string[] {
  // Strip // comments line by line, parentheses, commas
  const stripped = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\/\/.*$/, ''))
    .join(' ')
    .replace(/[(),]/g, ' ');

  const out: string[] = [];
  for (const part of stripped.split(/\s+/)) {
    const t = part.trim();
    if (!t) continue;
    const norm = t.replace(/^([XYZ])/, (m) => m.toLowerCase());
    if (/^[RLUDFBrludfbMESxyz](2'?|'|2)?$/.test(norm)) {
      out.push(norm.replace("2'", '2'));
    }
  }
  return out;
}

export function applyMoveSequence(c: StickerCube, seq: string | string[]): void {
  const tokens = Array.isArray(seq) ? seq : tokenizeMoves(seq);
  for (const t of tokens) applyMoveToken(c, t);
}

export function invertMoveSequence(seq: string): string {
  const tokens = tokenizeMoves(seq);
  const inv: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    const base = t[0];
    const mod = t.slice(1);
    if (mod === '2') inv.push(`${base}2`);
    else if (mod === "'") inv.push(base);
    else inv.push(`${base}'`);
  }
  return inv.join(' ');
}

export function simplifyMoves(tokens: string[]): string[] {
  const stack: Array<{ base: string; turns: number }> = [];
  for (const t of tokens) {
    const base = t[0];
    const mod = t.slice(1);
    const turns = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    if (stack.length > 0 && stack[stack.length - 1].base === base) {
      const merged = (stack[stack.length - 1].turns + turns) % 4;
      if (merged === 0) stack.pop();
      else stack[stack.length - 1].turns = merged;
    } else {
      stack.push({ base, turns });
    }
  }
  return stack.map(({ base, turns }) => (turns === 1 ? base : turns === 2 ? `${base}2` : `${base}'`));
}

export function isRotationToken(token: string): boolean {
  return /^[xyz]/i.test(token);
}

export function countHtm(tokens: string[]): number {
  let n = 0;
  for (const t of tokens) {
    if (!isRotationToken(t)) n++;
  }
  return n;
}

export function countRotations(tokens: string[]): number {
  let n = 0;
  for (const t of tokens) {
    if (isRotationToken(t)) n++;
  }
  return n;
}

// ============================================================================
// 2. STATE PREDICATES (CROSS, F2L SLOTS, OLL, FULL SOLVED)
// ============================================================================

export function isCrossSolved(c: StickerCube): boolean {
  const d = c.D[4];
  return (
    c.D[1] === d &&
    c.F[7] === c.F[4] &&
    c.D[5] === d &&
    c.R[7] === c.R[4] &&
    c.D[7] === d &&
    c.B[7] === c.B[4] &&
    c.D[3] === d &&
    c.L[7] === c.L[4]
  );
}

export function isF2LSlotSolved(c: StickerCube, slot: F2LSlotKey): boolean {
  const d = c.D[4];
  switch (slot) {
    case 'FR':
      return (
        c.D[2] === d &&
        c.F[8] === c.F[4] &&
        c.R[6] === c.R[4] &&
        c.F[5] === c.F[4] &&
        c.R[3] === c.R[4]
      );
    case 'FL':
      return (
        c.D[0] === d &&
        c.F[6] === c.F[4] &&
        c.L[8] === c.L[4] &&
        c.F[3] === c.F[4] &&
        c.L[5] === c.L[4]
      );
    case 'BR':
      return (
        c.D[8] === d &&
        c.B[6] === c.B[4] &&
        c.R[8] === c.R[4] &&
        c.B[3] === c.B[4] &&
        c.R[5] === c.R[4]
      );
    case 'BL':
      return (
        c.D[6] === d &&
        c.B[8] === c.B[4] &&
        c.L[6] === c.L[4] &&
        c.B[5] === c.B[4] &&
        c.L[3] === c.L[4]
      );
  }
}

export function getSolvedF2LSlots(c: StickerCube): F2LSlotKey[] {
  const all: F2LSlotKey[] = ['FR', 'FL', 'BR', 'BL'];
  return all.filter((s) => isF2LSlotSolved(c, s));
}

export function isOllSolved(c: StickerCube): boolean {
  if (!isCrossSolved(c) || getSolvedF2LSlots(c).length < 4) return false;
  const u = c.U[4];
  for (let i = 0; i < 9; i++) {
    if (c.U[i] !== u) return false;
  }
  return true;
}

export function isCubeSolved(c: StickerCube): boolean {
  const faces: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  for (const f of faces) {
    const center = c[f][4];
    for (let i = 0; i < 9; i++) {
      if (c[f][i] !== center) return false;
    }
  }
  return true;
}

// ============================================================================
// 3. EXACT IDA* CROSS SOLVER (18 outer moves, 2-edge pruning table, < 5ms)
// ============================================================================

const CROSS_MOVES = [
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'F', "F'", 'F2',
  'B', "B'", 'B2',
] as const;

// 12 edge positions as pairs of [faceA, idxA, faceB, idxB]
// Indices 0..3 are the 4 D-cross slots: DF, DR, DB, DL
const EDGE_POSITIONS: Array<[Face, number, Face, number]> = [
  ['D', 1, 'F', 7], // 0: DF
  ['D', 5, 'R', 7], // 1: DR
  ['D', 7, 'B', 7], // 2: DB
  ['D', 3, 'L', 7], // 3: DL
  ['U', 7, 'F', 1], // 4: UF
  ['U', 5, 'R', 1], // 5: UR
  ['U', 1, 'B', 1], // 6: UB
  ['U', 3, 'L', 1], // 7: UL
  ['F', 5, 'R', 3], // 8: FR
  ['F', 3, 'L', 5], // 9: FL
  ['B', 3, 'R', 5], // 10: BR
  ['B', 5, 'L', 3], // 11: BL
];

// Precomputed tables (initialized lazily once)
let edgeTransTable: Int8Array | null = null; // 24 * 18
let pairDistTables: Uint8Array[] | null = null; // 6 tables of 576 bytes

const CROSS_PAIR_INDICES: Array<[number, number]> = [
  [0, 1],
  [2, 3],
  [0, 2],
  [1, 3],
  [0, 3],
  [1, 2],
];

function ensureCrossTables(): { trans: Int8Array; pairDist: Uint8Array[] } {
  if (edgeTransTable && pairDistTables) {
    return { trans: edgeTransTable, pairDist: pairDistTables };
  }

  // Build 24 x 18 edge transition table
  // State s = pos * 2 + ori (ori=0 means D-sticker on first face of EDGE_POSITIONS[pos])
  const trans = new Int8Array(24 * 18);

  for (let pos = 0; pos < 12; pos++) {
    for (let ori = 0; ori < 2; ori++) {
      const s = pos * 2 + ori;
      for (let m = 0; m < 18; m++) {
        // Place a marked edge ('D' / 'F') at (pos, ori) on a blank cube
        const c = createSolvedStickerCube();
        for (const f of ['U', 'R', 'F', 'D', 'L', 'B'] as Face[]) {
          c[f].fill('U'); // dummy
        }
        const [fA, iA, fB, iB] = EDGE_POSITIONS[pos];
        c[fA][iA] = ori === 0 ? 'D' : 'F';
        c[fB][iB] = ori === 0 ? 'F' : 'D';

        applyMoveToken(c, CROSS_MOVES[m]);

        // Find where ('D', 'F') landed
        let nextState = 0;
        for (let np = 0; np < 12; np++) {
          const [nfA, niA, nfB, niB] = EDGE_POSITIONS[np];
          if (c[nfA][niA] === 'D' && c[nfB][niB] === 'F') {
            nextState = np * 2;
            break;
          }
          if (c[nfA][niA] === 'F' && c[nfB][niB] === 'D') {
            nextState = np * 2 + 1;
            break;
          }
        }
        trans[s * 18 + m] = nextState;
      }
    }
  }

  // Build 6 BFS distance tables for each pair of the 4 cross edges (solved states: 0, 2, 4, 6)
  const pairDist: Uint8Array[] = [];
  for (const [eA, eB] of CROSS_PAIR_INDICES) {
    const table = new Uint8Array(576);
    table.fill(255);
    const goalA = eA * 2;
    const goalB = eB * 2;
    const startIdx = goalA * 24 + goalB;
    table[startIdx] = 0;
    const queue = new Int16Array(576);
    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;

    while (head < tail) {
      const cur = queue[head++];
      const d = table[cur];
      const sA = Math.floor(cur / 24);
      const sB = cur % 24;
      for (let m = 0; m < 18; m++) {
        const nA = trans[sA * 18 + m];
        const nB = trans[sB * 18 + m];
        const nextIdx = nA * 24 + nB;
        if (table[nextIdx] === 255) {
          table[nextIdx] = d + 1;
          queue[tail++] = nextIdx;
        }
      }
    }
    pairDist.push(table);
  }

  edgeTransTable = trans;
  pairDistTables = pairDist;
  return { trans, pairDist };
}

function extractCrossEdgeStates(c: StickerCube): [number, number, number, number] {
  const dCol = c.D[4];
  const sideCols: [Face, Face, Face, Face] = [c.F[4], c.R[4], c.B[4], c.L[4]];
  const states: [number, number, number, number] = [0, 2, 4, 6];

  for (let ei = 0; ei < 4; ei++) {
    const sCol = sideCols[ei];
    for (let pos = 0; pos < 12; pos++) {
      const [fA, iA, fB, iB] = EDGE_POSITIONS[pos];
      if (c[fA][iA] === dCol && c[fB][iB] === sCol) {
        states[ei] = pos * 2;
        break;
      }
      if (c[fA][iA] === sCol && c[fB][iB] === dCol) {
        states[ei] = pos * 2 + 1;
        break;
      }
    }
  }
  return states;
}

function scoreCrossErgonomics(moves: string[], minDepth: number): { score: number; tags: string[] } {
  const tags: string[] = [];
  let score = 100;

  // Move count relative to optimal
  const extra = moves.length - minDepth;
  score -= extra * 9;
  if (moves.length <= 6) {
    tags.push(`Siêu gọn ${moves.length} bước`);
  } else if (moves.length <= 8) {
    tags.push(`Chuẩn CFOP (${moves.length} bước)`);
  }

  let bCount = 0;
  let fCount = 0;
  let rudlOnly = true;
  for (const m of moves) {
    const f = m[0];
    if (f === 'B') {
      bCount++;
      rudlOnly = false;
    } else if (f === 'F') {
      fCount++;
      rudlOnly = false;
    }
  }

  score -= bCount * 14;
  score -= fCount * 4;

  if (bCount === 0) tags.push('Không dùng mặt B');
  if (rudlOnly && moves.length > 0) {
    score += 8;
    tags.push('Thuần R/U/D/L cực thuận tay');
  }

  // Relative cross alignment bonus (ends with D / D' / D2)
  if (moves.length >= 2 && moves[moves.length - 1][0] === 'D') {
    score += 6;
    tags.push('Chỉnh D cuối (Cross tương đối)');
  }

  // Fingertrick flow: penalize same-hand double awkwardness, reward alternating
  let goodFlow = 0;
  for (let i = 1; i < moves.length; i++) {
    const prev = moves[i - 1][0];
    const curr = moves[i][0];
    if ((prev === 'R' || prev === 'L') && (curr === 'U' || curr === 'D')) goodFlow++;
    if ((prev === 'U' || prev === 'D') && (curr === 'R' || curr === 'L')) goodFlow++;
  }
  score += Math.min(8, goodFlow * 2);

  return { score: Math.max(20, Math.min(100, Math.round(score))), tags };
}

export function solveCrossCandidates(
  cube: StickerCube,
  colorKey: CrossColorKey,
  inspectionMove: string,
  maxCandidates = 3
): CrossCandidate[] {
  const [e0, e1, e2, e3] = extractCrossEdgeStates(cube);
  if (e0 === 0 && e1 === 2 && e2 === 4 && e3 === 6) {
    return [
      {
        moves: '',
        moveCount: 0,
        ergoScore: 100,
        tags: ['Cross Skip! (0 bước)'],
        colorKey,
        inspectionMove,
      },
    ];
  }

  const { trans, pairDist } = ensureCrossTables();
  const [p01, p23, p02, p13, p03, p12] = pairDist;

  const heuristic = (a: number, b: number, c: number, d: number): number => {
    const h1 = p01[a * 24 + b];
    const h2 = p23[c * 24 + d];
    const h3 = p02[a * 24 + c];
    const h4 = p13[b * 24 + d];
    const h5 = p03[a * 24 + d];
    const h6 = p12[b * 24 + c];
    return Math.max(h1, h2, h3, h4, h5, h6);
  };

  const found: string[][] = [];
  const path: number[] = [];
  const MAX_COLLECT = 18;

  const dfs = (
    a: number,
    b: number,
    c: number,
    d: number,
    depthLeft: number,
    lastFace: number
  ): void => {
    if (found.length >= MAX_COLLECT) return;
    const h = heuristic(a, b, c, d);
    if (h > depthLeft) return;
    if (depthLeft === 0) {
      if (a === 0 && b === 2 && c === 4 && d === 6) {
        found.push(path.map((mi) => CROSS_MOVES[mi]));
      }
      return;
    }

    for (let m = 0; m < 18; m++) {
      const face = Math.floor(m / 3);
      if (face === lastFace) continue;
      // Canonical order for opposite faces: U before D, R before L, F before B
      if (lastFace !== -1 && Math.floor(face / 2) === Math.floor(lastFace / 2) && face < lastFace) {
        continue;
      }
      const na = trans[a * 18 + m];
      const nb = trans[b * 18 + m];
      const nc = trans[c * 18 + m];
      const nd = trans[d * 18 + m];
      path.push(m);
      dfs(na, nb, nc, nd, depthLeft - 1, face);
      path.pop();
      if (found.length >= MAX_COLLECT) return;
    }
  };

  const startDepth = heuristic(e0, e1, e2, e3);
  let minDepth = -1;
  for (let depth = startDepth; depth <= 8; depth++) {
    dfs(e0, e1, e2, e3, depth, -1);
    if (found.length > 0) {
      minDepth = depth;
      // Also check depth + 1 if we have fewer than 4 candidates and depth <= 6 (for better ergonomics)
      if (found.length < 4 && depth <= 6) {
        dfs(e0, e1, e2, e3, depth + 1, -1);
      }
      break;
    }
  }

  if (found.length === 0) {
    return [];
  }

  const scored: CrossCandidate[] = found.map((seq) => {
    const { score, tags } = scoreCrossErgonomics(seq, minDepth);
    return {
      moves: seq.join(' '),
      moveCount: seq.length,
      ergoScore: score,
      tags,
      colorKey,
      inspectionMove,
    };
  });

  scored.sort((a, b) => b.ergoScore - a.ergoScore || a.moveCount - b.moveCount);

  // Deduplicate similar starts for variety
  const picked: CrossCandidate[] = [];
  const seen = new Set<string>();
  for (const cand of scored) {
    if (seen.has(cand.moves)) continue;
    seen.add(cand.moves);
    picked.push(cand);
    if (picked.length >= maxCandidates) break;
  }

  return picked;
}

// ============================================================================
// 4. F2L BEST-PRACTICE SOLVER (Slot Triggers + Rotationless vs y/y' + Back-Slot Priority)
// ============================================================================

const SLOT_TRIGGERS: Record<F2LSlotKey, string[][]> = {
  FR: [
    ['R', 'U', "R'"],
    ['R', "U'", "R'"],
    ['R', 'U2', "R'"],
    ["F'", "U'", 'F'],
    ["F'", 'U', 'F'],
    ["F'", 'U2', 'F'],
    ["R'", 'F', 'R', "F'"],
    ['F', "R'", "F'", 'R'],
  ],
  FL: [
    ["L'", "U'", 'L'],
    ["L'", 'U', 'L'],
    ["L'", 'U2', 'L'],
    ['F', 'U', "F'"],
    ['F', "U'", "F'"],
    ['F', 'U2', "F'"],
    ['L', "F'", "L'", 'F'],
    ["F'", 'L', 'F', "L'"],
  ],
  BR: [
    ["R'", "U'", 'R'],
    ["R'", 'U', 'R'],
    ["R'", 'U2', 'R'],
    ['B', 'U', "B'"],
    ['B', "U'", "B'"],
    ['B', 'U2', "B'"],
  ],
  BL: [
    ['L', 'U', "L'"],
    ['L', "U'", "L'"],
    ['L', 'U2', "L'"],
    ["B'", "U'", 'B'],
    ["B'", 'U', 'B'],
    ["B'", 'U2', 'B'],
  ],
};

const SLOT_EXTRACT: Record<F2LSlotKey, string[]> = {
  FR: ['R', 'U', "R'"],
  FL: ["L'", "U'", 'L'],
  BR: ["R'", "U'", 'R'],
  BL: ['L', 'U', "L'"],
};

const U_ADJUSTS: string[][] = [[], ['U'], ["U'"], ['U2']];

const CORNER_POSITIONS: Array<[Face, number, Face, number, Face, number]> = [
  ['D', 2, 'F', 8, 'R', 6], // 0: DFR (FR)
  ['D', 0, 'F', 6, 'L', 8], // 1: DFL (FL)
  ['D', 8, 'B', 6, 'R', 8], // 2: DBR (BR)
  ['D', 6, 'B', 8, 'L', 6], // 3: DBL (BL)
  ['U', 8, 'F', 2, 'R', 0], // 4: UFR
  ['U', 6, 'F', 0, 'L', 2], // 5: UFL
  ['U', 2, 'B', 0, 'R', 2], // 6: UBR
  ['U', 0, 'B', 2, 'L', 0], // 7: UBL
];

function getSlotColors(c: StickerCube, slot: F2LSlotKey): [Face, Face, Face] {
  const d = c.D[4];
  switch (slot) {
    case 'FR': return [d, c.F[4], c.R[4]];
    case 'FL': return [d, c.F[4], c.L[4]];
    case 'BR': return [d, c.B[4], c.R[4]];
    case 'BL': return [d, c.B[4], c.L[4]];
  }
}

function encodeTargetPairState(c: StickerCube, slot: F2LSlotKey): number {
  const [dCol, s1, s2] = getSlotColors(c, slot);
  let cornerState = 0;
  for (let cp = 0; cp < 8; cp++) {
    const [f0, i0, f1, i1, f2, i2] = CORNER_POSITIONS[cp];
    const cols = [c[f0][i0], c[f1][i1], c[f2][i2]];
    if (cols.includes(dCol) && cols.includes(s1) && cols.includes(s2)) {
      const dOri = cols.indexOf(dCol);
      cornerState = cp * 3 + dOri;
      break;
    }
  }

  let edgeState = 0;
  for (let ep = 4; ep < 12; ep++) {
    const [fA, iA, fB, iB] = EDGE_POSITIONS[ep];
    const a = c[fA][iA];
    const b = c[fB][iB];
    if (a === s1 && b === s2) {
      edgeState = (ep - 4) * 2;
      break;
    }
    if (a === s2 && b === s1) {
      edgeState = (ep - 4) * 2 + 1;
      break;
    }
  }

  return cornerState * 16 + edgeState;
}

function findTrappedSlots(c: StickerCube, targetSlot: F2LSlotKey, solvedSlots: F2LSlotKey[]): F2LSlotKey[] {
  const [dCol, s1, s2] = getSlotColors(c, targetSlot);
  const slotOrder: F2LSlotKey[] = ['FR', 'FL', 'BR', 'BL'];
  const trapped = new Set<F2LSlotKey>();

  // Check corner in another unsolved slot
  for (let cp = 0; cp < 4; cp++) {
    const slot = slotOrder[cp];
    if (slot === targetSlot || solvedSlots.includes(slot)) continue;
    const [f0, i0, f1, i1, f2, i2] = CORNER_POSITIONS[cp];
    const cols = [c[f0][i0], c[f1][i1], c[f2][i2]];
    if (cols.includes(dCol) && cols.includes(s1) && cols.includes(s2)) {
      trapped.add(slot);
    }
  }

  // Check edge in another unsolved slot (EDGE_POSITIONS 8..11 correspond to FR, FL, BR, BL)
  for (let ep = 8; ep < 12; ep++) {
    const slot = slotOrder[ep - 8];
    if (slot === targetSlot || solvedSlots.includes(slot)) continue;
    const [fA, iA, fB, iB] = EDGE_POSITIONS[ep];
    const a = c[fA][iA];
    const b = c[fB][iB];
    if ((a === s1 && b === s2) || (a === s2 && b === s1)) {
      trapped.add(slot);
    }
  }

  return Array.from(trapped);
}

function solveSingleSlotDirect(
  startCube: StickerCube,
  slot: F2LSlotKey,
  solvedSlots: F2LSlotKey[],
  avoidBackMoves = true
): string[] | null {
  if (isF2LSlotSolved(startCube, slot)) return [];

  // First extract any target piece trapped in another unsolved slot
  const prefix: string[] = [];
  const work = cloneCube(startCube);

  for (let pass = 0; pass < 2; pass++) {
    const trapped = findTrappedSlots(work, slot, solvedSlots);
    if (trapped.length === 0) break;
    const trapSlot = trapped[0];
    const ext = SLOT_EXTRACT[trapSlot];
    applyMoveSequence(work, ext);
    prefix.push(...ext);
  }

  if (isF2LSlotSolved(work, slot)) {
    return simplifyMoves(prefix);
  }

  // Filter triggers (prefer avoiding B moves when avoidBackMoves=true)
  const rawTriggers = SLOT_TRIGGERS[slot];
  const triggers = avoidBackMoves
    ? rawTriggers.filter((tr) => !tr.some((m) => m[0] === 'B'))
    : rawTriggers;
  const activeTriggers = triggers.length > 0 ? triggers : rawTriggers;

  // BFS up to 3 triggers over (U-adjust + trigger)
  interface Node {
    cube: StickerCube;
    moves: string[];
    depth: number;
  }

  const visited = new Set<number>();
  visited.add(encodeTargetPairState(work, slot));
  const queue: Node[] = [{ cube: work, moves: [], depth: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= 3) continue;

    for (const uAdj of U_ADJUSTS) {
      for (const trig of activeTriggers) {
        const nextCube = cloneCube(cur.cube);
        if (uAdj.length > 0) applyMoveSequence(nextCube, uAdj);
        applyMoveSequence(nextCube, trig);

        const nextMoves = [...cur.moves, ...uAdj, ...trig];
        if (isF2LSlotSolved(nextCube, slot)) {
          return simplifyMoves([...prefix, ...nextMoves]);
        }

        if (cur.depth + 1 < 3) {
          const code = encodeTargetPairState(nextCube, slot);
          if (!visited.has(code)) {
            visited.add(code);
            queue.push({ cube: nextCube, moves: nextMoves, depth: cur.depth + 1 });
          }
        }
      }
    }
  }

  // Fallback: allow B triggers if avoided earlier
  if (avoidBackMoves && activeTriggers.length < rawTriggers.length) {
    return solveSingleSlotDirect(startCube, slot, solvedSlots, false);
  }

  return null;
}

function rotateSlotByY(slot: F2LSlotKey, yMove: 'y' | "y'"): F2LSlotKey {
  // Under y (CW looking at U): R->F, F->L, L->B, B->R
  // So old BR -> new FR, old FR -> new FL, old FL -> new BL, old BL -> new BR
  if (yMove === 'y') {
    if (slot === 'BR') return 'FR';
    if (slot === 'FR') return 'FL';
    if (slot === 'FL') return 'BL';
    return 'BR';
  }
  // Under y': F->R, R->B, B->L, L->F
  // So old FL -> new FR, old FR -> new BR, old BR -> new BL, old BL -> new FL
  if (slot === 'FL') return 'FR';
  if (slot === 'FR') return 'BR';
  if (slot === 'BR') return 'BL';
  return 'FL';
}

interface F2LCandidatePlan {
  slot: F2LSlotKey;
  moves: string[];
  htm: number;
  rotations: number;
  usesFOrB: boolean;
  score: number;
  reasons: string[];
}

function evaluateF2LSlot(
  cube: StickerCube,
  slot: F2LSlotKey,
  solvedSlots: F2LSlotKey[],
  pairIndex: number
): F2LCandidatePlan | null {
  const options: Array<{ moves: string[]; rotations: number; rotatedSlot: F2LSlotKey }> = [];

  // Option 1: Rotationless (0 cube rotations)
  const direct = solveSingleSlotDirect(cube, slot, solvedSlots, true);
  if (direct) {
    options.push({ moves: direct, rotations: 0, rotatedSlot: slot });
  }

  // Option 2: With y rotation (often turns awkward F/B edge orientation into pure R/U/L!)
  for (const yRot of ['y', "y'"] as const) {
    const rotCube = cloneCube(cube);
    applyMoveToken(rotCube, yRot);
    const newSlot = rotateSlotByY(slot, yRot);
    const newSolved = solvedSlots.map((s) => rotateSlotByY(s, yRot));
    const sol = solveSingleSlotDirect(rotCube, newSlot, newSolved, true);
    if (sol) {
      // Only consider y rotation if it produces pure R/U/L (no F/B) or saves >= 2 moves
      const hasFB = sol.some((m) => m[0] === 'F' || m[0] === 'B');
      if (!hasFB || !direct || sol.length + 1 < direct.length) {
        options.push({ moves: [yRot, ...sol], rotations: 1, rotatedSlot: newSlot });
      }
    }
  }

  if (options.length === 0) return null;

  // Pick best execution for THIS slot
  let bestOpt = options[0];
  let bestOptScore = -999;

  for (const opt of options) {
    const htm = countHtm(opt.moves);
    const hasB = opt.moves.some((m) => m[0] === 'B');
    const hasF = opt.moves.some((m) => m[0] === 'F');
    let s = 100 - htm * 4 - opt.rotations * 7 - (hasB ? 16 : 0) - (hasF ? 3 : 0);
    if (opt.rotations === 0 && !hasB) s += 8;
    if (s > bestOptScore) {
      bestOptScore = s;
      bestOpt = opt;
    }
  }

  const htm = countHtm(bestOpt.moves);
  const usesFOrB = bestOpt.moves.some((m) => m[0] === 'F' || m[0] === 'B');
  const isBackSlot = slot === 'BL' || slot === 'BR';

  // Strategic priority score (which pair to solve NEXT)
  let priorityScore = 100 - htm * 3.5;
  const reasons: string[] = [];

  if (htm <= 4) {
    priorityScore += 24;
    reasons.push(`Cặp sẵn / chèn nhanh (${htm} bước)`);
  }
  if (isBackSlot && pairIndex < 2) {
    priorityScore += 16;
    reasons.push(`Ưu tiên slot sau (${slot}) để mở tầm nhìn Lookahead`);
  } else if (isBackSlot) {
    priorityScore += 8;
    reasons.push(`Hoàn thiện slot sau (${slot})`);
  }
  if (bestOpt.rotations === 0 && !usesFOrB) {
    priorityScore += 14;
    reasons.push('Không xoay cube, thuần R/U/L (Good EO)');
  } else if (bestOpt.rotations === 0) {
    priorityScore += 8;
    reasons.push('Không cần xoay cube (Rotationless)');
  } else {
    reasons.push(`Xoay 1 nhịp (${bestOpt.moves[0]}) để chuyển về thuần R/U/L`);
  }

  return {
    slot,
    moves: bestOpt.moves,
    htm,
    rotations: bestOpt.rotations,
    usesFOrB,
    score: priorityScore,
    reasons,
  };
}

// ============================================================================
// 5. EXACT OLL & PLL RECOGNITION (using CFOP_HANDBOOK)
// ============================================================================

const ALL_OLL_CASES: CfopCase[] = (CFOP_HANDBOOK.oll ?? []).flatMap((g) => g.cases);
const ALL_PLL_CASES: CfopCase[] = (CFOP_HANDBOOK.pll ?? []).flatMap((g) => g.cases);

function normalizeAlgKeepUOnTop(algorithm: string): string[] {
  const tokens = tokenizeMoves(algorithm);
  const c = createSolvedStickerCube();
  applyMoveSequence(c, tokens);
  if (c.U[4] === 'U') return tokens;
  // Find single rotation that restores original U center to U face
  const fixes = ['x', "x'", 'x2', 'z', "z'", 'z2'];
  for (const fix of fixes) {
    const test = cloneCube(c);
    applyMoveToken(test, fix);
    if (test.U[4] === 'U') {
      return [...tokens, fix];
    }
  }
  return tokens;
}

const NORMALIZED_OLL_ALGS = new Map<string, string[]>(
  ALL_OLL_CASES.map((c) => [c.id, normalizeAlgKeepUOnTop(c.algorithm)])
);
const NORMALIZED_PLL_ALGS = new Map<string, string[]>(
  ALL_PLL_CASES.map((c) => [c.id, normalizeAlgKeepUOnTop(c.algorithm)])
);

function getOllOrientationMask(c: StickerCube): string {
  const u = c.U[4];
  const bits: string[] = [];
  for (let i = 0; i < 9; i++) bits.push(c.U[i] === u ? '1' : '0');
  for (const f of ['F', 'R', 'B', 'L'] as Face[]) {
    for (let i = 0; i < 3; i++) bits.push(c[f][i] === u ? '1' : '0');
  }
  return bits.join('');
}

let ollLookupMap: Map<string, { ollCase: CfopCase; preAuf: string }> | null = null;

function ensureOllLookup(): Map<string, { ollCase: CfopCase; preAuf: string }> {
  if (ollLookupMap) return ollLookupMap;
  const map = new Map<string, { ollCase: CfopCase; preAuf: string }>();

  const preAufs = ['', 'U', "U'", 'U2'];
  const invAuf: Record<string, string> = { '': '', U: "U'", "U'": 'U', U2: 'U2' };

  for (const ollCase of ALL_OLL_CASES) {
    const algStr = (NORMALIZED_OLL_ALGS.get(ollCase.id) ?? tokenizeMoves(ollCase.algorithm)).join(' ');
    const invAlg = invertMoveSequence(algStr);
    for (const auf of preAufs) {
      const c = createSolvedStickerCube();
      applyMoveSequence(c, invAlg);
      if (auf) applyMoveToken(c, auf);
      const mask = getOllOrientationMask(c);
      if (!map.has(mask)) {
        map.set(mask, { ollCase, preAuf: invAuf[auf] });
      }
    }
  }

  ollLookupMap = map;
  return map;
}

function solveOllStage(cube: StickerCube): {
  moves: string[];
  ollCase: CfopCase | null;
  reasons: string[];
} {
  if (isOllSolved(cube)) {
    return { moves: [], ollCase: null, reasons: ['OLL Skip! Toàn bộ mặt U đã định hướng sẵn'] };
  }

  const lookup = ensureOllLookup();
  const mask = getOllOrientationMask(cube);
  const hit = lookup.get(mask);

  if (hit) {
    const normTokens = NORMALIZED_OLL_ALGS.get(hit.ollCase.id) ?? tokenizeMoves(hit.ollCase.algorithm);
    const seq = simplifyMoves([
      ...(hit.preAuf ? [hit.preAuf] : []),
      ...normTokens,
    ]);
    const test = cloneCube(cube);
    applyMoveSequence(test, seq);
    if (isOllSolved(test)) {
      const reasons = [`Nhận diện OLL ${hit.ollCase.code} (${hit.ollCase.label})`];
      if (hit.preAuf) {
        reasons.push(`Dùng pre-AUF (${hit.preAuf}) thay vì xoay cả khối cube`);
      } else {
        reasons.push('Đúng góc sẵn — bấm thẳng công thức không cần AUF');
      }
      return { moves: seq, ollCase: hit.ollCase, reasons };
    }
  }

  // Fallback brute check across all 57 OLLs x 4 AUFs (guarantees 100% match)
  for (const ollCase of ALL_OLL_CASES) {
    const normTokens = NORMALIZED_OLL_ALGS.get(ollCase.id) ?? tokenizeMoves(ollCase.algorithm);
    for (const preAuf of ['', 'U', "U'", 'U2']) {
      const test = cloneCube(cube);
      if (preAuf) applyMoveToken(test, preAuf);
      applyMoveSequence(test, normTokens);
      if (isOllSolved(test)) {
        const seq = simplifyMoves([
          ...(preAuf ? [preAuf] : []),
          ...normTokens,
        ]);
        return {
          moves: seq,
          ollCase,
          reasons: [
            `Nhận diện OLL ${ollCase.code}`,
            preAuf ? `Pre-AUF ${preAuf} thay vì xoay cube` : 'Đúng góc trực tiếp',
          ],
        };
      }
    }
  }

  return { moves: [], ollCase: null, reasons: ['Không khớp OLL chuẩn'] };
}

function solvePllStage(cube: StickerCube): {
  moves: string[];
  pllCase: CfopCase | null;
  reasons: string[];
} {
  // Check PLL skip (just AUF)
  for (const auf of ['', 'U', "U'", 'U2']) {
    const test = cloneCube(cube);
    if (auf) applyMoveToken(test, auf);
    if (isCubeSolved(test)) {
      return {
        moves: auf ? [auf] : [],
        pllCase: null,
        reasons: [auf ? `PLL Skip! Chỉ cần AUF cuối (${auf})` : 'PLL Skip hoàn toàn (0 bước)!'],
      };
    }
  }

  // Test all 21 PLLs x 4 pre-AUF x 4 post-AUF
  let best: { moves: string[]; pllCase: CfopCase; preAuf: string; postAuf: string } | null = null;

  for (const pllCase of ALL_PLL_CASES) {
    const algTokens = NORMALIZED_PLL_ALGS.get(pllCase.id) ?? tokenizeMoves(pllCase.algorithm);
    for (const preAuf of ['', 'U', "U'", 'U2']) {
      const test = cloneCube(cube);
      if (preAuf) applyMoveToken(test, preAuf);
      applyMoveSequence(test, algTokens);
      for (const postAuf of ['', 'U', "U'", 'U2']) {
        const check = postAuf ? cloneCube(test) : test;
        if (postAuf) applyMoveToken(check, postAuf);
        if (isCubeSolved(check)) {
          const seq = simplifyMoves([
            ...(preAuf ? [preAuf] : []),
            ...algTokens,
            ...(postAuf ? [postAuf] : []),
          ]);
          if (!best || countHtm(seq) < countHtm(best.moves)) {
            best = { moves: seq, pllCase, preAuf, postAuf };
          }
        }
      }
    }
  }

  if (best) {
    const reasons = [`Nhận diện PLL ${best.pllCase.code} (${best.pllCase.label})`];
    if (best.preAuf && best.postAuf) {
      reasons.push(`Tối ưu góc: pre-AUF ${best.preAuf} + post-AUF ${best.postAuf}`);
    } else if (best.preAuf) {
      reasons.push(`Pre-AUF ${best.preAuf} — không cần chỉnh tầng U sau khi bấm`);
    } else if (best.postAuf) {
      reasons.push(`Bấm trực tiếp + chốt AUF ${best.postAuf}`);
    } else {
      reasons.push('Góc hoàn hảo — không tốn bất kỳ bước AUF nào');
    }
    return { moves: best.moves, pllCase: best.pllCase, reasons };
  }

  return { moves: [], pllCase: null, reasons: ['Không khớp PLL chuẩn'] };
}

// ============================================================================
// 6. FULL CFOP BEST-PRACTICE PIPELINE (PHASE 1)
// ============================================================================

export function buildSetupMoves(scramble: string, inspectionMove = ''): string {
  // WCA scramble is White-U, Green-F. Our 3D/Lab solved state is Yellow-U, White-D, Blue-F.
  // Applying x2 <scramble> x2 brings WCA scramble into White-D CFOP orientation.
  const parts = ['x2', scramble.trim(), 'x2', inspectionMove.trim()].filter(Boolean);
  return parts.join(' ');
}

export function analyzeScrambleBestPractice(
  scramble: string,
  crossColorKey: CrossColorKey = 'white',
  selectedCrossIdx = 0
): CfopBestPracticeResult {
  const t0 = performance.now();
  const cleanScramble = tokenizeMoves(scramble).join(' ');
  const crossColor = CROSS_COLORS.find((c) => c.key === crossColorKey) ?? CROSS_COLORS[0];

  // Color neutral scan across all 6 faces
  const colorNeutralScan = CROSS_COLORS.map((col) => {
    const c = createSolvedStickerCube();
    applyMoveSequence(c, buildSetupMoves(cleanScramble, col.inspectionMove));
    const cands = solveCrossCandidates(c, col.key, col.inspectionMove, 1);
    const top = cands[0];
    return {
      color: col,
      bestMoves: top?.moves ?? '',
      moveCount: top?.moveCount ?? 0,
      ergoScore: top?.ergoScore ?? 100,
    };
  });

  // Main cube for chosen cross color
  const setupMoves = buildSetupMoves(cleanScramble, crossColor.inspectionMove);
  const cube = createSolvedStickerCube();
  applyMoveSequence(cube, setupMoves);

  // 1. Cross
  const crossCandidates = solveCrossCandidates(cube, crossColor.key, crossColor.inspectionMove, 3);
  const safeCrossIdx = Math.min(Math.max(0, selectedCrossIdx), Math.max(0, crossCandidates.length - 1));
  const chosenCross = crossCandidates[safeCrossIdx] ?? {
    moves: '',
    moveCount: 0,
    ergoScore: 100,
    tags: [],
    colorKey: crossColor.key,
    inspectionMove: crossColor.inspectionMove,
  };

  const stages: CfopStageStep[] = [];
  const fullTokens: string[] = [];

  const pushStage = (
    stage: CfopStageStep['stage'],
    label: string,
    tokens: string[],
    reasons: string[],
    extra?: { slot?: F2LSlotKey; caseCode?: string }
  ) => {
    const startStepIdx = fullTokens.length;
    fullTokens.push(...tokens);
    const endStepIdx = fullTokens.length;
    stages.push({
      stage,
      label,
      slot: extra?.slot,
      caseCode: extra?.caseCode,
      moves: tokens.join(' '),
      moveCount: countHtm(tokens),
      rotations: countRotations(tokens),
      startStepIdx,
      endStepIdx,
      reasons,
    });
  };

  const crossTokens = tokenizeMoves(chosenCross.moves);
  applyMoveSequence(cube, crossTokens);
  pushStage('cross', `Cross (${crossColor.label})`, crossTokens, chosenCross.tags);

  // 2. F2L (4 pairs, dynamically ordered by Best Practice score)
  const f2lStageKeys: Array<'f2l1' | 'f2l2' | 'f2l3' | 'f2l4'> = ['f2l1', 'f2l2', 'f2l3', 'f2l4'];
  let backSlotsFirst = false;

  for (let pairIdx = 0; pairIdx < 4; pairIdx++) {
    const solvedSlots = getSolvedF2LSlots(cube);
    const remaining = (['BL', 'BR', 'FL', 'FR'] as F2LSlotKey[]).filter(
      (s) => !solvedSlots.includes(s)
    );
    if (remaining.length === 0) break;

    const plans: F2LCandidatePlan[] = [];
    for (const slot of remaining) {
      const plan = evaluateF2LSlot(cube, slot, solvedSlots, pairIdx);
      if (plan) plans.push(plan);
    }

    if (plans.length === 0) break;
    plans.sort((a, b) => b.score - a.score);
    const chosen = plans[0];

    if (pairIdx < 2 && (chosen.slot === 'BL' || chosen.slot === 'BR')) {
      backSlotsFirst = true;
    }

    applyMoveSequence(cube, chosen.moves);
    pushStage(
      f2lStageKeys[pairIdx],
      `F2L #${pairIdx + 1} (Slot ${chosen.slot})`,
      chosen.moves,
      chosen.reasons,
      { slot: chosen.slot }
    );
  }

  // 3. OLL
  const ollRes = solveOllStage(cube);
  applyMoveSequence(cube, ollRes.moves);
  pushStage(
    'oll',
    ollRes.ollCase ? `OLL ${ollRes.ollCase.code}` : 'OLL Skip',
    ollRes.moves,
    ollRes.reasons,
    { caseCode: ollRes.ollCase?.code }
  );

  // 4. PLL
  const pllRes = solvePllStage(cube);
  applyMoveSequence(cube, pllRes.moves);
  pushStage(
    'pll',
    pllRes.pllCase ? `PLL ${pllRes.pllCase.code}` : 'PLL Skip',
    pllRes.moves,
    pllRes.reasons,
    { caseCode: pllRes.pllCase?.code }
  );

  const computeMs = Math.max(1, Math.round(performance.now() - t0));

  return {
    scramble: cleanScramble,
    crossColor,
    setupMoves,
    crossCandidates,
    selectedCrossIdx: safeCrossIdx,
    colorNeutralScan,
    stages,
    fullSolution: fullTokens.join(' '),
    totalHtm: countHtm(fullTokens),
    totalRotations: countRotations(fullTokens),
    solved: isCubeSolved(cube),
    backSlotsFirst,
    ollCase: ollRes.ollCase,
    pllCase: pllRes.pllCase,
    computeMs,
  };
}

// ============================================================================
// 7. PHASE 2: USER SOLVE RECONSTRUCTION & BEST-PRACTICE CRITIQUE
// ============================================================================

export function analyzeUserReconstruction(
  scramble: string,
  rawUserSolution: string,
  crossColorKey: CrossColorKey = 'white'
): UserReconAnalysis {
  const bestPracticeRef = analyzeScrambleBestPractice(scramble, crossColorKey, 0);
  const tokens = tokenizeMoves(rawUserSolution);
  const setupMoves = bestPracticeRef.setupMoves;

  const cube = createSolvedStickerCube();
  applyMoveSequence(cube, setupMoves);

  // Detect redundant consecutive same-face moves (e.g. U U, R R')
  const redundantPairs: string[] = [];
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i][0] === tokens[i - 1][0]) {
      redundantPairs.push(`${tokens[i - 1]} ${tokens[i]}`);
    }
  }

  let crossEnd = -1;
  const f2lMilestones: Array<{ idx: number; slot: F2LSlotKey }> = [];
  let ollEnd = -1;
  let pllEnd = -1;

  let prevSolvedSlots: F2LSlotKey[] = [];

  // Check if cross was already solved at step 0
  if (isCrossSolved(cube)) {
    crossEnd = 0;
    prevSolvedSlots = getSolvedF2LSlots(cube);
  }

  for (let i = 0; i < tokens.length; i++) {
    applyMoveToken(cube, tokens[i]);
    const step = i + 1;

    if (crossEnd === -1 && isCrossSolved(cube)) {
      crossEnd = step;
      prevSolvedSlots = getSolvedF2LSlots(cube);
      continue;
    }

    if (crossEnd !== -1 && f2lMilestones.length < 4 && isCrossSolved(cube)) {
      const nowSolved = getSolvedF2LSlots(cube);
      if (nowSolved.length > prevSolvedSlots.length) {
        for (const s of nowSolved) {
          if (!prevSolvedSlots.includes(s)) {
            f2lMilestones.push({ idx: step, slot: s });
          }
        }
        prevSolvedSlots = nowSolved;
      } else if (nowSolved.length < prevSolvedSlots.length) {
        // User temporarily broke a slot
        prevSolvedSlots = nowSolved;
      }
    }

    if (f2lMilestones.length >= 4 && ollEnd === -1 && isOllSolved(cube)) {
      ollEnd = step;
    }

    if (ollEnd !== -1 && pllEnd === -1 && isCubeSolved(cube)) {
      pllEnd = step;
    }
  }

  // Build phase segments
  const segments: ReconPhaseSegment[] = [];
  let cursor = 0;

  const addSeg = (
    stage: ReconPhaseSegment['stage'],
    label: string,
    endIdx: number,
    benchmarkMaxHtm?: number,
    slot?: F2LSlotKey
  ) => {
    const slice = tokens.slice(cursor, endIdx);
    const htm = countHtm(slice);
    const rotations = countRotations(slice);
    const bMoves = slice.filter((t) => t[0] === 'B').length;
    let status: ReconPhaseSegment['status'] = 'ok';
    if (benchmarkMaxHtm !== undefined) {
      if (htm <= benchmarkMaxHtm - 2 && rotations <= 1 && bMoves === 0) status = 'great';
      else if (htm > benchmarkMaxHtm || rotations >= 2 || bMoves >= 2) status = 'warn';
    }
    segments.push({
      stage,
      label,
      moves: slice.join(' '),
      htm,
      rotations,
      bMoves,
      startStepIdx: cursor,
      endStepIdx: endIdx,
      slot,
      benchmarkMaxHtm,
      status,
    });
    cursor = endIdx;
  };

  if (crossEnd !== -1) {
    addSeg('cross', 'Cross', crossEnd, 8);
  }
  const f2lKeys: Array<'f2l1' | 'f2l2' | 'f2l3' | 'f2l4'> = ['f2l1', 'f2l2', 'f2l3', 'f2l4'];
  for (let i = 0; i < Math.min(4, f2lMilestones.length); i++) {
    const m = f2lMilestones[i];
    if (m.idx >= cursor) {
      addSeg(f2lKeys[i], `F2L #${i + 1} (${m.slot})`, m.idx, 9, m.slot);
    }
  }
  if (ollEnd !== -1 && ollEnd >= cursor) {
    addSeg('oll', 'OLL', ollEnd, 11);
  }
  if (pllEnd !== -1 && pllEnd >= cursor) {
    addSeg('pll', 'PLL + AUF', pllEnd, 14);
  }
  if (cursor < tokens.length) {
    addSeg('unclassified', 'Phần còn lại', tokens.length);
  }

  const totalHtm = countHtm(tokens);
  const totalRotations = countRotations(tokens);
  const bMoveCount = tokens.filter((t) => t[0] === 'B').length;
  const solved = isCubeSolved(cube);
  const crossSolved = crossEnd !== -1;
  const f2lSolvedCount = f2lMilestones.length;
  const ollSolved = ollEnd !== -1;

  // Build actionable Best-Practice Critiques
  const critiques: ReconCritiqueItem[] = [];
  let score = 100;

  if (!solved) {
    score -= 25;
    critiques.push({
      severity: 'warn',
      phase: 'Tổng thể',
      title: 'Bài giải chưa hoàn tất khối Rubik',
      detail: crossSolved
        ? `Mới hoàn thành Cross và ${f2lSolvedCount}/4 cặp F2L${ollSolved ? ' + OLL' : ''}. Kiểm tra lại notation hoặc bước AUF cuối.`
        : 'Chưa hoàn thành Cross — kiểm tra xem bạn đã giữ đúng mặt đáy (Trắng ở D) chưa.',
    });
  }

  const crossSeg = segments.find((s) => s.stage === 'cross');
  const bpCrossHtm = bestPracticeRef.stages.find((s) => s.stage === 'cross')?.moveCount ?? 7;
  if (crossSeg) {
    if (crossSeg.htm > 8) {
      score -= Math.min(18, (crossSeg.htm - 8) * 4);
      critiques.push({
        severity: 'warn',
        phase: 'Cross',
        title: `Cross tốn ${crossSeg.htm} bước (chuẩn CFOP ≤ 8 bước)`,
        detail: `Bản Best Practice cho scramble này chỉ cần ${bpCrossHtm} bước. Hãy tận dụng kỹ thuật ghép cạnh tương đối rồi chỉnh D cuối.`,
      });
    } else if (crossSeg.htm <= bpCrossHtm + 1) {
      critiques.push({
        severity: 'good',
        phase: 'Cross',
        title: `Cross rất gọn (${crossSeg.htm} bước)`,
        detail: `Sát mức tối ưu (${bpCrossHtm} bước) — đủ chuẩn để nhắm mắt giải trọn trong 15s inspection.`,
      });
    }
    if (crossSeg.rotations > 0) {
      score -= crossSeg.rotations * 5;
      critiques.push({
        severity: 'tip',
        phase: 'Cross',
        title: `Có ${crossSeg.rotations} lần xoay cube trong Cross`,
        detail: 'Best practice là cố định góc cầm suốt giai đoạn Cross để chuyển thẳng vào F2L không bị khựng.',
      });
    }
  }

  const f2lSegs = segments.filter((s) => s.stage.startsWith('f2l'));
  const f2lHtm = f2lSegs.reduce((a, s) => a + s.htm, 0);
  const f2lRots = f2lSegs.reduce((a, s) => a + s.rotations, 0);
  if (f2lSegs.length === 4) {
    if (f2lHtm > 34) {
      score -= Math.min(18, (f2lHtm - 34) * 2);
      critiques.push({
        severity: 'warn',
        phase: 'F2L',
        title: `F2L hơi dài (${f2lHtm} bước — chuẩn ~28–32 bước)`,
        detail: 'Kiểm tra các cặp bị tốn > 9 bước ở bảng dưới để đổi sang công thức ghép cặp ngắn hơn.',
      });
    } else {
      critiques.push({
        severity: 'good',
        phase: 'F2L',
        title: `Hiệu suất F2L tốt (${f2lHtm} bước cho 4 cặp)`,
        detail: `Trung bình ${(f2lHtm / 4).toFixed(1)} bước/cặp — đúng chuẩn speedcubing nâng cao.`,
      });
    }

    if (f2lRots > 3) {
      score -= (f2lRots - 3) * 5;
      critiques.push({
        severity: 'warn',
        phase: 'F2L',
        title: `Xoay cube quá nhiều trong F2L (${f2lRots} lần)`,
        detail: 'Chuẩn CFOP là tối đa 2–3 lần xoay y/y\' cho cả 4 cặp. Tập chèn back-slot và dùng F\' U\' F cho cạnh xấu (Bad EO).',
      });
    }

    const firstTwoSlots = f2lSegs.slice(0, 2).map((s) => s.slot);
    if (!firstTwoSlots.includes('BL') && !firstTwoSlots.includes('BR')) {
      score -= 6;
      critiques.push({
        severity: 'tip',
        phase: 'F2L',
        title: 'Chưa ưu tiên giải slot sau (BL/BR) trước',
        detail: 'Bạn giải 2 slot trước (FR/FL) trước, khiến 2 cặp cuối nằm khuất phía sau — khó lookahead. Thử lấp BL/BR ở cặp #1–#2.',
      });
    } else {
      critiques.push({
        severity: 'good',
        phase: 'F2L',
        title: 'Kỷ luật Back-slot tốt',
        detail: 'Đã ưu tiên lấp slot sau (BL/BR) sớm, giữ mặt trước thoáng để lookahead mượt hơn.',
      });
    }
  }

  if (redundantPairs.length > 0) {
    score -= Math.min(12, redundantPairs.length * 4);
    critiques.push({
      severity: 'warn',
      phase: 'Hiệu suất',
      title: `Phát hiện ${redundantPairs.length} cụm bước dư / triệt tiêu nhau`,
      detail: `Ví dụ: ${redundantPairs.slice(0, 3).join(', ')}. Đây thường là dấu hiệu pause tìm mảnh (U-spam) khi lookahead chưa kịp.`,
    });
  }

  if (bMoveCount >= 3) {
    score -= Math.min(10, bMoveCount * 2);
    critiques.push({
      severity: 'tip',
      phase: 'Fingertrick',
      title: `Dùng ${bMoveCount} bước mặt B`,
      detail: 'Mặt B rất khó fingertrick ở tốc độ cao — cân nhắc đổi góc xoay y hoặc dùng r/f thay thế.',
    });
  }

  if (solved && totalHtm <= bestPracticeRef.totalHtm + 4) {
    critiques.push({
      severity: 'good',
      phase: 'Tổng thể',
      title: `Tổng số bước rất ấn tượng (${totalHtm} HTM)`,
      detail: `Ngang ngửa bản đề xuất Best Practice (${bestPracticeRef.totalHtm} HTM).`,
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade: UserReconAnalysis['grade'] =
    score >= 90 ? 'S' : score >= 78 ? 'A' : score >= 62 ? 'B' : 'C';

  return {
    scramble: bestPracticeRef.scramble,
    setupMoves,
    cleanedMoves: tokens.join(' '),
    totalHtm,
    totalRotations,
    bMoveCount,
    redundantPairs,
    solved,
    crossSolved,
    f2lSolvedCount,
    ollSolved,
    score,
    grade,
    segments,
    critiques,
    bestPracticeRef,
  };
}

// ============================================================================
// 8. INTERACTIVE CFOP BEST-PRACTICE CASE STUDIES (3D DEMO LESSONS)
// ============================================================================

export const CFOP_BEST_PRACTICE_LESSONS: BestPracticeLesson[] = [
  {
    id: 'cross-relative',
    phase: 'cross',
    title: 'Cross tương đối (Relative Cross + Chỉnh D cuối)',
    subtitle: 'Giảm ngay 2–3 bước Cross bằng cách ghép cạnh đúng thứ tự tương đối trước rồi chốt D ở bước cuối.',
    principle:
      'Đừng cố đưa từng cạnh về đúng màu tâm ngay lập tức. Chỉ cần đặt 4 cạnh đúng vị trí tương đối quanh mặt D (Đỏ bên phải Xanh dương, Cam đối diện Đỏ...) rồi xoay 1 bước D/D\'/D2 cuối cùng.',
    setupMoves: "x2 R' F' U2 L D' B2 R2 x2",
    badLabel: 'Cách thông thường (đưa từng cạnh về đúng tâm)',
    badMoves: "U' R2 F2 D' L2 D B2",
    badNote: 'Phải xoay mặt D qua lại nhiều lần để né cạnh đã làm, tốn nhịp và khó nhìn trước cặp F2L #1.',
    goodLabel: 'Best Practice (Ghép tương đối + chốt D cuối)',
    goodMoves: "R' F R D' L D",
    goodNote: 'Giữ nguyên góc cầm, ít regrip, tận dụng 1 bước D cuối căn chỉnh cả 4 cạnh cùng lúc.',
  },
  {
    id: 'f2l-backslot',
    phase: 'f2l',
    title: 'Ưu tiên lấp Back-Slot (BL / BR) trước',
    subtitle: 'Giữ 2 slot phía trước (FR / FL) trống càng lâu càng tốt để không phải xoay cube tìm mảnh.',
    principle:
      'Mắt bạn luôn nhìn rõ mặt F, R, U. Nếu lấp slot sau (BL/BR) trước, 2 cặp F2L cuối cùng sẽ nằm toàn bộ ở vùng nhìn thấy rõ → Lookahead không bị khựng.',
    setupMoves: "R' U2 R U R' U' R",
    badLabel: 'Xoay cả cube y2 để giải ở mặt trước',
    badMoves: "y2 L U L' U' L U2 L'",
    badNote: 'Mất thời gian xoay y2 (tốn ~0.4s) và làm mất dấu các mảnh đang theo dõi ở mặt trước.',
    goodLabel: 'Best Practice (Chèn thẳng vào Back-Right BR)',
    goodMoves: "R' U R U' R' U2 R",
    goodNote: 'Thuần R/U không xoay cube, giải xong mặt trước vẫn trống hoàn toàn cho Lookahead.',
  },
  {
    id: 'f2l-good-eo',
    phase: 'f2l',
    title: 'Chèn Rotationless bằng F/F\' thay vì xoay y',
    subtitle: 'Khi cạnh có hướng xấu (Bad EO) ở cặp cuối, một cú sledge/F-insert thường nhanh hơn xoay cube.',
    principle:
      'Mỗi lần xoay y/y\' tốn trung bình 0.25–0.35s + nguy cơ mất nhịp tay. Nếu là cặp F2L cuối cùng, ưu tiên chèn thẳng bằng F\' U\' F hoặc R\' F R F\' (còn giúp định hướng thêm cạnh OLL!).',
    setupMoves: "F' U F U' R U R'",
    badLabel: 'Xoay y\' để chuyển về R/U',
    badMoves: "y' L' U' L U L' U' L",
    badNote: 'Tốn 1 nhịp xoay cube và phải đổi tay trái.',
    goodLabel: 'Best Practice (Không xoay — kết thúc bằng F\' U\' F)',
    goodMoves: "R U' R' U F' U' F",
    goodNote: '0 cube rotation, tay phải giữ nguyên grip R/U rồi bấm ngón trỏ cho F\' cực mượt.',
  },
  {
    id: 'oll-pre-auf',
    phase: 'oll',
    title: 'Dùng Pre-AUF thay vì xoay cube ở OLL',
    subtitle: 'Không bao giờ xoay y/y\'/y2 để căn góc OLL — chỉ bấm U/U\'/U2 bằng 1 ngón trỏ.',
    principle:
      'Xoay U/U\' chỉ mất ~0.08s và giữ nguyên 2 tay ở vị trí home-grip. Tập nhìn nhanh 2 mặt (F + R) để quyết định pre-AUF ngay lúc hoàn tất F2L #4.',
    setupMoves: "U2 R U2 R' U' R U' R'",
    badLabel: 'Xoay cube y2 rồi mới bấm Antisune',
    badMoves: "y2 R U R' U R U2 R'",
    badNote: 'Tốn 1 lần xoay y2 (~0.4s) chỉ để căn góc.',
    goodLabel: 'Best Practice (Pre-AUF U2 + bấm trực tiếp)',
    goodMoves: "U2 R U R' U R U2 R'",
    goodNote: 'Búng U2 đôi bằng ngón trỏ + ngón giữa rồi vào thẳng công thức, tiết kiệm ~0.3s mỗi solve.',
  },
  {
    id: 'pll-auf-predict',
    phase: 'pll',
    title: 'Dự đoán AUF trước khi bấm PLL (No-Pause Finish)',
    subtitle: 'Nhìn trước màu khối 2x1 / Headlights để biết bước U cuối là gì ngay từ trước khi bấm PLL.',
    principle:
      'Thay vì bấm xong PLL mới dừng lại 0.3s nhìn xem phải xoay U hay U\', hãy neo vào 1 viên cố định của công thức (vd: với T-Perm, góc UFL không đổi vị trí) để biết trước AUF cuối.',
    setupMoves: "U' F R U' R' U' R U R' F' R U R' U' R' F R F' U2",
    badLabel: 'Xoay y\' tìm đúng góc rồi mới căn lại sau',
    badMoves: "y' R U R' U' R' F R2 U' R' U' R U R' F' U'",
    badNote: 'Mất nhịp vì cube rotation ngay trước PLL.',
    goodLabel: 'Best Practice (Pre-AUF U2 + T-Perm + chốt U)',
    goodMoves: "U2 R U R' U' R' F R2 U' R' U' R U R' F' U",
    goodNote: 'Không xoay cube, kết thúc dứt khoát bằng 1 cú búng U liền mạch vào thời điểm đập timer.',
  },
];
