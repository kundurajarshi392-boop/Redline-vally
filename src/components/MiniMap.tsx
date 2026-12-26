import { useMemo } from 'react';
import { RacerMapDot } from '../types/game';

interface MiniMapProps {
  outline: Array<{ x: number; z: number }>;
  dots: RacerMapDot[];
  compact?: boolean;
}

export function MiniMap({ outline, dots, compact = false }: MiniMapProps) {
  const { pathD, mapCoord } = useMemo(() => {
    if (outline.length === 0) {
      return {
        pathD: '',
        mapCoord: () => ({ x: 70, y: 70 }),
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const p of outline) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const pad = 16;
    const size = 140;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = (size - pad * 2) / Math.max(spanX, spanZ);

    const offsetX = (size - spanX * scale) * 0.5 - minX * scale;
    const offsetY = (size - spanZ * scale) * 0.5 - minZ * scale;

    const project = (x: number, z: number) => ({
      x: x * scale + offsetX,
      y: z * scale + offsetY,
    });

    const d = outline
      .map((p, idx) => {
        const pt = project(p.x, p.z);
        return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ') + ' Z';

    return { pathD: d, mapCoord: project };
  }, [outline]);

  if (!pathD) return null;

  const pxSize = compact ? 84 : 140;

  return (
    <div className={`bg-[#0B0E14]/90 border border-white/10 rounded-lg ${compact ? 'p-1' : 'p-2'}`}>
      <svg width={pxSize} height={pxSize} viewBox="0 0 140 140" className="block">
        <path
          d={pathD}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={6}
          strokeLinejoin="round"
        />
        <path
          d={pathD}
          fill="none"
          stroke="#94A3B8"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {dots.map((dot) => {
          const pt = mapCoord(dot.x, dot.z);
          if (dot.isPlayer) {
            const deg = (-dot.heading * 180) / Math.PI;
            return (
              <g key={dot.id} transform={`translate(${pt.x}, ${pt.y}) rotate(${deg})`}>
                <polygon
                  points="0,-6 4.5,5 0,2.5 -4.5,5"
                  fill="#FF3B30"
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
              </g>
            );
          }
          return (
            <circle
              key={dot.id}
              cx={pt.x}
              cy={pt.y}
              r={3.5}
              fill={dot.color}
              stroke="#090B0F"
              strokeWidth={1}
            />
          );
        })}
      </svg>
    </div>
  );
}
