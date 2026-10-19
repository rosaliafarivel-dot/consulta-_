import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLOR, FUENTE, PALETA, type Acento } from '../theme';

interface Props {
  numero: string;
  titulo: string;
  acento: Acento;
}

/** Tarjeta de capítulo de 2 s: número enorme y título sobre el color de acento. */
export const TarjetaCapitulo: React.FC<Props> = ({ numero, titulo, acento }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { acento: color } = PALETA[acento];

  // El amarillo necesita texto oscuro para contrastar sobre el propio acento.
  const textoSobreAcento = acento === 'amarillo' ? COLOR.negro : COLOR.blanco;

  const entrada = spring({
    frame,
    fps,
    config: { damping: 15, mass: 0.6, stiffness: 130 },
  });
  const entradaTitulo = spring({
    frame: frame - 6,
    fps,
    config: { damping: 16, mass: 0.6, stiffness: 130 },
  });

  const cortina = interpolate(frame, [0, 10], [0, 100], {
    extrapolateRight: 'clamp',
  });

  return (
    <div style={{ width: '100%', height: '100%', background: color, position: 'relative', overflow: 'hidden' }}>
      {/* Barrido de entrada del color de acento */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: color,
          clipPath: `inset(0 ${100 - cortina}% 0 0)`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          fontFamily: FUENTE,
          color: textoSobreAcento,
        }}
      >
        <div
          style={{
            fontSize: 420,
            fontWeight: 700,
            lineHeight: 0.9,
            letterSpacing: '-0.04em',
            opacity: entrada,
            transform: `scale(${interpolate(entrada, [0, 1], [0.7, 1])})`,
          }}
        >
          {numero}
        </div>
        <div
          style={{
            fontSize: 92,
            fontWeight: 600,
            letterSpacing: '0.02em',
            opacity: entradaTitulo,
            transform: `translateY(${(1 - entradaTitulo) * 30}px)`,
          }}
        >
          {titulo}
        </div>
      </div>
    </div>
  );
};
