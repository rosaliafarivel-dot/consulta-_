import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Marca } from '../components/Marca';
import { Frase } from '../components/Frase';
import { COLOR, FUENTE } from '../theme';

/** Escena 8 (170–180 s): logo, claim, CTA, franja tricolor y fundido a blanco. */
export const Cierre: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entradaLogo = spring({
    frame,
    fps,
    config: { damping: 11, mass: 0.8, stiffness: 115 },
  });
  const entradaClaim = spring({
    frame: frame - 22,
    fps,
    config: { damping: 18, mass: 0.6, stiffness: 140 },
  });
  const subrayado = interpolate(frame, [34, 62], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const entradaCta = spring({
    frame: frame - 60,
    fps,
    config: { damping: 14, mass: 0.6, stiffness: 130 },
  });

  const franja = interpolate(frame, [96, 150], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Los últimos 15 frames funden a blanco.
  const fundido = interpolate(frame, [285, 300], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ background: COLOR.blanco, alignItems: 'center', justifyContent: 'center', gap: 56 }}>
      <div style={{ opacity: entradaLogo, transform: `scale(${interpolate(entradaLogo, [0, 1], [0.5, 1])})` }}>
        <Marca tamano={140} />
      </div>

      <div style={{ opacity: entradaClaim, transform: `translateY(${(1 - entradaClaim) * 28}px)` }}>
        <Frase
          texto="Integra, la salud **integrada**."
          acento={COLOR.verde}
          color={COLOR.negro}
          tamano={92}
          avanceSubrayado={subrayado}
        />
      </div>

      <div
        style={{
          opacity: entradaCta,
          transform: `scale(${interpolate(entradaCta, [0, 1], [0.86, 1])})`,
          background: COLOR.rojo,
          color: COLOR.blanco,
          fontFamily: FUENTE,
          fontSize: 44,
          fontWeight: 600,
          padding: '30px 66px',
          borderRadius: 999,
          boxShadow: '0 20px 50px rgba(226, 30, 42, 0.32)',
        }}
      >
        Solicita tu <strong style={{ fontWeight: 800 }}>demostración</strong>
      </div>

      {/* Franja tricolor que se dibuja de izquierda a derecha */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 26,
          display: 'flex',
          clipPath: `inset(0 ${100 - franja}% 0 0)`,
        }}
      >
        <div style={{ flex: 1, background: COLOR.rojo }} />
        <div style={{ flex: 1, background: COLOR.amarillo }} />
        <div style={{ flex: 1, background: COLOR.verde }} />
      </div>

      <AbsoluteFill style={{ background: COLOR.blanco, opacity: fundido, pointerEvents: 'none' }} />
    </AbsoluteFill>
  );
};
