// Verified individual SpeedCubeDB fingertrick clips (57 OLL + 21 PLL) + CubeHead / J Perm references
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
  /** 'case' = dedicated video or exact case timestamp; 'group' = exact group chapter */
  matchLevel: 'case' | 'group';
}

export interface CfopCaseReference {
  standardCode?: string;
  altAlgorithms: CfopAltAlgorithm[];
  video: CfopVideoRef;
  secondaryVideo?: CfopVideoRef;
}

const YT_JPERM_OLL = 'vU6HsK3hvQs'; // [New] Rubik's Cube: All 57 OLL Algorithms & Finger Tricks
const YT_CUBEHEAD_F2L = '3tYj-9f4dA0'; // All Standard F2L Cases [Intuitive F2L Mastery]

const PLL_CASE_REFS: Record<string, CfopCaseReference> = {
  "pll-U1": {
    "standardCode": "Ua",
    "altAlgorithms": [
      {
        "label": "M-slice (nhanh)",
        "algorithm": "M2 U M U2 M' U M2"
      },
      {
        "label": "2-Gen RU",
        "algorithm": "R U' R U R U R U' R' U' R2"
      }
    ],
    "video": {
      "videoId": "9wQWsy2K9Ig",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Ua Perm [MU]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 20,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Ua Perm",
      "matchLevel": "case"
    }
  },
  "pll-U2": {
    "standardCode": "Ub",
    "altAlgorithms": [
      {
        "label": "M-slice (nhanh)",
        "algorithm": "M2 U' M U2 M' U' M2"
      },
      {
        "label": "2-Gen RU",
        "algorithm": "R2 U R U R' U' R' U' R' U R'"
      }
    ],
    "video": {
      "videoId": "N-bzJHQUOSk",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Ub Perm [MU]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 55,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Ub Perm",
      "matchLevel": "case"
    }
  },
  "pll-H": {
    "standardCode": "H",
    "altAlgorithms": [
      {
        "label": "U' (tay trái flick)",
        "algorithm": "M2 U' M2 U2 M2 U' M2"
      }
    ],
    "video": {
      "videoId": "pmA8ToRfOXQ",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - H Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 96,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — H Perm",
      "matchLevel": "case"
    }
  },
  "pll-Z": {
    "standardCode": "Z",
    "altAlgorithms": [
      {
        "label": "MU tiêu chuẩn (U)",
        "algorithm": "M' U M2 U M2 U M' U2 M2"
      },
      {
        "label": "MU tiêu chuẩn (U')",
        "algorithm": "M' U' M2 U' M2 U' M' U2 M2"
      }
    ],
    "video": {
      "videoId": "I0haU9Z2MeA",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Z Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 124,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Z Perm",
      "matchLevel": "case"
    }
  },
  "pll-A1": {
    "standardCode": "Aa",
    "altAlgorithms": [
      {
        "label": "x RUD (chuẩn thi đấu)",
        "algorithm": "x R' U R' D2 R U' R' D2 R2 x'"
      },
      {
        "label": "x LUD (đổi góc)",
        "algorithm": "x L2 D2 L' U' L D2 L' U L' x'"
      }
    ],
    "video": {
      "videoId": "ibDaGbBp1wY",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Aa Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 163,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Aa Perm",
      "matchLevel": "case"
    }
  },
  "pll-A2": {
    "standardCode": "Ab",
    "altAlgorithms": [
      {
        "label": "x RUD (chuẩn thi đấu)",
        "algorithm": "x R2 D2 R U R' D2 R U' R x'"
      }
    ],
    "video": {
      "videoId": "Nd0NvF4PF-g",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Ab Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 201,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Ab Perm",
      "matchLevel": "case"
    }
  },
  "pll-E": {
    "standardCode": "E",
    "altAlgorithms": [
      {
        "label": "x' RUD (J Perm)",
        "algorithm": "x' R U' R' D R U R' D' R U R' D R U' R' D' x"
      }
    ],
    "video": {
      "videoId": "ifo0uz8s4cI",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - E Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 228,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — E Perm",
      "matchLevel": "case"
    }
  },
  "pll-T": {
    "standardCode": "T",
    "altAlgorithms": [
      {
        "label": "RUF (chuẩn)",
        "algorithm": "R U R' U' R' F R2 U' R' U' R U R' F'"
      }
    ],
    "video": {
      "videoId": "PX1R7VW9YTs",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - T Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 289,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — T Perm",
      "matchLevel": "case"
    }
  },
  "pll-F": {
    "standardCode": "F",
    "altAlgorithms": [
      {
        "label": "RUF chuẩn (setup T)",
        "algorithm": "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"
      }
    ],
    "video": {
      "videoId": "KLL-Qt9Lm90",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - F Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 331,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — F Perm",
      "matchLevel": "case"
    }
  },
  "pll-J1": {
    "standardCode": "Jb",
    "altAlgorithms": [
      {
        "label": "RUF (chuẩn nhanh nhất)",
        "algorithm": "R U R' F' R U R' U' R' F R2 U' R' U'"
      }
    ],
    "video": {
      "videoId": "QXIIxGzMftw",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Jb Perm [RUF]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 370,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Jb Perm",
      "matchLevel": "case"
    }
  },
  "pll-J2": {
    "standardCode": "Ja",
    "altAlgorithms": [
      {
        "label": "x R2 F (không B, siêu nhanh)",
        "algorithm": "x R2 F R F' R U2 r' U r U2 x'"
      },
      {
        "label": "Tay trái (gương Jb)",
        "algorithm": "L' U' L F L' U' L U L F' L2 U L"
      }
    ],
    "video": {
      "videoId": "nh9th-AYF_8",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Ja Perm [RUL]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 413,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Ja Perm",
      "matchLevel": "case"
    }
  },
  "pll-R2": {
    "standardCode": "Ra",
    "altAlgorithms": [
      {
        "label": "RUD (J Perm)",
        "algorithm": "R U' R' U' R U R D R' U' R D' R' U2 R'"
      },
      {
        "label": "RUF (dễ học)",
        "algorithm": "R U R' F' R U2 R' U2 R' F R U R U2 R'"
      }
    ],
    "video": {
      "videoId": "IGHfp6CgfaA",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Ra Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 443,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Ra Perm",
      "matchLevel": "case"
    }
  },
  "pll-R1": {
    "standardCode": "Rb",
    "altAlgorithms": [
      {
        "label": "RUF (chuẩn thi đấu)",
        "algorithm": "R' U2 R U2 R' F R U R' U' R' F' R2"
      },
      {
        "label": "RUD thay thế",
        "algorithm": "R' U2 R' D' R U' R' D R U R U' R' U' R"
      }
    ],
    "video": {
      "videoId": "FwXr8Cawxfg",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Rb Perm [RUF]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 485,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Rb Perm",
      "matchLevel": "case"
    }
  },
  "pll-Y": {
    "standardCode": "Y",
    "altAlgorithms": [
      {
        "label": "RUF (chuẩn)",
        "algorithm": "F R U' R' U' R U R' F' R U R' U' R' F R F'"
      }
    ],
    "video": {
      "videoId": "gC3LvhSAXSA",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Y Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 527,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Y Perm",
      "matchLevel": "case"
    }
  },
  "pll-N1": {
    "standardCode": "Na",
    "altAlgorithms": [
      {
        "label": "RUD wide (nhanh)",
        "algorithm": "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'"
      },
      {
        "label": "rUD (không đổi grip)",
        "algorithm": "r' D r U2 r' D' r U2 r' D r U2 r' D' r"
      }
    ],
    "video": {
      "videoId": "iNfx--vOxd0",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Na Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 566,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Na Perm",
      "matchLevel": "case"
    }
  },
  "pll-N2": {
    "standardCode": "Nb",
    "altAlgorithms": [
      {
        "label": "RUF (không B, phổ biến)",
        "algorithm": "R' U R U' R' F' U' F R U R' F R' F' R U' R"
      },
      {
        "label": "rDF (siêu nhanh)",
        "algorithm": "r' D' F r U' r' F' D r2 U r' U' r' F r F'"
      }
    ],
    "video": {
      "videoId": "P5yMlQQ3nsM",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Nb Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 609,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Nb Perm",
      "matchLevel": "case"
    }
  },
  "pll-V": {
    "standardCode": "V",
    "altAlgorithms": [
      {
        "label": "RUD (không xoay cube y)",
        "algorithm": "R' U R' U' R D' R' D R' U D' R2 U' R2 D R2"
      },
      {
        "label": "RUF hiện đại",
        "algorithm": "R' U R U' R' f' U' R U2 R' U' R U' R' f R"
      }
    ],
    "video": {
      "videoId": "4mobE-mgRZs",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - V Perm [RUD]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 654,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — V Perm",
      "matchLevel": "case"
    }
  },
  "pll-G1": {
    "standardCode": "Ga",
    "altAlgorithms": [
      {
        "label": "RUD (chuẩn hiện đại)",
        "algorithm": "R2 U R' U R' U' R U' R2 U' D R' U R D'"
      }
    ],
    "video": {
      "videoId": "wd4gd8B7QSA",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Ga Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 709,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Ga Perm",
      "matchLevel": "case"
    }
  },
  "pll-G2": {
    "standardCode": "Gb",
    "altAlgorithms": [
      {
        "label": "RUD (chuẩn hiện đại)",
        "algorithm": "R' U' R U D' R2 U R' U R U' R U' R2 D"
      }
    ],
    "video": {
      "videoId": "8fJRWcKSMUk",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Gb Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 740,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Gb Perm",
      "matchLevel": "case"
    }
  },
  "pll-G3": {
    "standardCode": "Gc",
    "altAlgorithms": [
      {
        "label": "RUD (chuẩn hiện đại)",
        "algorithm": "R2 U' R U' R U R' U R2 U D' R U' R' D"
      },
      {
        "label": "Wide u (J Perm)",
        "algorithm": "R2 u' R U' R U R' u R2 f R' f'"
      }
    ],
    "video": {
      "videoId": "L8C6nY-Qy3E",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Gc Perm [RUD]",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 775,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Gc Perm",
      "matchLevel": "case"
    }
  },
  "pll-G4": {
    "standardCode": "Gd",
    "altAlgorithms": [
      {
        "label": "RUD (chuẩn hiện đại)",
        "algorithm": "R U R' U' D R2 U' R U' R' U R' U R2 D'"
      },
      {
        "label": "Wide u (J Perm)",
        "algorithm": "R U R' y' R2 u' R U' R' U R' u R2"
      }
    ],
    "video": {
      "videoId": "ESv6a7Cid6c",
      "startSec": 0,
      "channel": "SpeedCubeDB",
      "title": "PLL Algorithms - Gd Perm",
      "matchLevel": "case"
    },
    "secondaryVideo": {
      "videoId": "QVXKNAjl_0k",
      "startSec": 807,
      "channel": "CubeHead",
      "title": "Full PLL Fingertricks — Gd Perm",
      "matchLevel": "case"
    }
  }
};

const OLL_GROUP_SECONDARY: Record<string, CfopVideoRef> = {
  'oll-1': { videoId: YT_JPERM_OLL, startSec: 8, channel: 'J Perm', title: 'All 57 OLL — All Edges Oriented (Cross)', matchLevel: 'group' },
  'oll-2': { videoId: YT_JPERM_OLL, startSec: 653, channel: 'J Perm', title: 'All 57 OLL — No Edges Oriented (Dot)', matchLevel: 'group' },
  'oll-3': { videoId: YT_JPERM_OLL, startSec: 528, channel: 'J Perm', title: 'All 57 OLL — I Shapes (Line)', matchLevel: 'group' },
  'oll-4': { videoId: YT_JPERM_OLL, startSec: 390, channel: 'J Perm', title: 'All 57 OLL — Small L Shapes', matchLevel: 'group' },
  'oll-5': { videoId: YT_JPERM_OLL, startSec: 172, channel: 'J Perm', title: 'All 57 OLL — Square Shapes', matchLevel: 'group' },
  'oll-6': { videoId: YT_JPERM_OLL, startSec: 315, channel: 'J Perm', title: 'All 57 OLL — Lightning Bolts', matchLevel: 'group' },
  'oll-7': { videoId: YT_JPERM_OLL, startSec: 236, channel: 'J Perm', title: 'All 57 OLL — Fish Shapes', matchLevel: 'group' },
  'oll-8': { videoId: YT_JPERM_OLL, startSec: 288, channel: 'J Perm', title: 'All 57 OLL — C Shapes', matchLevel: 'group' },
  'oll-9': { videoId: YT_JPERM_OLL, startSec: 472, channel: 'J Perm', title: 'All 57 OLL — Knight Move / Big L', matchLevel: 'group' },
  'oll-10': { videoId: YT_JPERM_OLL, startSec: 193, channel: 'J Perm', title: 'All 57 OLL — P Shapes', matchLevel: 'group' },
  'oll-11': { videoId: YT_JPERM_OLL, startSec: 120, channel: 'J Perm', title: 'All 57 OLL — T Shapes', matchLevel: 'group' },
  'oll-12': { videoId: YT_JPERM_OLL, startSec: 143, channel: 'J Perm', title: 'All 57 OLL — W Shapes', matchLevel: 'group' },
  'oll-13': { videoId: YT_JPERM_OLL, startSec: 588, channel: 'J Perm', title: 'All 57 OLL — Awkward / Z Shapes', matchLevel: 'group' },
  'oll-14': { videoId: YT_JPERM_OLL, startSec: 95, channel: 'J Perm', title: 'All 57 OLL — All Corners Oriented', matchLevel: 'group' },
};

const OLL_CASE_DATA: Record<
  string,
  { groupId: string; standardCode: string; videoId: string; videoTitle: string; altAlgorithms: CfopAltAlgorithm[] }
> = {
  "oll-CR1": {
    "groupId": "oll-1",
    "standardCode": "OLL 21",
    "videoId": "LkLCxmV63Sc",
    "videoTitle": "OLL Algorithms - OLL 21",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 21)",
        "algorithm": "R U R' U R U' R' U R U2' R'"
      }
    ]
  },
  "oll-CR2": {
    "groupId": "oll-1",
    "standardCode": "OLL 22",
    "videoId": "Z6SYc0MyBnk",
    "videoTitle": "OLL Algorithms - OLL 22",
    "altAlgorithms": []
  },
  "oll-CR3": {
    "groupId": "oll-1",
    "standardCode": "OLL 26",
    "videoId": "W4E8fo6-D84",
    "videoTitle": "OLL Algorithms - OLL 26",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 26)",
        "algorithm": "R U2' R' U' R U' R'"
      }
    ]
  },
  "oll-CR4": {
    "groupId": "oll-1",
    "standardCode": "OLL 27",
    "videoId": "83GLN0XmCNA",
    "videoTitle": "OLL Algorithms - OLL 27",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 27)",
        "algorithm": "R U R' U R U2 R'"
      }
    ]
  },
  "oll-CR5": {
    "groupId": "oll-1",
    "standardCode": "OLL 23",
    "videoId": "YvgWA5n7-y0",
    "videoTitle": "OLL Algorithms - OLL 23 [R2D]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 23)",
        "algorithm": "R2 D R' U2 R D' R' U2 R'"
      }
    ]
  },
  "oll-CR6": {
    "groupId": "oll-1",
    "standardCode": "OLL 24",
    "videoId": "5pmKYnWCNiI",
    "videoTitle": "OLL Algorithms - OLL 24",
    "altAlgorithms": []
  },
  "oll-CR7": {
    "groupId": "oll-1",
    "standardCode": "OLL 25",
    "videoId": "w2pqzFn0KqU",
    "videoTitle": "OLL Algorithms - OLL 25",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 25)",
        "algorithm": "F R' F' r U R U' r'"
      }
    ]
  },
  "oll-PT1": {
    "groupId": "oll-2",
    "standardCode": "OLL 1",
    "videoId": "Krt5t5X9gTo",
    "videoTitle": "OLL Algorithms - OLL 1",
    "altAlgorithms": []
  },
  "oll-PT2": {
    "groupId": "oll-2",
    "standardCode": "OLL 2",
    "videoId": "EyCwdkn03sM",
    "videoTitle": "OLL Algorithms - OLL 2 [FRUF]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 2)",
        "algorithm": "L F L' U2 R U2' R' U2 L F' L'"
      }
    ]
  },
  "oll-PT3": {
    "groupId": "oll-2",
    "standardCode": "OLL 3",
    "videoId": "KdgjbaG0YmI",
    "videoTitle": "OLL Algorithms - OLL 3",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 3)",
        "algorithm": "r' R2 U R' U r U2' r' U M'"
      }
    ]
  },
  "oll-PT4": {
    "groupId": "oll-2",
    "standardCode": "OLL 4",
    "videoId": "JlGs-0-RxJk",
    "videoTitle": "OLL Algorithms - OLL 4",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 4)",
        "algorithm": "l L2' U' L U' l' U2 l U' M'"
      }
    ]
  },
  "oll-PT5": {
    "groupId": "oll-2",
    "standardCode": "OLL 17",
    "videoId": "4QtUb6tleZE",
    "videoTitle": "OLL Algorithms - OLL 17",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 17)",
        "algorithm": "F R' F' R2 r' U R U' R' U' M'"
      }
    ]
  },
  "oll-PT6": {
    "groupId": "oll-2",
    "standardCode": "OLL 20",
    "videoId": "Mlfmfv8KFOU",
    "videoTitle": "OLL Algorithms - OLL 20",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 20)",
        "algorithm": "r U R' U' M2 U R U' R' U' M'"
      }
    ]
  },
  "oll-PT7": {
    "groupId": "oll-2",
    "standardCode": "OLL 19",
    "videoId": "OUTQriBA888",
    "videoTitle": "OLL Algorithms - OLL 19",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 19)",
        "algorithm": "r' R U R U R' U' M' R' F R F'"
      }
    ]
  },
  "oll-PT8": {
    "groupId": "oll-2",
    "standardCode": "OLL 18",
    "videoId": "2jrDoX0AQCc",
    "videoTitle": "OLL Algorithms - OLL 18",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 18)",
        "algorithm": "r U R' U R U2' r2 U' R U' R' U2' r"
      }
    ]
  },
  "oll-LN1": {
    "groupId": "oll-3",
    "standardCode": "OLL 52",
    "videoId": "ZuRxOkExG8o",
    "videoTitle": "OLL Algorithms - OLL 52",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 52)",
        "algorithm": "R' F' U' F U' R U R' U R"
      }
    ]
  },
  "oll-LN2": {
    "groupId": "oll-3",
    "standardCode": "OLL 55",
    "videoId": "QDehoJhTOtY",
    "videoTitle": "OLL Algorithms - OLL 55",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 55)",
        "algorithm": "R' F U R U' R2' F' R2 U R' U' R"
      }
    ]
  },
  "oll-LN3": {
    "groupId": "oll-3",
    "standardCode": "OLL 51",
    "videoId": "wntbjuYVMJs",
    "videoTitle": "OLL Algorithms - OLL 51 [fRUf]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 51)",
        "algorithm": "F U R U' R' U R U' R' F'"
      }
    ]
  },
  "oll-LN4": {
    "groupId": "oll-3",
    "standardCode": "OLL 56",
    "videoId": "KZkE5GBzS9k",
    "videoTitle": "OLL Algorithms - OLL 56",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 56)",
        "algorithm": "r U r' U R U' R' U R U' M' U' r'"
      }
    ]
  },
  "oll-SL1": {
    "groupId": "oll-4",
    "standardCode": "OLL 54",
    "videoId": "gydKjGqInfg",
    "videoTitle": "OLL Algorithms - OLL 54",
    "altAlgorithms": []
  },
  "oll-SL2": {
    "groupId": "oll-4",
    "standardCode": "OLL 49",
    "videoId": "dQrWHwyT8bo",
    "videoTitle": "OLL Algorithms - OLL 49",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 49)",
        "algorithm": "r U' r2' U r2 U r2' U' r"
      }
    ]
  },
  "oll-SL3": {
    "groupId": "oll-4",
    "standardCode": "OLL 47",
    "videoId": "gTDSTIKmA40",
    "videoTitle": "OLL Algorithms - OLL 47 [FLUF]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 47)",
        "algorithm": "F R' F' R U2 R U' R' U R U2 R'"
      }
    ]
  },
  "oll-SL4": {
    "groupId": "oll-4",
    "standardCode": "OLL 53",
    "videoId": "FV3aJg0kmIw",
    "videoTitle": "OLL Algorithms - OLL 53",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 53)",
        "algorithm": "l' U' L U' L' U L U' L' U2 l"
      }
    ]
  },
  "oll-SL5": {
    "groupId": "oll-4",
    "standardCode": "OLL 50",
    "videoId": "0jwU3QUs93g",
    "videoTitle": "OLL Algorithms - OLL 50",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 50)",
        "algorithm": "l' U l2 U' l2' U' l2 U l'"
      }
    ]
  },
  "oll-SL6": {
    "groupId": "oll-4",
    "standardCode": "OLL 48",
    "videoId": "-yAt0RgMmsY",
    "videoTitle": "OLL Algorithms - OLL 48",
    "altAlgorithms": []
  },
  "oll-Q1": {
    "groupId": "oll-5",
    "standardCode": "OLL 6",
    "videoId": "xtuAlp8AAj8",
    "videoTitle": "OLL Algorithms - OLL 6",
    "altAlgorithms": []
  },
  "oll-Q2": {
    "groupId": "oll-5",
    "standardCode": "OLL 5",
    "videoId": "zDAhS61IFlw",
    "videoTitle": "OLL Algorithms - OLL 5",
    "altAlgorithms": []
  },
  "oll-SZ1": {
    "groupId": "oll-6",
    "standardCode": "OLL 7",
    "videoId": "Ls-uPCQbjqg",
    "videoTitle": "OLL Algorithms - OLL 7",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 7)",
        "algorithm": "r U R' U R U2' r'"
      }
    ]
  },
  "oll-SZ2": {
    "groupId": "oll-6",
    "standardCode": "OLL 12",
    "videoId": "E5WsvlCzOrM",
    "videoTitle": "OLL Algorithms - OLL 12",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 12)",
        "algorithm": "M' R' U' R U' R' U2 R U' R r'"
      }
    ]
  },
  "oll-SZ3": {
    "groupId": "oll-6",
    "standardCode": "OLL 41",
    "videoId": "AmxQNjhBzfk",
    "videoTitle": "OLL Algorithms - OLL 41",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 41)",
        "algorithm": "R U R' U R U2 R' F R U R' U' F'"
      }
    ]
  },
  "oll-SZ4": {
    "groupId": "oll-6",
    "standardCode": "OLL 30",
    "videoId": "HSDYQ3F9_GQ",
    "videoTitle": "OLL Algorithms - OLL 30",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 30)",
        "algorithm": "r' D' r U' r' D r2 U' r' U r U r'"
      }
    ]
  },
  "oll-SZ5": {
    "groupId": "oll-6",
    "standardCode": "OLL 8",
    "videoId": "Vptj1rtxcxA",
    "videoTitle": "OLL Algorithms - OLL 8",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 8)",
        "algorithm": "l' U' L U' L' U2 l"
      }
    ]
  },
  "oll-SZ6": {
    "groupId": "oll-6",
    "standardCode": "OLL 11",
    "videoId": "YsNvf0oUw9U",
    "videoTitle": "OLL Algorithms - OLL 11",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 11)",
        "algorithm": "S' U2 R U R' U R U2' R' S"
      }
    ]
  },
  "oll-SZ7": {
    "groupId": "oll-6",
    "standardCode": "OLL 42",
    "videoId": "uL5R2Hx2fV8",
    "videoTitle": "OLL Algorithms - OLL 42",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 42)",
        "algorithm": "R' F R F' R' F R F' R U R' U' R U R'"
      }
    ]
  },
  "oll-SZ8": {
    "groupId": "oll-6",
    "standardCode": "OLL 29",
    "videoId": "0JlTP_cMNVw",
    "videoTitle": "OLL Algorithms - OLL 29 [rUD]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 29)",
        "algorithm": "l D l' U l D' l2' U l U' l' U' l"
      }
    ]
  },
  "oll-FSH1": {
    "groupId": "oll-7",
    "standardCode": "OLL 37",
    "videoId": "1uNKnyKiFOo",
    "videoTitle": "OLL Algorithms - OLL 37",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 37)",
        "algorithm": "F R' F' R U R U' R'"
      }
    ]
  },
  "oll-FSH2": {
    "groupId": "oll-7",
    "standardCode": "OLL 35",
    "videoId": "bG14LWhXWCk",
    "videoTitle": "OLL Algorithms - OLL 35",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 35)",
        "algorithm": "R U2' R2' F R F' R U2' R'"
      }
    ]
  },
  "oll-FSH3": {
    "groupId": "oll-7",
    "standardCode": "OLL 9",
    "videoId": "1tkJ78gxtfU",
    "videoTitle": "OLL Algorithms - OLL 9",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 9)",
        "algorithm": "R U R' U' R' F R2 U R' U' F'"
      }
    ]
  },
  "oll-FSH4": {
    "groupId": "oll-7",
    "standardCode": "OLL 10",
    "videoId": "RPjJagkkvwM",
    "videoTitle": "OLL Algorithms - OLL 10",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 10)",
        "algorithm": "r R2' U2 R U R' U R U R r'"
      }
    ]
  },
  "oll-C1": {
    "groupId": "oll-8",
    "standardCode": "OLL 46",
    "videoId": "AQynWJ4dAjk",
    "videoTitle": "OLL Algorithms - OLL 46",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 46)",
        "algorithm": "R' U' R' F R F' U R"
      }
    ]
  },
  "oll-C2": {
    "groupId": "oll-8",
    "standardCode": "OLL 34",
    "videoId": "tOB1D8nmMIs",
    "videoTitle": "OLL Algorithms - OLL 34",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 34)",
        "algorithm": "f R f' U' r' U' R U M'"
      }
    ]
  },
  "oll-L1": {
    "groupId": "oll-9",
    "standardCode": "OLL 14",
    "videoId": "xEoC4d91yAc",
    "videoTitle": "OLL Algorithms - OLL 14",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 14)",
        "algorithm": "R' F R U R' F' R F U' F'"
      }
    ]
  },
  "oll-L2": {
    "groupId": "oll-9",
    "standardCode": "OLL 15",
    "videoId": "VeG5V1a6pHA",
    "videoTitle": "OLL Algorithms - OLL 15 [rRU]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 15)",
        "algorithm": "l' U' l L' U' L U l' U l"
      }
    ]
  },
  "oll-L3": {
    "groupId": "oll-9",
    "standardCode": "OLL 13",
    "videoId": "Xz96dRD2DaI",
    "videoTitle": "OLL Algorithms - OLL 13",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 13)",
        "algorithm": "F U R U' R2' F' R U R U' R'"
      }
    ]
  },
  "oll-L4": {
    "groupId": "oll-9",
    "standardCode": "OLL 16",
    "videoId": "Gar0BFyHWXs",
    "videoTitle": "OLL Algorithms - OLL 16",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 16)",
        "algorithm": "r U r' R U R' U' r U' r'"
      }
    ]
  },
  "oll-P1": {
    "groupId": "oll-10",
    "standardCode": "OLL 44",
    "videoId": "CeqGe0Q1wMg",
    "videoTitle": "OLL Algorithms - OLL 44 [FURF]",
    "altAlgorithms": []
  },
  "oll-P2": {
    "groupId": "oll-10",
    "standardCode": "OLL 32",
    "videoId": "fK4goEB_xPg",
    "videoTitle": "OLL Algorithms - OLL 32",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 32)",
        "algorithm": "L U F' U' L' U L F L'"
      }
    ]
  },
  "oll-P3": {
    "groupId": "oll-10",
    "standardCode": "OLL 43",
    "videoId": "hQdWbvmddmQ",
    "videoTitle": "OLL Algorithms - OLL 43 [LUF]",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 43)",
        "algorithm": "R' U' F' U F R"
      }
    ]
  },
  "oll-P4": {
    "groupId": "oll-10",
    "standardCode": "OLL 31",
    "videoId": "d5krfXeAvZ8",
    "videoTitle": "OLL Algorithms - OLL 31",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 31)",
        "algorithm": "R' U' F U R U' R' F' R"
      }
    ]
  },
  "oll-T1": {
    "groupId": "oll-11",
    "standardCode": "OLL 33",
    "videoId": "yw6EhRi2Ylo",
    "videoTitle": "OLL Algorithms - OLL 33",
    "altAlgorithms": []
  },
  "oll-T2": {
    "groupId": "oll-11",
    "standardCode": "OLL 45",
    "videoId": "3HJQsUqEqyM",
    "videoTitle": "OLL Algorithms - OLL 45",
    "altAlgorithms": []
  },
  "oll-W1": {
    "groupId": "oll-12",
    "standardCode": "OLL 38",
    "videoId": "-OHDLxFILFU",
    "videoTitle": "OLL Algorithms - OLL 38",
    "altAlgorithms": []
  },
  "oll-W2": {
    "groupId": "oll-12",
    "standardCode": "OLL 36",
    "videoId": "6E5tMt6BGog",
    "videoTitle": "OLL Algorithms - OLL 36",
    "altAlgorithms": []
  },
  "oll-Z1": {
    "groupId": "oll-13",
    "standardCode": "OLL 40",
    "videoId": "fYZxskw2EgI",
    "videoTitle": "OLL Algorithms - OLL 40",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 40)",
        "algorithm": "f R' F' R U R U' R' S'"
      }
    ]
  },
  "oll-Z2": {
    "groupId": "oll-13",
    "standardCode": "OLL 39",
    "videoId": "frAvYb9HoYo",
    "videoTitle": "OLL Algorithms - OLL 39",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 39)",
        "algorithm": "f' L F L' U' L' U L S"
      }
    ]
  },
  "oll-4C1": {
    "groupId": "oll-14",
    "standardCode": "OLL 28",
    "videoId": "blOdiGsmlQQ",
    "videoTitle": "OLL Algorithms - OLL 28",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 28)",
        "algorithm": "r U R' U' r' R U R U' R'"
      }
    ]
  },
  "oll-4C2": {
    "groupId": "oll-14",
    "standardCode": "OLL 57",
    "videoId": "qHvJd0pk41Q",
    "videoTitle": "OLL Algorithms - OLL 57",
    "altAlgorithms": [
      {
        "label": "J Perm Fingertrick (OLL 57)",
        "algorithm": "R U R' U' M' U R U' r'"
      }
    ]
  }
};

const F2L_GROUP_VIDEOS: Record<string, CfopVideoRef> = {
  'f2l-1': { videoId: YT_CUBEHEAD_F2L, startSec: 154, channel: 'CubeHead', title: 'All Standard F2L — Easy Inserts (4)', matchLevel: 'group' },
  'f2l-2': { videoId: YT_CUBEHEAD_F2L, startSec: 277, channel: 'CubeHead', title: 'All Standard F2L — Disconnected & Connected Pairs', matchLevel: 'group' },
  'f2l-3': { videoId: YT_CUBEHEAD_F2L, startSec: 697, channel: 'CubeHead', title: 'All Standard F2L — White Up / Connected Pairs', matchLevel: 'group' },
  'f2l-4': { videoId: YT_CUBEHEAD_F2L, startSec: 418, channel: 'CubeHead', title: 'All Standard F2L — Corner in Slot (6)', matchLevel: 'group' },
  'f2l-5': { videoId: YT_CUBEHEAD_F2L, startSec: 517, channel: 'CubeHead', title: 'All Standard F2L — Edge in Slot (6)', matchLevel: 'group' },
  'f2l-6': { videoId: YT_CUBEHEAD_F2L, startSec: 856, channel: 'CubeHead', title: 'All Standard F2L — Both Pieces in Slot (5)', matchLevel: 'group' },
};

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

  const ollData = OLL_CASE_DATA[caseId];
  if (ollData) {
    return {
      standardCode: ollData.standardCode,
      altAlgorithms: ollData.altAlgorithms,
      video: {
        videoId: ollData.videoId,
        startSec: 0,
        channel: 'SpeedCubeDB',
        title: ollData.videoTitle,
        matchLevel: 'case',
      },
      secondaryVideo: OLL_GROUP_SECONDARY[ollData.groupId],
    };
  }

  const meta = CASE_GROUP_INDEX[caseId];
  if (meta?.category === 'f2l') {
    const video = F2L_GROUP_VIDEOS[meta.groupId];
    if (video) {
      return {
        altAlgorithms: [],
        video,
      };
    }
  }

  return null;
}

export function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getYouTubeEmbedUrl(ref: CfopVideoRef): string {
  const startParam = ref.startSec > 0 ? `start=${ref.startSec}&` : '';
  return `https://www.youtube.com/embed/${ref.videoId}?${startParam}rel=0&modestbranding=1`;
}

export function getYouTubeWatchUrl(ref: CfopVideoRef): string {
  return ref.startSec > 0
    ? `https://youtu.be/${ref.videoId}?t=${ref.startSec}`
    : `https://youtu.be/${ref.videoId}`;
}
