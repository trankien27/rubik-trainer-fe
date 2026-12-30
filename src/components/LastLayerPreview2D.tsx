import { useMemo } from 'react';
import { computeLastLayerCase, LL_COLORS } from '../lib/lastLayerEngine';

interface LastLayerPreview2DProps {
  algorithm: string;
  size?: number;
  className?: string;
}

/**
 * Standard VisualCube / SpeedCubeDB / BestSiteEver Top-Down 2D Last-Layer Diagram.
 * Shows the 3x3 U-face (Yellow = oriented) plus 12 side strips (B, R, F, L)
 * so every ZBLL / COLL / PLL / OLL case is immediately recognizable.
 */
export function LastLayerPreview2D({
  algorithm,
  size = 92,
  className = '',
}: LastLayerPreview2DProps) {
  const ll = useMemo(() => computeLastLayerCase(algorithm), [algorithm]);

  // Coordinate space: 100 x 100
  // Side strips: thickness 11, gap 2.5
  // Center 3x3: starts at (17, 17), cell 20x20 with 3px gap -> 66x66 (17..83)
  const cell = 20;
  const gap = 3;
  const start = 17;
  const stripThick = 10;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`select-none shrink-0 ${className}`}
      role="img"
      aria-label="Sơ đồ tầng cuối 2D (ZBLL)"
    >
      {/* Dark cube plastic base behind 3x3 */}
      <rect
        x={start - 3}
        y={start - 3}
        width={cell * 3 + gap * 2 + 6}
        height={cell * 3 + gap * 2 + 6}
        rx={6}
        fill="#18181b"
      />

      {/* Top side strip (Back face: B2, B1, B0) */}
      {ll.top.map((face, i) => (
        <rect
          key={`t-${i}`}
          x={start + i * (cell + gap)}
          y={2.5}
          width={cell}
          height={stripThick}
          rx={2.5}
          fill={LL_COLORS[face]}
          stroke="#18181b"
          strokeWidth={1.6}
        />
      ))}

      {/* Bottom side strip (Front face: F0, F1, F2) */}
      {ll.bottom.map((face, i) => (
        <rect
          key={`b-${i}`}
          x={start + i * (cell + gap)}
          y={100 - 2.5 - stripThick}
          width={cell}
          height={stripThick}
          rx={2.5}
          fill={LL_COLORS[face]}
          stroke="#18181b"
          strokeWidth={1.6}
        />
      ))}

      {/* Left side strip (Left face: L0, L1, L2) */}
      {ll.left.map((face, i) => (
        <rect
          key={`l-${i}`}
          x={2.5}
          y={start + i * (cell + gap)}
          width={stripThick}
          height={cell}
          rx={2.5}
          fill={LL_COLORS[face]}
          stroke="#18181b"
          strokeWidth={1.6}
        />
      ))}

      {/* Right side strip (Right face: R2, R1, R0) */}
      {ll.right.map((face, i) => (
        <rect
          key={`r-${i}`}
          x={100 - 2.5 - stripThick}
          y={start + i * (cell + gap)}
          width={stripThick}
          height={cell}
          rx={2.5}
          fill={LL_COLORS[face]}
          stroke="#18181b"
          strokeWidth={1.6}
        />
      ))}

      {/* Center U-face 3x3 stickers */}
      {ll.u.map((face, idx) => {
        const row = Math.floor(idx / 3);
        const col = idx % 3;
        return (
          <rect
            key={`u-${idx}`}
            x={start + col * (cell + gap)}
            y={start + row * (cell + gap)}
            width={cell}
            height={cell}
            rx={3}
            fill={LL_COLORS[face]}
            stroke="#18181b"
            strokeWidth={1.4}
          />
        );
      })}
    </svg>
  );
}
