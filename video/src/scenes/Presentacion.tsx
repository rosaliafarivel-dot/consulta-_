import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Marca } from '../components/Marca';
import { Frase } from '../components/Frase';
import { COLOR } from '../theme';

/** Escena 3 (20–28 s): barrido blanco, logo al centro y dos líneas por beat. */
export const Presentacion: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Barrido blanco que entra de izquierda a derecha y descubre la escena.
  const barrido = interpolate(frame, [0, 14], [0, 100], { extrapolateRight: 'clamp' });

  const entradaLogo = spring({
    frame: frame - 10,
    fps,
    config: { damping: 12, mass: 0.7, stiffness: 120 },
  });

  const subrayadoConoce = interpolate(frame, [52, 78], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const entradaLinea1 = spring({
    frame: frame - 45,
    fps,
    config: { damping: 18, mass: 0.6, stiffness: 140 },
  });
  const entradaLinea2 = spring({
    frame: frame - 90,
    fps,
    config: { damping: 18, mass: 0.6, stiffness: 140 },
  });
  const subrayadoHosp = interpolate(frame, [98, 124], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: COLOR.blanco,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 60,
        clipPath: `inset(0 ${100 - barrido}% 0 0)`,
      }}
    >
      <div
        style={{
          opacity: entradaLogo,
          transform: `scale(${interpolate(entradaLogo, [0, 1], [0.6, 1])})`,
        }}
      >
        <Marca tamano={136} />
      </div>

      <div
        style={{
          opacity: entradaLinea1,
          transform: `translateY(${(1 - entradaLinea1) * 30}px)`,
        }}
      >
        <Frase
          texto="Conoce **Integra**"
          acento={COLOR.verde}
          color={COLOR.negro}
          tamano={104}
          avanceSubrayado={subrayadoConoce}
        />
      </div>

      <div
        style={{
          opacity: entradaLinea2,
          transform: `translateY(${(1 - entradaLinea2) * 30}px)`,
        }}
      >
        <Frase
          texto="El sistema de gestión **hospitalaria**"
          acento={COLOR.verde}
          color={COLOR.grisTexto}
          tamano={62}
          peso={600}
          avanceSubrayado={subrayadoHosp}
          style={{ maxWidth: 1500 }}
        />
      </div>
    </AbsoluteFill>
  );
};
