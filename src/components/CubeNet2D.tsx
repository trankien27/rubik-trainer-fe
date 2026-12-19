import { useMemo } from 'react';
import { applyScramble, FACE_COLORS, type FaceKey } from '../lib/cubeEngine';

interface CubeNet2DProps {
  scramble: string;
  stickerSize?: number;
}

export function CubeNet2D({ scramble, stickerSize = 14 }: CubeNet2DProps) {
  const cube = useMemo(() => applyScramble(scramble), [scramble]);

  const gap = 2;
  const faceSize = stickerSize * 3 + gap * 2;
  const faceGap = 6;
  const width = faceSize * 4 + faceGap * 3 + 4;
  const height = faceSize * 3 + faceGap * 2 + 4;

  const facePositions: { key: FaceKey; col: number; row: number }[] = [
    { key: 'U', col: 1, row: 0 },
    { key: 'L', col: 0, row: 1 },
    { key: 'F', col: 1, row: 1 },
    { key: 'R', col: 2, row: 1 },
    { key: 'B', col: 3, row: 1 },
    { key: 'D', col: 1, row: 2 },
  ];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="select-none"
      role="img"
      aria-label="2D Scramble Preview"
    >
      {facePositions.map(({ key, col, row }) => {
        const fx = 2 + col * (faceSize + faceGap);
        const fy = 2 + row * (faceSize + faceGap);
        return (
          <g key={key}>
            {cube[key].map((colorFace, idx) => {
              const r = Math.floor(idx / 3);
              const c = idx % 3;
              const x = fx + c * (stickerSize + gap);
              const y = fy + r * (stickerSize + gap);
              return (
                <rect
                  key={idx}
                  x={x}
                  y={y}
                  width={stickerSize}
                  height={stickerSize}
                  rx={2.5}
                  fill={FACE_COLORS[colorFace]}
                  stroke="#111827"
                  strokeWidth={1.4}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
