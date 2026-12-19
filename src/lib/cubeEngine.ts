// Exact 3x3x3 Rubik's Cube Simulator (54 stickers) + WCA Scramble Generator

export type FaceKey = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export type CubeState = Record<FaceKey, FaceKey[]>;

const FACES: FaceKey[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const AXIS = [0, 0, 1, 1, 2, 2];
const MODIFIERS = ['', "'", '2'];

export const FACE_COLORS: Record<FaceKey, string> = {
  U: '#ffffff', // White
  D: '#facc15', // Yellow
  F: '#22c55e', // Green
  B: '#3b82f6', // Blue
  L: '#f97316', // Orange
  R: '#ef4444', // Red
};

export function generateScramble3x3(length = 20): string {
  const moves: string[] = [];
  let lastFace = -1;
  let secondLastFace = -1;

  while (moves.length < length) {
    const face = Math.floor(Math.random() * FACES.length);
    if (face === lastFace) continue;
    if (secondLastFace !== -1 && AXIS[face] === AXIS[lastFace] && face === secondLastFace) continue;

    const mod = MODIFIERS[Math.floor(Math.random() * MODIFIERS.length)];
    moves.push(FACES[face] + mod);
    secondLastFace = lastFace;
    lastFace = face;
  }

  return moves.join(' ');
}

export function createSolvedCube(): CubeState {
  return {
    U: Array(9).fill('U'),
    R: Array(9).fill('R'),
    F: Array(9).fill('F'),
    D: Array(9).fill('D'),
    L: Array(9).fill('L'),
    B: Array(9).fill('B'),
  };
}

function rotateFaceCW(f: FaceKey[]): FaceKey[] {
  return [f[6], f[3], f[0], f[7], f[4], f[1], f[8], f[5], f[2]];
}

function applySingleCW(c: CubeState, face: FaceKey): void {
  c[face] = rotateFaceCW(c[face]);
  let t: FaceKey[];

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

export function applyScramble(scramble: string): CubeState {
  const cube = createSolvedCube();
  const tokens = scramble.trim().split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    const face = token[0] as FaceKey;
    if (!['U', 'R', 'F', 'D', 'L', 'B'].includes(face)) continue;
    const mod = token.slice(1);
    const turns = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    for (let i = 0; i < turns; i++) {
      applySingleCW(cube, face);
    }
  }

  return cube;
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  const totalSeconds = ms / 1000;
  if (totalSeconds >= 60) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = (totalSeconds - mins * 60).toFixed(2).padStart(5, '0');
    return `${mins}:${secs}`;
  }
  return totalSeconds.toFixed(2);
}

export function formatSolveDisplay(effectiveMs: number | null, penalty: string): string {
  if (penalty === 'DNF' || effectiveMs === null) return 'DNF';
  const base = formatMs(effectiveMs);
  return penalty === 'PLUS2' ? `${base}+` : base;
}

export function formatAverageDisplay(valueMs: number | null | undefined, isDnf?: boolean): string {
  if (isDnf) return 'DNF';
  return formatMs(valueMs);
}
