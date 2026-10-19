import React from 'react';
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from 'remotion';
import { Frase } from '../components/Frase';
import { COLOR } from '../theme';
import { BENEFICIOS } from '../timeline';

const DURACION_PAR = 120; // 4 s

const Par: React.FC<{ izquierda: string; derecha: string; acento: string }> = ({
  izquierda,
  derecha,
  acento,
}) => {
  const frame = useCurrentFrame();

  const entrada1 = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: 'clamp' });
  const subrayado1 = interpolate(frame, [6, 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const entrada2 = interpolate(frame, [45, 58], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const subrayado2 = interpolate(frame, [54, 78], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', gap: 40 }}>
      <div style={{ opacity: entrada1, transform: `translateY(${(1 - entrada1) * 26}px)` }}>
        <Frase texto={izquierda} acento={acento} color={COLOR.negro} tamano={150} avanceSubrayado={subrayado1} />
      </div>
      <div style={{ opacity: entrada2, transform: `translateY(${(1 - entrada2) * 26}px)` }}>
        <Frase texto={derecha} acento={acento} color={COLOR.negro} tamano={150} avanceSubrayado={subrayado2} />
      </div>
    </AbsoluteFill>
  );
};

/** Escena 7 (162–170 s): dos pares de frases de 4 s sobre blanco. */
export const Beneficios: React.FC = () => (
  <AbsoluteFill style={{ background: COLOR.blanco }}>
    {BENEFICIOS.map(([izquierda, derecha], i) => (
      <Sequence key={izquierda} from={i * DURACION_PAR} durationInFrames={DURACION_PAR}>
        <Par
          izquierda={izquierda}
          derecha={derecha}
          acento={i === 0 ? COLOR.rojo : COLOR.verde}
        />
      </Sequence>
    ))}
  </AbsoluteFill>
);
