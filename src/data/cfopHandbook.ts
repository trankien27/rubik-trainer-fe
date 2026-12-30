// Auto-generated from CubingCompass (Complete Fridrich / CFOP - Vietnamese)
// Source: https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/{f2l,oll,pll}

import { ZBLL_GROUPS } from './zbllData';

export type CfopCategoryKey = 'f2l' | 'oll' | 'pll' | 'zbll';

export interface CfopCase {
  id: string;
  code: string;
  label: string;
  algorithm: string;
  image: string;
  sourceUrl: string;
}

export interface CfopGroup {
  id: string;
  title: string;
  section: string;
  subsection?: string;
  cases: CfopCase[];
}

export interface CfopCategoryMeta {
  key: CfopCategoryKey;
  shortLabel: string;
  title: string;
  subtitle: string;
  totalCases: number;
  accentBg: string;
  accentText: string;
  badgeBg: string;
  sourceUrl: string;
}

export const CFOP_CATEGORIES: CfopCategoryMeta[] = [
  {
    key: 'f2l',
    shortLabel: 'F2L',
    title: 'F2L đầy đủ (First Two Layers)',
    subtitle: 'Giải đồng thời 4 cặp góc - cạnh của 2 tầng đầu tiên.',
    totalCases: 41,
    accentBg: 'bg-[#22c55e]',
    accentText: 'text-zinc-900',
    badgeBg: 'bg-[#dcfce7]',
    sourceUrl: 'https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l',
  },
  {
    key: 'oll',
    shortLabel: 'OLL',
    title: 'OLL đầy đủ (Orientation of the Last Layer)',
    subtitle: 'Định hướng toàn bộ mặt vàng tầng cuối trong 1 công thức.',
    totalCases: 57,
    accentBg: 'bg-[#facc15]',
    accentText: 'text-zinc-900',
    badgeBg: 'bg-[#fef9c3]',
    sourceUrl: 'https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll',
  },
  {
    key: 'pll',
    shortLabel: 'PLL',
    title: 'PLL đầy đủ (Permutation of the Last Layer)',
    subtitle: 'Hoán vị các viên tầng cuối về đúng vị trí hoàn chỉnh.',
    totalCases: 21,
    accentBg: 'bg-[#3b82f6]',
    accentText: 'text-white',
    badgeBg: 'bg-[#dbeafe]',
    sourceUrl: 'https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll',
  },
  {
    key: 'zbll',
    shortLabel: 'ZBLL',
    title: 'ZBLL đầy đủ (472 trường hợp · 7 nhóm OCLL: T, U, L, H, Pi, S, AS)',
    subtitle: 'Giải trọn tầng cuối trong 1 công thức duy nhất khi 4 cạnh tầng trên đã định hướng đúng (nguồn BestSiteEver).',
    totalCases: 472,
    accentBg: 'bg-[#a855f7]',
    accentText: 'text-white',
    badgeBg: 'bg-[#f3e8ff]',
    sourceUrl: 'https://bestsiteever.net/zbll/',
  },
];

export const CFOP_HANDBOOK: Record<CfopCategoryKey, CfopGroup[]> = {
  "f2l": [
    {
      "id": "f2l-1",
      "title": "Cạnh và góc ở tầng trên — Cơ bản",
      "section": "Cạnh và góc ở tầng trên",
      "subsection": "Cơ bản",
      "cases": [
        {
          "id": "f2l-B1",
          "code": "B1",
          "label": "B1",
          "algorithm": "U' F' U F",
          "image": "/cfop/f2l/B1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-B2",
          "code": "B2",
          "label": "B2",
          "algorithm": "U R U' R'",
          "image": "/cfop/f2l/B2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-B3",
          "code": "B3",
          "label": "B3",
          "algorithm": "F' U' F",
          "image": "/cfop/f2l/B3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-B4",
          "code": "B4",
          "label": "B4",
          "algorithm": "R U R'",
          "image": "/cfop/f2l/B4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        }
      ]
    },
    {
      "id": "f2l-2",
      "title": "Cạnh và góc ở tầng trên — Góc có màu trắng hướng sang bên",
      "section": "Cạnh và góc ở tầng trên",
      "subsection": "Góc có màu trắng hướng sang bên",
      "cases": [
        {
          "id": "f2l-AE1",
          "code": "AE1",
          "label": "AE1",
          "algorithm": "R U' R' U R U' R' U2 R U' R'",
          "image": "/cfop/f2l/AE1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE2",
          "code": "AE2",
          "label": "AE2",
          "algorithm": "U' R U2 R' U F' U' F",
          "image": "/cfop/f2l/AE2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE3",
          "code": "AE3",
          "label": "AE3",
          "algorithm": "R U' R' U2 F' U' F",
          "image": "/cfop/f2l/AE3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE4",
          "code": "AE4",
          "label": "AE4",
          "algorithm": "F' U F U2 R U R'",
          "image": "/cfop/f2l/AE4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE5",
          "code": "AE5",
          "label": "AE5",
          "algorithm": "U' R U' R' U R U R'",
          "image": "/cfop/f2l/AE5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE6",
          "code": "AE6",
          "label": "AE6",
          "algorithm": "d R' U R U' R' U' R",
          "image": "/cfop/f2l/AE6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE7",
          "code": "AE7",
          "label": "AE7",
          "algorithm": "U F' U' F U2 F' U F",
          "image": "/cfop/f2l/AE7.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE8",
          "code": "AE8",
          "label": "AE8",
          "algorithm": "U' R U R' U' R U2 R'",
          "image": "/cfop/f2l/AE8.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE9",
          "code": "AE9",
          "label": "AE9",
          "algorithm": "U' R U R' U R U R'",
          "image": "/cfop/f2l/AE9.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE10",
          "code": "AE10",
          "label": "AE10",
          "algorithm": "U' R U' R' U F' U' F",
          "image": "/cfop/f2l/AE10.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE11",
          "code": "AE11",
          "label": "AE11",
          "algorithm": "y' U R' U2 R U2 R' U R",
          "image": "/cfop/f2l/AE11.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-AE12",
          "code": "AE12",
          "label": "AE12",
          "algorithm": "U' R U2 R' U2 R U' R'",
          "image": "/cfop/f2l/AE12.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        }
      ]
    },
    {
      "id": "f2l-3",
      "title": "Cạnh và góc ở tầng trên — Góc có màu trắng hướng lên trên",
      "section": "Cạnh và góc ở tầng trên",
      "subsection": "Góc có màu trắng hướng lên trên",
      "cases": [
        {
          "id": "f2l-UP1",
          "code": "UP1",
          "label": "UP1",
          "algorithm": "R U R' U2 R U R' U' R U R'",
          "image": "/cfop/f2l/UP1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP2",
          "code": "UP2",
          "label": "UP2",
          "algorithm": "R U R' U R U2 R' F' U2 F",
          "image": "/cfop/f2l/UP2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP3",
          "code": "UP3",
          "label": "UP3",
          "algorithm": "F' U2 F U F' U' F",
          "image": "/cfop/f2l/UP3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP4",
          "code": "UP4",
          "label": "UP4",
          "algorithm": "R U2 R' U' R U R'",
          "image": "/cfop/f2l/UP4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP5",
          "code": "UP5",
          "label": "UP5",
          "algorithm": "U' F' U2 F U' F' U F",
          "image": "/cfop/f2l/UP5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP6",
          "code": "UP6",
          "label": "UP6",
          "algorithm": "U R U2 R' U R U' R'",
          "image": "/cfop/f2l/UP6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP7",
          "code": "UP7",
          "label": "UP7",
          "algorithm": "U2 R U R' U R U' R'",
          "image": "/cfop/f2l/UP7.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-UP8",
          "code": "UP8",
          "label": "UP8",
          "algorithm": "U2 F' U' F U' F' U F",
          "image": "/cfop/f2l/UP8.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        }
      ]
    },
    {
      "id": "f2l-4",
      "title": "Góc và/hoặc cạnh không ở tầng trên — Góc ở tầng dưới và cạnh ở tầng trên",
      "section": "Góc và/hoặc cạnh không ở tầng trên",
      "subsection": "Góc ở tầng dưới và cạnh ở tầng trên",
      "cases": [
        {
          "id": "f2l-BT1",
          "code": "BT1",
          "label": "BT1",
          "algorithm": "U R U' R' U' F' U F",
          "image": "/cfop/f2l/BT1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BT2",
          "code": "BT2",
          "label": "BT2",
          "algorithm": "U' F' U F U R U' R'",
          "image": "/cfop/f2l/BT2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BT3",
          "code": "BT3",
          "label": "BT3",
          "algorithm": "F' U F U' F' U F",
          "image": "/cfop/f2l/BT3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BT4",
          "code": "BT4",
          "label": "BT4",
          "algorithm": "R U' R' U R U' R'",
          "image": "/cfop/f2l/BT4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BT5",
          "code": "BT5",
          "label": "BT5",
          "algorithm": "U' (R U R' U') R U R'",
          "image": "/cfop/f2l/BT5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BT6",
          "code": "BT6",
          "label": "BT6",
          "algorithm": "U' R U' R' F' U' F",
          "image": "/cfop/f2l/BT6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        }
      ]
    },
    {
      "id": "f2l-5",
      "title": "Góc và/hoặc cạnh không ở tầng trên — Góc ở tầng trên và cạnh ở tầng giữa",
      "section": "Góc và/hoặc cạnh không ở tầng trên",
      "subsection": "Góc ở tầng trên và cạnh ở tầng giữa",
      "cases": [
        {
          "id": "f2l-TM1",
          "code": "TM1",
          "label": "TM1",
          "algorithm": "(R U R' U') (R U R' U') R U R'",
          "image": "/cfop/f2l/TM1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-TM2",
          "code": "TM2",
          "label": "TM2",
          "algorithm": "R U' R' F' U2 F",
          "image": "/cfop/f2l/TM2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-TM3",
          "code": "TM3",
          "label": "TM3",
          "algorithm": "U' R U2 R' U R U R'",
          "image": "/cfop/f2l/TM3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-TM4",
          "code": "TM4",
          "label": "TM4",
          "algorithm": "U' R U' R' U2 R U' R'",
          "image": "/cfop/f2l/TM4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-TM5",
          "code": "TM5",
          "label": "TM5",
          "algorithm": "d R' U' R d' R U R'",
          "image": "/cfop/f2l/TM5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-TM6",
          "code": "TM6",
          "label": "TM6",
          "algorithm": "U' R U R' d R' U' R",
          "image": "/cfop/f2l/TM6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        }
      ]
    },
    {
      "id": "f2l-6",
      "title": "Góc và/hoặc cạnh không ở tầng trên — Góc ở tầng dưới và cạnh ở tầng giữa",
      "section": "Góc và/hoặc cạnh không ở tầng trên",
      "subsection": "Góc ở tầng dưới và cạnh ở tầng giữa",
      "cases": [
        {
          "id": "f2l-BM2",
          "code": "BM2",
          "label": "BM2",
          "algorithm": "R U2 R' U R U2 R' U F' U' F",
          "image": "/cfop/f2l/BM2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BM3",
          "code": "BM3",
          "label": "BM3",
          "algorithm": "R U' R' U R U2 R' U R U' R'",
          "image": "/cfop/f2l/BM3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BM4",
          "code": "BM4",
          "label": "BM4",
          "algorithm": "(R U R' U') R U2 R' U' R U R'",
          "image": "/cfop/f2l/BM4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BM5",
          "code": "BM5",
          "label": "BM5",
          "algorithm": "R U' R' U2 F' U' F U' F' U F",
          "image": "/cfop/f2l/BM5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        },
        {
          "id": "f2l-BM6",
          "code": "BM6",
          "label": "BM6",
          "algorithm": "F' U F U2 R U R' U R U' R'",
          "image": "/cfop/f2l/BM6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/f2l"
        }
      ]
    }
  ],
  "oll": [
    {
      "id": "oll-1",
      "title": "Các cạnh đã đúng hướng",
      "section": "Các cạnh đã đúng hướng",
      "cases": [
        {
          "id": "oll-CR1",
          "code": "CR1",
          "label": "CR1",
          "algorithm": "R U2 R' U' (R U R' U') R U' R'",
          "image": "/cfop/oll/CR1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-CR2",
          "code": "CR2",
          "label": "CR2",
          "algorithm": "R U2 R2 U' R2 U' R2 U2 R",
          "image": "/cfop/oll/CR2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-CR3",
          "code": "CR3",
          "label": "CR3",
          "algorithm": "L' U R U' L U R'",
          "image": "/cfop/oll/CR3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-CR4",
          "code": "CR4",
          "label": "CR4",
          "algorithm": "R U' L' U R' U' L",
          "image": "/cfop/oll/CR4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-CR5",
          "code": "CR5",
          "label": "CR5",
          "algorithm": "R2 D' R U2 R' D R U2 R",
          "image": "/cfop/oll/CR5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-CR6",
          "code": "CR6",
          "label": "CR6",
          "algorithm": "r U R' U' r' F R F'",
          "image": "/cfop/oll/CR6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-CR7",
          "code": "CR7",
          "label": "CR7",
          "algorithm": "R' F' L' F R F' L F",
          "image": "/cfop/oll/CR7.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-2",
      "title": "Chấm",
      "section": "Chấm",
      "cases": [
        {
          "id": "oll-PT1",
          "code": "PT1",
          "label": "PT1",
          "algorithm": "R U2 R2 F R F' U2 R' F R F'",
          "image": "/cfop/oll/PT1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT2",
          "code": "PT2",
          "label": "PT2",
          "algorithm": "F (R U R' U') F' f (R U R' U') f'",
          "image": "/cfop/oll/PT2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT3",
          "code": "PT3",
          "label": "PT3",
          "algorithm": "M R U R' U r U2 r' U M'",
          "image": "/cfop/oll/PT3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT4",
          "code": "PT4",
          "label": "PT4",
          "algorithm": "M U' r U2 r' U' R U' R2 r",
          "image": "/cfop/oll/PT4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT5",
          "code": "PT5",
          "label": "PT5",
          "algorithm": "R U R' U R' F R F' U2 R' F R F'",
          "image": "/cfop/oll/PT5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT6",
          "code": "PT6",
          "label": "PT6",
          "algorithm": "r' R U (R U R' U') r2 R2 U R U' r'",
          "image": "/cfop/oll/PT6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT7",
          "code": "PT7",
          "label": "PT7",
          "algorithm": "r' R U (R U R' U') r R2 F R F'",
          "image": "/cfop/oll/PT7.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-PT8",
          "code": "PT8",
          "label": "PT8",
          "algorithm": "F R U R' d R' U2 R' F R F'",
          "image": "/cfop/oll/PT8.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-3",
      "title": "Đường thẳng",
      "section": "Đường thẳng",
      "cases": [
        {
          "id": "oll-LN1",
          "code": "LN1",
          "label": "LN1",
          "algorithm": "R U R' U R d' R U' R' F'",
          "image": "/cfop/oll/LN1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-LN2",
          "code": "LN2",
          "label": "LN2",
          "algorithm": "R U' y R2 D R' U2 R D' R2 d R'",
          "image": "/cfop/oll/LN2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-LN3",
          "code": "LN3",
          "label": "LN3",
          "algorithm": "f (R U R' U') (R U R' U') f'",
          "image": "/cfop/oll/LN3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-LN4",
          "code": "LN4",
          "label": "LN4",
          "algorithm": "F (R U R' U') x R U' L U R' U' r'",
          "image": "/cfop/oll/LN4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-4",
      "title": "Chữ L nhỏ",
      "section": "Chữ L nhỏ",
      "cases": [
        {
          "id": "oll-SL1",
          "code": "SL1",
          "label": "SL1",
          "algorithm": "r U R' U R U' R' U R U2 r'",
          "image": "/cfop/oll/SL1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SL2",
          "code": "SL2",
          "label": "SL2",
          "algorithm": "R' F R' F' R2 U2 y R' F R F'",
          "image": "/cfop/oll/SL2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SL3",
          "code": "SL3",
          "label": "SL3",
          "algorithm": "F' L' U' L U L' U' L U F",
          "image": "/cfop/oll/SL3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SL4",
          "code": "SL4",
          "label": "SL4",
          "algorithm": "r' U' R U' R' U R U' R' U2 r",
          "image": "/cfop/oll/SL4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SL5",
          "code": "SL5",
          "label": "SL5",
          "algorithm": "R B' R B R2 U2 F R' F' R",
          "image": "/cfop/oll/SL5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SL6",
          "code": "SL6",
          "label": "SL6",
          "algorithm": "F (R U R' U') (R U R' U') F'",
          "image": "/cfop/oll/SL6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-5",
      "title": "Hình vuông",
      "section": "Hình vuông",
      "cases": [
        {
          "id": "oll-Q1",
          "code": "Q1",
          "label": "Q1",
          "algorithm": "r U2 R' U' R U' r'",
          "image": "/cfop/oll/Q1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-Q2",
          "code": "Q2",
          "label": "Q2",
          "algorithm": "l' U2 L U L' U l",
          "image": "/cfop/oll/Q2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-6",
      "title": "Tia chớp",
      "section": "Tia chớp",
      "cases": [
        {
          "id": "oll-SZ1",
          "code": "SZ1",
          "label": "SZ1",
          "algorithm": "L F R' F R F2 L'",
          "image": "/cfop/oll/SZ1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ2",
          "code": "SZ2",
          "label": "SZ2",
          "algorithm": "U2 r R2 U' R U' R' U2 R U' M",
          "image": "/cfop/oll/SZ2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ3",
          "code": "SZ3",
          "label": "SZ3",
          "algorithm": "R U' R' U2 R U y R U' R' U' F'",
          "image": "/cfop/oll/SZ3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ4",
          "code": "SZ4",
          "label": "SZ4",
          "algorithm": "R2 U R' B' R U' R2 U l U l'",
          "image": "/cfop/oll/SZ4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ5",
          "code": "SZ5",
          "label": "SZ5",
          "algorithm": "r' U' R U' R' U2 r",
          "image": "/cfop/oll/SZ5.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ6",
          "code": "SZ6",
          "label": "SZ6",
          "algorithm": "F' L' U' L U F U' F' L' U' L U F",
          "image": "/cfop/oll/SZ6.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ7",
          "code": "SZ7",
          "label": "SZ7",
          "algorithm": "U' L' U L U2 L' U' y' L' U L U F",
          "image": "/cfop/oll/SZ7.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-SZ8",
          "code": "SZ8",
          "label": "SZ8",
          "algorithm": "L2 U' L B L' U L2 U' r' U' r",
          "image": "/cfop/oll/SZ8.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-7",
      "title": "Con cá",
      "section": "Con cá",
      "cases": [
        {
          "id": "oll-FSH1",
          "code": "FSH1",
          "label": "FSH1",
          "algorithm": "F R U' R' U' R U R' F'",
          "image": "/cfop/oll/FSH1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-FSH2",
          "code": "FSH2",
          "label": "FSH2",
          "algorithm": "L U2 L2 B L B' L U2 L'",
          "image": "/cfop/oll/FSH2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-FSH3",
          "code": "FSH3",
          "label": "FSH3",
          "algorithm": "R' U' R y' x' R U' R' F R U R'",
          "image": "/cfop/oll/FSH3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-FSH4",
          "code": "FSH4",
          "label": "FSH4",
          "algorithm": "L U L' y x' L' U L F' L' U' L",
          "image": "/cfop/oll/FSH4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-8",
      "title": "Hình chữ C",
      "section": "Hình chữ C",
      "cases": [
        {
          "id": "oll-C1",
          "code": "C1",
          "label": "C1",
          "algorithm": "F' L' U' L y' R U' R' U2 R",
          "image": "/cfop/oll/C1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-C2",
          "code": "C2",
          "label": "C2",
          "algorithm": "R U R2 U' R' F R U R U' F'",
          "image": "/cfop/oll/C2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-9",
      "title": "Chữ L lớn",
      "section": "Chữ L lớn",
      "cases": [
        {
          "id": "oll-L1",
          "code": "L1",
          "label": "L1",
          "algorithm": "R' F R U R' F' R y L U' L'",
          "image": "/cfop/oll/L1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-L2",
          "code": "L2",
          "label": "L2",
          "algorithm": "L' B' L R' U' R U L' B L",
          "image": "/cfop/oll/L2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-L3",
          "code": "L3",
          "label": "L3",
          "algorithm": "L F' L' U' L F L' y' R' U R",
          "image": "/cfop/oll/L3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-L4",
          "code": "L4",
          "label": "L4",
          "algorithm": "R B R' L U L' U' R B' R'",
          "image": "/cfop/oll/L4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-10",
      "title": "Hình chữ P",
      "section": "Hình chữ P",
      "cases": [
        {
          "id": "oll-P1",
          "code": "P1",
          "label": "P1",
          "algorithm": "F U R U' R' F'",
          "image": "/cfop/oll/P1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-P2",
          "code": "P2",
          "label": "P2",
          "algorithm": "L d R' d' L' U L F L'",
          "image": "/cfop/oll/P2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-P3",
          "code": "P3",
          "label": "P3",
          "algorithm": "F' U' L' U L F",
          "image": "/cfop/oll/P3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-P4",
          "code": "P4",
          "label": "P4",
          "algorithm": "R' d' L d R U' R' F' R",
          "image": "/cfop/oll/P4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-11",
      "title": "Hình chữ T",
      "section": "Hình chữ T",
      "cases": [
        {
          "id": "oll-T1",
          "code": "T1",
          "label": "T1",
          "algorithm": "R U R' U' R' F R F'",
          "image": "/cfop/oll/T1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-T2",
          "code": "T2",
          "label": "T2",
          "algorithm": "F R U R' U' F'",
          "image": "/cfop/oll/T2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-12",
      "title": "Hình chữ W",
      "section": "Hình chữ W",
      "cases": [
        {
          "id": "oll-W1",
          "code": "W1",
          "label": "W1",
          "algorithm": "R U R' U R U' R' U' R' F R F'",
          "image": "/cfop/oll/W1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-W2",
          "code": "W2",
          "label": "W2",
          "algorithm": "L' U' L U' L' U L U L F' L' F",
          "image": "/cfop/oll/W2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-13",
      "title": "Hình chữ Z",
      "section": "Hình chữ Z",
      "cases": [
        {
          "id": "oll-Z1",
          "code": "Z1",
          "label": "Z1",
          "algorithm": "R' F (R U R' U') y L' d R",
          "image": "/cfop/oll/Z1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-Z2",
          "code": "Z2",
          "label": "Z2",
          "algorithm": "L F' L' U' L U y' R d' L'",
          "image": "/cfop/oll/Z2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    },
    {
      "id": "oll-14",
      "title": "Các góc đã đúng hướng",
      "section": "Các góc đã đúng hướng",
      "cases": [
        {
          "id": "oll-4C1",
          "code": "4C1",
          "label": "4C1",
          "algorithm": "M' U' M U2 M' U' M",
          "image": "/cfop/oll/4C1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        },
        {
          "id": "oll-4C2",
          "code": "4C2",
          "label": "4C2",
          "algorithm": "L' (R U R' U') L R' F R F'",
          "image": "/cfop/oll/4C2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/oll"
        }
      ]
    }
  ],
  "pll": [
    {
      "id": "pll-1",
      "title": "Cơ bản: Các cạnh đã đúng hướng",
      "section": "Cơ bản: Các cạnh đã đúng hướng",
      "cases": [
        {
          "id": "pll-U1",
          "code": "U1",
          "label": "U1",
          "algorithm": "R U R' U R' U' R2 U' R' U R' U R",
          "image": "/cfop/pll/U1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-U2",
          "code": "U2",
          "label": "U2",
          "algorithm": "R' U R' U' R' U' R' U R U R2",
          "image": "/cfop/pll/U2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-Z",
          "code": "Z",
          "label": "Z",
          "algorithm": "M2 U' M2 U' M' U2 M2 U2 M' U2",
          "image": "/cfop/pll/Z.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-H",
          "code": "H",
          "label": "H",
          "algorithm": "M2 U M2 U2 M2 U M2",
          "image": "/cfop/pll/H.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-A1",
          "code": "A1",
          "label": "A1",
          "algorithm": "R U R' F' r U R' U' r' F R2 U' R'",
          "image": "/cfop/pll/A1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-A2",
          "code": "A2",
          "label": "A2",
          "algorithm": "R U R2 F' r U R U' r' F R U' R'",
          "image": "/cfop/pll/A2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-E",
          "code": "E",
          "label": "E",
          "algorithm": "X' R U' R' D R U R' D' R U R' D R U' R' D'",
          "image": "/cfop/pll/E.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        }
      ]
    },
    {
      "id": "pll-2",
      "title": "Nâng cao",
      "section": "Nâng cao",
      "cases": [
        {
          "id": "pll-J1",
          "code": "J1",
          "label": "J1",
          "algorithm": "R U R' F' (R U R' U') R' F R2 U' R'",
          "image": "/cfop/pll/J1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-J2",
          "code": "J2",
          "label": "J2",
          "algorithm": "R' U' R2 B R' U' R' U R B' R' U R",
          "image": "/cfop/pll/J2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-T",
          "code": "T",
          "label": "T",
          "algorithm": "(R U R' U') R' F R2 U' R' U' R U R' F'",
          "image": "/cfop/pll/T.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-F",
          "code": "F",
          "label": "F",
          "algorithm": "R' U' F' (R U R' U') R' F R2 U' R' U' R U R' U R",
          "image": "/cfop/pll/F.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-Y",
          "code": "Y",
          "label": "Y",
          "algorithm": "F R U' R' U' R U R' F' (R U R' U') R' F R F'",
          "image": "/cfop/pll/Y.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-V",
          "code": "V",
          "label": "V",
          "algorithm": "R' U R' U' Y R' F' R2 U' R' U R' F R F",
          "image": "/cfop/pll/V.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-R1",
          "code": "R1",
          "label": "R1",
          "algorithm": "R' U2 R U2 R' F (R U R' U') R' F' R2",
          "image": "/cfop/pll/R1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-R2",
          "code": "R2",
          "label": "R2",
          "algorithm": "R U' R' U' R U R D R' U' R D' R' U2 R'",
          "image": "/cfop/pll/R2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-N1",
          "code": "N1",
          "label": "N1",
          "algorithm": "R U R' U R U R' F' (R U R' U') R' F R2 U' R' U2 R U' R'",
          "image": "/cfop/pll/N1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-N2",
          "code": "N2",
          "label": "N2",
          "algorithm": "R' U' R U2 R' U' R2 B R' U' R' U R B' R' U R U R' U R",
          "image": "/cfop/pll/N2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-G1",
          "code": "G1",
          "label": "G1",
          "algorithm": "R2 u R' U R' U' R u' R2 F' U F",
          "image": "/cfop/pll/G1.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-G2",
          "code": "G2",
          "label": "G2",
          "algorithm": "F' U' F R2 u R' U R U' R u' R2",
          "image": "/cfop/pll/G2.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-G3",
          "code": "G3",
          "label": "G3",
          "algorithm": "R2 F2 R U2 R U2 R' F (R U R' U') R' F R2",
          "image": "/cfop/pll/G3.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        },
        {
          "id": "pll-G4",
          "code": "G4",
          "label": "G4",
          "algorithm": "R2 F' R U R U' R' F' R U2 R' U2 R' F2 R2",
          "image": "/cfop/pll/G4.webp",
          "sourceUrl": "https://cubingcompass.com/vi/solve/3x3x3/complete-fridrich/pll"
        }
      ]
    }
  ],
  "zbll": ZBLL_GROUPS
};
