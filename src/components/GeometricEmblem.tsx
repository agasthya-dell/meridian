import { useState, type PointerEvent } from 'react';

interface EmblemProps {
  variant: 'violet-cube' | 'dark-torus';
  size?: number;
}

/**
 * Interactive 3D geometric card emblems built with real hardware-accelerated
 * CSS preserve-3d geometry (zero static images, zero extra WebGL context load).
 * Move pointer or drag across an emblem to physically tilt and spin it in 3D.
 */
export function GeometricEmblem({ variant, size = 40 }: EmblemProps) {
  const [rot, setRot] = useState(() =>
    variant === 'violet-cube' ? { x: -24, y: 34 } : { x: 22, y: -18 }
  );
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    if (dragging) {
      setRot((prev) => ({
        x: prev.x - e.movementY * 1.6,
        y: prev.y + e.movementX * 1.6,
      }));
      return;
    }
    setRot(
      variant === 'violet-cube'
        ? { x: -24 - ny * 26, y: 34 + nx * 32 }
        : { x: 22 - ny * 28, y: -18 + nx * 34 }
    );
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    setDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handlePointerLeave = () => {
    setDragging(false);
    setRot(variant === 'violet-cube' ? { x: -24, y: 34 } : { x: 22, y: -18 });
  };

  if (variant === 'violet-cube') {
    const half = size * 0.34;
    const faceBase = size * 0.68;
    const faces: Array<{ transform: string; bg: string; border: string }> = [
      {
        transform: `translateZ(${half}px)`,
        bg: 'linear-gradient(135deg, rgba(168,158,255,0.92), rgba(76,56,228,0.88))',
        border: 'rgba(225,220,255,0.75)',
      },
      {
        transform: `rotateY(180deg) translateZ(${half}px)`,
        bg: 'linear-gradient(135deg, rgba(58,42,196,0.9), rgba(22,12,110,0.92))',
        border: 'rgba(130,118,255,0.55)',
      },
      {
        transform: `rotateY(90deg) translateZ(${half}px)`,
        bg: 'linear-gradient(135deg, rgba(112,96,255,0.92), rgba(38,22,162,0.9))',
        border: 'rgba(180,172,255,0.65)',
      },
      {
        transform: `rotateY(-90deg) translateZ(${half}px)`,
        bg: 'linear-gradient(135deg, rgba(84,66,238,0.92), rgba(28,16,128,0.92))',
        border: 'rgba(160,148,255,0.6)',
      },
      {
        transform: `rotateX(90deg) translateZ(${half}px)`,
        bg: 'linear-gradient(135deg, rgba(210,204,255,0.95), rgba(118,104,255,0.88))',
        border: 'rgba(245,244,255,0.85)',
      },
      {
        transform: `rotateX(-90deg) translateZ(${half}px)`,
        bg: 'linear-gradient(135deg, rgba(32,18,136,0.95), rgba(14,8,72,0.95))',
        border: 'rgba(104,90,235,0.5)',
      },
    ];

    const innerSize = faceBase * 0.54;
    const innerHalf = innerSize / 2;

    return (
      <div
        data-testid="emblem-3d-cube"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className="relative flex shrink-0 items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
        style={{
          width: size,
          height: size,
          perspective: size * 4.5,
        }}
        title="Move or drag to rotate 3D cube"
        aria-hidden="true"
      >
        <div
          className="relative transition-transform duration-300 ease-out will-change-transform"
          style={{
            width: faceBase,
            height: faceBase,
            transformStyle: 'preserve-3d',
            transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
          }}
        >
          {faces.map((f, i) => (
            <span
              key={i}
              className="absolute inset-0 rounded-[4px]"
              style={{
                background: f.bg,
                border: `1px solid ${f.border}`,
                boxShadow: 'inset 0 0 8px rgba(255,255,255,0.32)',
                transform: f.transform,
              }}
            />
          ))}

          {/* Nested glowing inner core cube giving ribbed layered glass depth */}
          <span
            className="absolute rounded-[3px]"
            style={{
              width: innerSize,
              height: innerSize,
              left: (faceBase - innerSize) / 2,
              top: (faceBase - innerSize) / 2,
              background: 'linear-gradient(135deg, #d7d2ff, #5d49f2)',
              transform: `translateZ(${innerHalf * 0.2}px) rotateZ(45deg)`,
              boxShadow: '0 0 10px rgba(155,145,255,0.85)',
              opacity: 0.72,
            }}
          />
        </div>
      </div>
    );
  }

  // Interactive 3D depth-stacked obsidian ribbed turbine torus (zero image, preserve-3d layers)
  const finCount = 24;
  const cx = 24;
  const cy = 24;
  const layers = [
    { z: -6, opacity: 0.42, color: '#45389c' },
    { z: -3, opacity: 0.62, color: '#5b4de0' },
    { z: 0, opacity: 0.92, color: '#7d72ff' },
    { z: 3, opacity: 0.78, color: '#a59bff' },
    { z: 6, opacity: 0.55, color: '#d4cfff' },
  ];

  return (
    <div
      data-testid="emblem-3d-torus"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      className="relative flex shrink-0 items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
      style={{
        width: size,
        height: size,
        perspective: size * 4.2,
      }}
      title="Move or drag to tilt 3D torus"
      aria-hidden="true"
    >
      <div
        className="relative h-full w-full transition-transform duration-300 ease-out will-change-transform group-hover:scale-105"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
        }}
      >
        {layers.map((layer) => (
          <svg
            key={layer.z}
            width={size}
            height={size}
            viewBox="0 0 48 48"
            fill="none"
            className="absolute inset-0"
            style={{
              transform: `translateZ(${layer.z * (size / 44)}px)`,
              opacity: layer.opacity,
            }}
          >
            {Array.from({ length: finCount }, (_, i) => {
              const angle = (i / finCount) * 360 + layer.z * 2.8;
              return (
                <ellipse
                  key={i}
                  cx={cx}
                  cy={cy - 11.5}
                  rx={2.15}
                  ry={6.9}
                  transform={`rotate(${angle} ${cx} ${cy})`}
                  fill={layer.color}
                />
              );
            })}
            <circle cx={cx} cy={cy} r={6.1} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.9" />
          </svg>
        ))}
      </div>
    </div>
  );
}

