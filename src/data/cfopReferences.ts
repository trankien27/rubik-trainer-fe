import { CFOP_HANDBOOK, type CfopCategoryKey } from './cfopHandbook';

export interface CfopAltAlgorithm {
  algorithm: string;
  label: string;
}

export interface CfopVideoRef {
  videoId: string;
  startSec: number;
  channel: string;
  title: string;
  /** 'case' = jumps to exact case timestamp; 'group' = jumps to exact group chapter */
  matchLevel: 'case' | 'group';
}

export interface CfopCaseReference {
  standardCode?: string;
  altAlgorithms: CfopAltAlgorithm[];
  video: CfopVideoRef;
  secondaryVideo?: CfopVideoRef;
}

const YT_CUBEHEAD_PLL = 'QVXKNAjl_0k'; // Full PLL: Algs & Finger Tricks [My Algs 2025]
const YT_JPERM_PLL = '9r_HqG4zSbk'; // [New] Rubik's Cube: All 21 PLL Algorithms & Finger Tricks
const YT_JPERM_OLL = 'vU6HsK3hvQs'; // [New] Rubik's Cube: All 57 OLL Algorithms & Finger Tricks
const YT_CUBEHEAD_OLL = 'Q947zZRYMdg'; // Full OLL: Algs & Finger Tricks [My Algs 2025]
const YT_CUBEHEAD_F2L = '3tYj-9f4dA0'; // All Standard F2L Cases [Intuitive F2L Mastery]

// Exact per-case timestamps (CubeHead 2025) + group timestamps (J Perm) + speedcubing alt algorithms for all 21 PLLs
const PLL_CASE_REFS: Record<string, CfopCaseReference> = {
  'pll-U1': {
    standardCode: 'Ua',
    altAlgorithms: [
      { label: 'M-slice (nhanh)', algorithm: "M2 U M U2 M' U M2" },
      { label: '2-Gen RU', algorithm: "R U' R U R U R U' R' U' R2" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 20,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Ua Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 16,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Edges Only',
      matchLevel: 'group',
    },
  },
  'pll-U2': {
    standardCode: 'Ub',
    altAlgorithms: [
      { label: 'M-slice (nhanh)', algorithm: "M2 U' M U2 M' U' M2" },
      { label: '2-Gen RU', algorithm: "R2 U R U R' U' R' U' R' U R'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 55,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Ub Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 16,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Edges Only',
      matchLevel: 'group',
    },
  },
  'pll-H': {
    standardCode: 'H',
    altAlgorithms: [
      { label: "U' (tay trái flick)", algorithm: "M2 U' M2 U2 M2 U' M2" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 96,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — H Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 16,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Edges Only',
      matchLevel: 'group',
    },
  },
  'pll-Z': {
    standardCode: 'Z',
    altAlgorithms: [
      { label: 'MU tiêu chuẩn (U)', algorithm: "M' U M2 U M2 U M' U2 M2" },
      { label: 'MU tiêu chuẩn (U\')', algorithm: "M' U' M2 U' M2 U' M' U2 M2" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 124,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Z Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 16,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Edges Only',
      matchLevel: 'group',
    },
  },
  'pll-A1': {
    standardCode: 'Aa',
    altAlgorithms: [
      { label: 'x RUD (chuẩn thi đấu)', algorithm: "x R' U R' D2 R U' R' D2 R2 x'" },
      { label: 'x LUD (đổi góc)', algorithm: "x L2 D2 L' U' L D2 L' U L' x'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 163,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Aa Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 100,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Corners Only',
      matchLevel: 'group',
    },
  },
  'pll-A2': {
    standardCode: 'Ab',
    altAlgorithms: [
      { label: 'x RUD (chuẩn thi đấu)', algorithm: "x R2 D2 R U R' D2 R U' R x'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 201,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Ab Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 100,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Corners Only',
      matchLevel: 'group',
    },
  },
  'pll-E': {
    standardCode: 'E',
    altAlgorithms: [
      { label: 'x\' RUD (J Perm)', algorithm: "x' R U' R' D R U R' D' R U R' D R U' R' D' x" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 228,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — E Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 100,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Corners Only',
      matchLevel: 'group',
    },
  },
  'pll-T': {
    standardCode: 'T',
    altAlgorithms: [
      { label: 'RUF (chuẩn)', algorithm: "R U R' U' R' F R2 U' R' U' R U R' F'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 289,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — T Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 168,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Adjacent Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-F': {
    standardCode: 'F',
    altAlgorithms: [
      { label: 'RUF chuẩn (setup T)', algorithm: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 331,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — F Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 168,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Adjacent Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-J1': {
    standardCode: 'Jb',
    altAlgorithms: [
      { label: 'RUF (chuẩn nhanh nhất)', algorithm: "R U R' F' R U R' U' R' F R2 U' R' U'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 370,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Jb Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 168,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Adjacent Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-J2': {
    standardCode: 'Ja',
    altAlgorithms: [
      { label: 'x R2 F (không B, siêu nhanh)', algorithm: "x R2 F R F' R U2 r' U r U2 x'" },
      { label: 'Tay trái (gương Jb)', algorithm: "L' U' L F L' U' L U L F' L2 U L" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 413,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Ja Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 168,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Adjacent Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-R2': {
    standardCode: 'Ra',
    altAlgorithms: [
      { label: 'RUD (J Perm)', algorithm: "R U' R' U' R U R D R' U' R D' R' U2 R'" },
      { label: 'RUF (dễ học)', algorithm: "R U R' F' R U2 R' U2 R' F R U R U2 R'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 443,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Ra Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 168,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Adjacent Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-R1': {
    standardCode: 'Rb',
    altAlgorithms: [
      { label: 'RUF (chuẩn thi đấu)', algorithm: "R' U2 R U2 R' F R U R' U' R' F' R2" },
      { label: 'RUD thay thế', algorithm: "R' U2 R' D' R U' R' D R U R U' R' U' R" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 485,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Rb Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 168,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Adjacent Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-Y': {
    standardCode: 'Y',
    altAlgorithms: [
      { label: 'RUF (chuẩn)', algorithm: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 527,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Y Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 273,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Diagonal Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-N1': {
    standardCode: 'Na',
    altAlgorithms: [
      { label: 'RUD wide (nhanh)', algorithm: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'" },
      { label: 'rUD (không đổi grip)', algorithm: "r' D r U2 r' D' r U2 r' D r U2 r' D' r" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 566,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Na Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 273,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Diagonal Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-N2': {
    standardCode: 'Nb',
    altAlgorithms: [
      { label: 'RUF (không B, phổ biến)', algorithm: "R' U R U' R' F' U' F R U R' F R' F' R U' R" },
      { label: 'rDF (siêu nhanh)', algorithm: "r' D' F r U' r' F' D r2 U r' U' r' F r F'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 609,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Nb Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 273,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Diagonal Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-V': {
    standardCode: 'V',
    altAlgorithms: [
      { label: 'RUD (không xoay cube y)', algorithm: "R' U R' U' R D' R' D R' U D' R2 U' R2 D R2" },
      { label: 'RUF hiện đại', algorithm: "R' U R U' R' f' U' R U2 R' U' R U' R' f R" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 654,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — V Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 273,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — Diagonal Corner Swap',
      matchLevel: 'group',
    },
  },
  'pll-G1': {
    standardCode: 'Ga',
    altAlgorithms: [
      { label: 'RUD (chuẩn hiện đại)', algorithm: "R2 U R' U R' U' R U' R2 U' D R' U R D'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 709,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Ga Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 353,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — G Perms',
      matchLevel: 'group',
    },
  },
  'pll-G2': {
    standardCode: 'Gb',
    altAlgorithms: [
      { label: 'RUD (chuẩn hiện đại)', algorithm: "R' U' R U D' R2 U R' U R U' R U' R2 D" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 740,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Gb Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 353,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — G Perms',
      matchLevel: 'group',
    },
  },
  'pll-G3': {
    standardCode: 'Gc',
    altAlgorithms: [
      { label: 'RUD (chuẩn hiện đại)', algorithm: "R2 U' R U' R U R' U R2 U D' R U' R' D" },
      { label: 'Wide u (J Perm)', algorithm: "R2 u' R U' R U R' u R2 f R' f'" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 775,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Gc Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 353,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — G Perms',
      matchLevel: 'group',
    },
  },
  'pll-G4': {
    standardCode: 'Gd',
    altAlgorithms: [
      { label: 'RUD (chuẩn hiện đại)', algorithm: "R U R' U' D R2 U' R U' R' U R' U R2 D'" },
      { label: 'Wide u (J Perm)', algorithm: "R U R' y' R2 u' R U' R' U R' u R2" },
    ],
    video: {
      videoId: YT_CUBEHEAD_PLL,
      startSec: 807,
      channel: 'CubeHead',
      title: 'Full PLL Fingertricks — Gd Perm',
      matchLevel: 'case',
    },
    secondaryVideo: {
      videoId: YT_JPERM_PLL,
      startSec: 353,
      channel: 'J Perm',
      title: 'All 21 PLL Fingertricks — G Perms',
      matchLevel: 'group',
    },
  },
};

// OLL group chapter mappings (J Perm primary + CubeHead 2025 secondary)
const OLL_GROUP_VIDEOS: Record<string, { primary: CfopVideoRef; secondary: CfopVideoRef }> = {
  'oll-1': {
    primary: { videoId: YT_JPERM_OLL, startSec: 8, channel: 'J Perm', title: 'All 57 OLL — All Edges Oriented (Cross)', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 18, channel: 'CubeHead', title: 'Full OLL 2025 — Cross', matchLevel: 'group' },
  },
  'oll-2': {
    primary: { videoId: YT_JPERM_OLL, startSec: 653, channel: 'J Perm', title: 'All 57 OLL — No Edges Oriented (Dot)', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 1099, channel: 'CubeHead', title: 'Full OLL 2025 — Dot', matchLevel: 'group' },
  },
  'oll-3': {
    primary: { videoId: YT_JPERM_OLL, startSec: 528, channel: 'J Perm', title: 'All 57 OLL — I Shapes (Line)', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 812, channel: 'CubeHead', title: 'Full OLL 2025 — Line', matchLevel: 'group' },
  },
  'oll-4': {
    primary: { videoId: YT_JPERM_OLL, startSec: 390, channel: 'J Perm', title: 'All 57 OLL — Small L Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 916, channel: 'CubeHead', title: 'Full OLL 2025 — L Shapes', matchLevel: 'group' },
  },
  'oll-5': {
    primary: { videoId: YT_JPERM_OLL, startSec: 172, channel: 'J Perm', title: 'All 57 OLL — Square Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 191, channel: 'CubeHead', title: 'Full OLL 2025 — Block/Square', matchLevel: 'group' },
  },
  'oll-6': {
    primary: { videoId: YT_JPERM_OLL, startSec: 315, channel: 'J Perm', title: 'All 57 OLL — Lightning Bolts', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 280, channel: 'CubeHead', title: 'Full OLL 2025 — Lightning', matchLevel: 'group' },
  },
  'oll-7': {
    primary: { videoId: YT_JPERM_OLL, startSec: 236, channel: 'J Perm', title: 'All 57 OLL — Fish Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 555, channel: 'CubeHead', title: 'Full OLL 2025 — Fish', matchLevel: 'group' },
  },
  'oll-8': {
    primary: { videoId: YT_JPERM_OLL, startSec: 288, channel: 'J Perm', title: 'All 57 OLL — C Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 492, channel: 'CubeHead', title: 'Full OLL 2025 — C Shapes', matchLevel: 'group' },
  },
  'oll-9': {
    primary: { videoId: YT_JPERM_OLL, startSec: 472, channel: 'J Perm', title: 'All 57 OLL — Knight Move / Big L', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 687, channel: 'CubeHead', title: 'Full OLL 2025 — Hook / Knight', matchLevel: 'group' },
  },
  'oll-10': {
    primary: { videoId: YT_JPERM_OLL, startSec: 193, channel: 'J Perm', title: 'All 57 OLL — P Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 413, channel: 'CubeHead', title: 'Full OLL 2025 — P Shapes', matchLevel: 'group' },
  },
  'oll-11': {
    primary: { videoId: YT_JPERM_OLL, startSec: 120, channel: 'J Perm', title: 'All 57 OLL — T Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 160, channel: 'CubeHead', title: 'Full OLL 2025 — T Shapes', matchLevel: 'group' },
  },
  'oll-12': {
    primary: { videoId: YT_JPERM_OLL, startSec: 143, channel: 'J Perm', title: 'All 57 OLL — W Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 643, channel: 'CubeHead', title: 'Full OLL 2025 — W Shapes', matchLevel: 'group' },
  },
  'oll-13': {
    primary: { videoId: YT_JPERM_OLL, startSec: 588, channel: 'J Perm', title: 'All 57 OLL — Awkward / Z Shapes', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 1001, channel: 'CubeHead', title: 'Full OLL 2025 — Awkward', matchLevel: 'group' },
  },
  'oll-14': {
    primary: { videoId: YT_JPERM_OLL, startSec: 95, channel: 'J Perm', title: 'All 57 OLL — All Corners Oriented', matchLevel: 'group' },
    secondary: { videoId: YT_CUBEHEAD_OLL, startSec: 243, channel: 'CubeHead', title: 'Full OLL 2025 — Edges Only', matchLevel: 'group' },
  },
};

// Speedcubing / J Perm fingertrick alt algorithms for OLL cases where CubingCompass uses B/y/d or slower grips
const OLL_ALT_ALGS: Record<string, { standardCode?: string; alts: CfopAltAlgorithm[] }> = {
  'oll-CR1': { standardCode: 'OLL 21', alts: [{ label: 'J Perm (2-Gen)', algorithm: "R U R' U R U' R' U R U2 R'" }] },
  'oll-CR2': { standardCode: 'OLL 22', alts: [{ label: 'J Perm', algorithm: "R U2 R2 U' R2 U' R2 U2 R" }] },
  'oll-CR3': { standardCode: 'OLL 27', alts: [{ label: 'Sune (2-Gen RU)', algorithm: "R U R' U R U2 R'" }] },
  'oll-CR4': { standardCode: 'OLL 26', alts: [{ label: 'Antisune (2-Gen RU)', algorithm: "R U2 R' U' R U' R'" }] },
  'oll-CR5': { standardCode: 'OLL 23', alts: [{ label: 'Headlights (J Perm)', algorithm: "R2 D R' U2 R D' R' U2 R'" }] },
  'oll-CR6': { standardCode: 'OLL 24', alts: [{ label: 'Chameleon (J Perm)', algorithm: "r U R' U' r' F R F'" }] },
  'oll-CR7': { standardCode: 'OLL 25', alts: [{ label: 'Bowtie (không L)', algorithm: "F R' F' r U R U' r'" }] },
  'oll-PT2': { standardCode: 'OLL 2', alts: [{ label: 'J Perm (L-F)', algorithm: "r U r' U2 r U2 R' U2 R U' r'" }] },
  'oll-PT3': { standardCode: 'OLL 3', alts: [{ label: 'J Perm (wide r)', algorithm: "r' R2 U R' U r U2 r' U M'" }] },
  'oll-PT4': { standardCode: 'OLL 4', alts: [{ label: 'J Perm (wide l)', algorithm: "M U' r U2 r' U' R U' R' M'" }] },
  'oll-PT5': { standardCode: 'OLL 17', alts: [{ label: 'J Perm (ngắn hơn)', algorithm: "F R' F' R2 r' U R U' R' U' M'" }] },
  'oll-PT6': { standardCode: 'OLL 18', alts: [{ label: 'J Perm (wide r)', algorithm: "r U R' U R U2 r2 U' R U' R' U2 r" }] },
  'oll-PT7': { standardCode: 'OLL 19', alts: [{ label: 'J Perm', algorithm: "r' R U R U R' U' M' R' F R F'" }] },
  'oll-PT8': { standardCode: 'OLL 20', alts: [{ label: 'J Perm (MU)', algorithm: "r U R' U' M2 U R U' R' U' M'" }] },
  'oll-LN1': { standardCode: 'OLL 52', alts: [{ label: 'J Perm (không d)', algorithm: "R' F' U' F U' R U R' U R" }] },
  'oll-LN2': { standardCode: 'OLL 55', alts: [{ label: 'J Perm (không y/d)', algorithm: "R' F U R U' R2 F' R2 U R' U' R" }] },
  'oll-LN3': { standardCode: 'OLL 51', alts: [{ label: 'J Perm (F-sexy-F\')', algorithm: "F U R U' R' U R U' R' F'" }] },
  'oll-LN4': { standardCode: 'OLL 56', alts: [{ label: 'J Perm (không x)', algorithm: "r U r' U R U' R' U R U' M' U' r'" }] },
  'oll-SL2': { standardCode: 'OLL 47', alts: [{ label: 'J Perm (không y)', algorithm: "F R' F' R U2 R U' R' U R U2 R'" }] },
  'oll-SL3': { standardCode: 'OLL 48', alts: [{ label: 'J Perm (tay phải)', algorithm: "F R U R' U' R U R' U' F'" }] },
  'oll-SL5': { standardCode: 'OLL 49', alts: [{ label: 'J Perm (không B, siêu nhanh)', algorithm: "r U' r2 U r2 U r2 U' r" }] },
  'oll-SL6': { standardCode: 'OLL 50', alts: [{ label: 'J Perm (wide r)', algorithm: "r' U r2 U' r2 U' r2 U r'" }] },
  'oll-SZ1': { standardCode: 'OLL 7', alts: [{ label: 'Fat Sune (J Perm)', algorithm: "r U R' U R U2 r'" }] },
  'oll-SZ2': { standardCode: 'OLL 12', alts: [{ label: 'J Perm (M\')', algorithm: "M' R' U' R U' R' U2 R U' R r'" }] },
  'oll-SZ3': { standardCode: 'OLL 39', alts: [{ label: 'J Perm (không y)', algorithm: "f' L F L' U' L' U L S" }] },
  'oll-SZ4': { standardCode: 'OLL 10', alts: [{ label: 'J Perm (không B)', algorithm: "R U R' U R' F R F' R U2 R'" }] },
  'oll-SZ5': { standardCode: 'OLL 8', alts: [{ label: 'Fat Antisune (J Perm)', algorithm: "l' U' L U' L' U2 l" }] },
  'oll-SZ6': { standardCode: 'OLL 11', alts: [{ label: 'J Perm (S-move)', algorithm: "r U R' U R' F R F' R U2 r'" }] },
  'oll-SZ7': { standardCode: 'OLL 40', alts: [{ label: 'J Perm (không y)', algorithm: "R' F R U R' U' F' U R" }] },
  'oll-SZ8': { standardCode: 'OLL 9', alts: [{ label: 'J Perm (không B)', algorithm: "R U R' U' R' F R2 U R' U' F'" }] },
  'oll-FSH1': { standardCode: 'OLL 37', alts: [{ label: 'J Perm (sledge + sexy)', algorithm: "F R' F' R U R U' R'" }] },
  'oll-FSH2': { standardCode: 'OLL 35', alts: [{ label: 'J Perm (không B, tay phải)', algorithm: "R U2 R2 F R F' R U2 R'" }] },
  'oll-FSH3': { standardCode: 'OLL 9/10', alts: [{ label: 'Không xoay y x', algorithm: "R U R' U' R' F R2 U R' U' F'" }] },
  'oll-FSH4': { standardCode: 'OLL 13', alts: [{ label: 'J Perm (không xoay y x)', algorithm: "F U R U' R2 F' R U R U' R'" }] },
  'oll-C1': { standardCode: 'OLL 46', alts: [{ label: 'J Perm (không y, tay phải)', algorithm: "R' U' R' F R F' U R" }] },
  'oll-C2': { standardCode: 'OLL 34', alts: [{ label: 'J Perm (wide f)', algorithm: "f R f' U' r' U' R U M'" }] },
  'oll-L1': { standardCode: 'OLL 14', alts: [{ label: 'J Perm (không y)', algorithm: "R' F R U R' F' R F U' F'" }] },
  'oll-L2': { standardCode: 'OLL 16', alts: [{ label: 'J Perm (không B)', algorithm: "r U r' R U R' U' r U' r'" }] },
  'oll-L3': { standardCode: 'OLL 13', alts: [{ label: 'J Perm (không y)', algorithm: "F U R U' R2 F' R U R U' R'" }] },
  'oll-L4': { standardCode: 'OLL 15', alts: [{ label: 'J Perm (không B)', algorithm: "l' U' l L' U' L U l' U l" }] },
  'oll-P2': { standardCode: 'OLL 32', alts: [{ label: 'J Perm (không d)', algorithm: "S R U R' U' R' F R f'" }] },
  'oll-P3': { standardCode: 'OLL 43', alts: [{ label: 'J Perm (tay phải)', algorithm: "R' U' F' U F R" }] },
  'oll-P4': { standardCode: 'OLL 31', alts: [{ label: 'J Perm (không d)', algorithm: "R' U' F U R U' R' F' R" }] },
  'oll-4C1': { standardCode: 'OLL 28', alts: [{ label: 'J Perm (wide r)', algorithm: "r U R' U' r' R U R U' R'" }] },
  'oll-4C2': { standardCode: 'OLL 57', alts: [{ label: 'J Perm (M\')', algorithm: "R U R' U' M' U R U' r'" }] },
};

// F2L group chapter mappings (CubeHead All Standard F2L Cases)
const F2L_GROUP_VIDEOS: Record<string, CfopVideoRef> = {
  'f2l-1': { videoId: YT_CUBEHEAD_F2L, startSec: 154, channel: 'CubeHead', title: 'All Standard F2L — Easy Inserts (4)', matchLevel: 'group' },
  'f2l-2': { videoId: YT_CUBEHEAD_F2L, startSec: 277, channel: 'CubeHead', title: 'All Standard F2L — Disconnected & Connected Pairs', matchLevel: 'group' },
  'f2l-3': { videoId: YT_CUBEHEAD_F2L, startSec: 697, channel: 'CubeHead', title: 'All Standard F2L — White Up / Connected Pairs', matchLevel: 'group' },
  'f2l-4': { videoId: YT_CUBEHEAD_F2L, startSec: 418, channel: 'CubeHead', title: 'All Standard F2L — Corner in Slot (6)', matchLevel: 'group' },
  'f2l-5': { videoId: YT_CUBEHEAD_F2L, startSec: 517, channel: 'CubeHead', title: 'All Standard F2L — Edge in Slot (6)', matchLevel: 'group' },
  'f2l-6': { videoId: YT_CUBEHEAD_F2L, startSec: 856, channel: 'CubeHead', title: 'All Standard F2L — Both Pieces in Slot (5)', matchLevel: 'group' },
};

// Reverse index: caseId -> { category, groupId }
const CASE_GROUP_INDEX: Record<string, { category: CfopCategoryKey; groupId: string }> = {};
for (const cat of ['f2l', 'oll', 'pll'] as CfopCategoryKey[]) {
  for (const group of CFOP_HANDBOOK[cat]) {
    for (const c of group.cases) {
      CASE_GROUP_INDEX[c.id] = { category: cat, groupId: group.id };
    }
  }
}

export function getCfopCaseReference(caseId: string): CfopCaseReference | null {
  if (PLL_CASE_REFS[caseId]) {
    return PLL_CASE_REFS[caseId];
  }

  const meta = CASE_GROUP_INDEX[caseId];
  if (!meta) return null;

  if (meta.category === 'oll') {
    const grp = OLL_GROUP_VIDEOS[meta.groupId];
    if (!grp) return null;
    const altMeta = OLL_ALT_ALGS[caseId];
    return {
      standardCode: altMeta?.standardCode,
      altAlgorithms: altMeta?.alts ?? [],
      video: grp.primary,
      secondaryVideo: grp.secondary,
    };
  }

  if (meta.category === 'f2l') {
    const video = F2L_GROUP_VIDEOS[meta.groupId];
    if (!video) return null;
    return {
      altAlgorithms: [],
      video,
    };
  }

  return null;
}

export function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getYouTubeEmbedUrl(ref: CfopVideoRef): string {
  return `https://www.youtube.com/embed/${ref.videoId}?start=${ref.startSec}&rel=0&modestbranding=1`;
}

export function getYouTubeWatchUrl(ref: CfopVideoRef): string {
  return `https://youtu.be/${ref.videoId}?t=${ref.startSec}`;
}
