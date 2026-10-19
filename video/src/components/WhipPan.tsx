import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';

const DURACION = 8;

/** Transición de 8 frames: barrido horizontal con desenfoque de movimiento. */
export const WhipPan: React.FC<{ children: React.ReactNode; direccion?: 1 | -1 }> = ({
  children,
  direccion = 1,
}) => {
  const frame = useCurrentFrame();

  const avance = interpolate(frame, [0, DURACION], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const desplazamiento = (1 - avance) * 1920 * 0.55 * direccion;
  const desenfoque = interpolate(frame, [0, DURACION], [26, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        transform: `translateX(${desplazamiento}px)`,
        filter: desenfoque > 0.4 ? `blur(${desenfoque}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};
