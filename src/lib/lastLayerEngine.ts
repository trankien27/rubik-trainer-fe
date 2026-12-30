// Exact 3x3x3 Simulator supporting standard, wide (r/l/u/d/f/b/Rw...), slice (M/E/S), and rotation (x/y/z) moves.
// Used to render mathematically exact 2D Top-Down Last Layer (OLL / PLL / ZBLL) recognition diagrams.

export type LlFace = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export type LlCubeState = Record<LlFace, LlFace[]>;

// Standard Last-Layer solving colors (Yellow on Top, White on Bottom, Green Front, Red Right, Blue Back, Orange Left)
export const LL_COLORS: Record<LlFace, string> = {
  U: '#facc15', // Yellow (Top)
  D: '#f8fafc', // White (Bottom)
  F: '#22c55e', // Green (Front)
  R: '#ef4444', // Red (Right)
  B: '#3b82f6', // Blue (Back)
  L: '#f97316', // Orange (Left)
};

function createSolved(): LlCubeState {
  return {
    U: Array<LlFace>(9).fill('U'),
    R: Array<LlFace>(9).fill('R'),
    F: Array<LlFace>(9).fill('F'),
    D: Array<LlFace>(9).fill('D'),
    L: Array<LlFace>(9).fill('L'),
    B: Array<LlFace>(9).fill('B'),
  };
}

function rotCW(f: LlFace[]): LlFace[] {
  return [f[6], f[3], f[0], f[7], f[4], f[1], f[8], f[5], f[2]];
}

function rotCCW(f: LlFace[]): LlFace[] {
  return [f[2], f[5], f[8], f[1], f[4], f[7], f[0], f[3], f[6]];
}

function rot180(f: LlFace[]): LlFace[] {
  return [f[8], f[7], f[6], f[5], f[4], f[3], f[2], f[1], f[0]];
}

function applyFaceCW(c: LlCubeState, face: LlFace): void {
  c[face] = rotCW(c[face]);
  let t: LlFace[];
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

// Slice moves: M follows L, E follows D, S follows F
function applySliceCW(c: LlCubeState, slice: 'M' | 'E' | 'S'): void {
  let t: LlFace[];
  if (slice === 'M') {
    t = [c.U[1], c.U[4], c.U[7]];
    [c.U[1], c.U[4], c.U[7]] = [c.B[7], c.B[4], c.B[1]];
    [c.B[7], c.B[4], c.B[1]] = [c.D[1], c.D[4], c.D[7]];
    [c.D[1], c.D[4], c.D[7]] = [c.F[1], c.F[4], c.F[7]];
    [c.F[1], c.F[4], c.F[7]] = t;
  } else if (slice === 'E') {
    t = [c.F[3], c.F[4], c.F[5]];
    [c.F[3], c.F[4], c.F[5]] = [c.L[3], c.L[4], c.L[5]];
    [c.L[3], c.L[4], c.L[5]] = [c.B[3], c.B[4], c.B[5]];
    [c.B[3], c.B[4], c.B[5]] = [c.R[3], c.R[4], c.R[5]];
    [c.R[3], c.R[4], c.R[5]] = t;
  } else {
    t = [c.U[3], c.U[4], c.U[5]];
    [c.U[3], c.U[4], c.U[5]] = [c.L[7], c.L[4], c.L[1]];
    [c.L[7], c.L[4], c.L[1]] = [c.D[5], c.D[4], c.D[3]];
    [c.D[5], c.D[4], c.D[3]] = [c.R[1], c.R[4], c.R[7]];
    [c.R[1], c.R[4], c.R[7]] = t;
  }
}

// Whole-cube rotations: x follows R, y follows U, z follows F
function applyRotationCW(c: LlCubeState, axis: 'x' | 'y' | 'z'): void {
  if (axis === 'x') {
    const oldU = c.U;
    c.U = c.F;
    c.F = c.D;
    c.D = rot180(c.B);
    c.B = rot180(oldU);
    c.R = rotCW(c.R);
    c.L = rotCCW(c.L);
  } else if (axis === 'y') {
    const oldF = c.F;
    c.F = c.R;
    c.R = c.B;
    c.B = c.L;
    c.L = oldF;
    c.U = rotCW(c.U);
    c.D = rotCCW(c.D);
  } else {
    const oldU = c.U;
    c.U = rotCW(c.L);
    c.L = rotCW(c.D);
    c.D = rotCW(c.R);
    c.R = rotCW(oldU);
    c.F = rotCW(c.F);
    c.B = rotCCW(c.B);
  }
}

function applyTokenCW(c: LlCubeState, base: string): void {
  switch (base) {
    case 'U':
    case 'R':
    case 'F':
    case 'D':
    case 'L':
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

interface ParsedMove {
  base: string;
  turns: number; // 1, 2, 3
}

function parseAlgorithm(alg: string): ParsedMove[] {
  const parts = alg
    .replace(/[()\[\],]/g, ' ')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: ParsedMove[] = [];
  for (const raw of parts) {
    // Support Rw/Lw/Uw/Dw/Fw/Bw -> r/l/u/d/f/b and X/Y/Z -> x/y/z
    let tok = raw;
    if (/^[RLUDFB]w/.test(tok)) {
      tok = tok[0].toLowerCase() + tok.slice(2);
    } else if (/^[XYZ]/.test(tok)) {
      tok = tok[0].toLowerCase() + tok.slice(1);
    }
    const m = tok.match(/^([RLUDFBrludfbMESxyz])(2'?|'|2)?$/);
    if (!m) continue;
    const base = m[1];
    const mod = m[2] ?? '';
    const turns = mod === '2' || mod === "2'" ? 2 : mod === "'" ? 3 : 1;
    out.push({ base, turns });
  }
  return out;
}

function normalizeYellowToTop(c: LlCubeState): void {
  if (c.U[4] === 'U') return;
  if (c.F[4] === 'U') {
    applyRotationCW(c, 'x');
  } else if (c.B[4] === 'U') {
    applyRotationCW(c, 'x');
    applyRotationCW(c, 'x');
    applyRotationCW(c, 'x');
  } else if (c.D[4] === 'U') {
    applyRotationCW(c, 'x');
    applyRotationCW(c, 'x');
  } else if (c.L[4] === 'U') {
    applyRotationCW(c, 'z');
  } else if (c.R[4] === 'U') {
    applyRotationCW(c, 'z');
    applyRotationCW(c, 'z');
    applyRotationCW(c, 'z');
  }
}

export interface LastLayerStickers {
  /** U face 3x3 (0=ULB .. 8=URF) */
  u: LlFace[];
  /** Top strip (Back face, left-to-right: B2, B1, B0) */
  top: [LlFace, LlFace, LlFace];
  /** Bottom strip (Front face, left-to-right: F0, F1, F2) */
  bottom: [LlFace, LlFace, LlFace];
  /** Left strip (Left face, top-to-bottom: L0, L1, L2) */
  left: [LlFace, LlFace, LlFace];
  /** Right strip (Right face, top-to-bottom: R2, R1, R0) */
  right: [LlFace, LlFace, LlFace];
}

const CACHE = new Map<string, LastLayerStickers>();

/**
 * Computes the exact Last-Layer state BEFORE executing `algorithm`
 * by applying `inverse(algorithm)` to a solved cube (U=Yellow).
 */
export function computeLastLayerCase(algorithm: string): LastLayerStickers {
  const cached = CACHE.get(algorithm);
  if (cached) return cached;

  const cube = createSolved();
  const moves = parseAlgorithm(algorithm);

  // Apply inverse(algorithm)
  for (let i = moves.length - 1; i >= 0; i--) {
    const { base, turns } = moves[i];
    const invTurns = (4 - turns) % 4;
    for (let t = 0; t < invTurns; t++) {
      applyTokenCW(cube, base);
    }
  }

  normalizeYellowToTop(cube);

  const result: LastLayerStickers = {
    u: cube.U,
    top: [cube.B[2], cube.B[1], cube.B[0]],
    bottom: [cube.F[0], cube.F[1], cube.F[2]],
    left: [cube.L[0], cube.L[1], cube.L[2]],
    right: [cube.R[2], cube.R[1], cube.R[0]],
  };
  CACHE.set(algorithm, result);
  return result;
}
