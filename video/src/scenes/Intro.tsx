import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Marca } from '../components/Marca';
import { Frase } from '../components/Frase';
import { COLOR, FUENTE } from '../theme';

/** Escena 1 (0–6 s): logo con spring + destello rojo, eslogan palabra por palabra. */
export const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrada = spring({
    frame,
    fps,
    config: { damping: 9, mass: 0.8, stiffness: 110 },
  });
  // 0 → 1.15 → 1
  const escala = interpolate(entrada, [0, 0.62, 1], [0, 1.15, 1]);
  const trazo = interpolate(frame, [4, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const destello = interpolate(frame, [14, 22, 34], [0, 0.5, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Eslogan: "Todo el hospital." (beat 3) → "Un solo sistema." (beat 5)
  const palabras = interpolate(frame, [45, 105], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const subrayado = interpolate(frame, [96, 126], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const entidad = interpolate(frame, [120, 140], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ background: COLOR.blanco, alignItems: 'center', justifyContent: 'center', gap: 56 }}>
      <AbsoluteFill style={{ background: COLOR.rojo, opacity: destello }} />

      <div style={{ transform: `scale(${escala})` }}>
        <Marca tamano={128} avanceTrazo={trazo} />
      </div>

      <Frase
        texto="Todo el hospital. **Un solo** sistema."
        acento={COLOR.rojo}
        color={COLOR.negro}
        tamano={82}
        palabrasVisibles={palabras}
        avanceSubrayado={subrayado}
        style={{ maxWidth: 1500 }}
      />

      <div
        style={{
          fontFamily: FUENTE,
          fontSize: 34,
          fontWeight: 500,
          letterSpacing: '0.12em',
          color: COLOR.grisTexto,
          opacity: entidad,
        }}
      >
        Integra · Red Integralia
      </div>
    </AbsoluteFill>
  );
};
