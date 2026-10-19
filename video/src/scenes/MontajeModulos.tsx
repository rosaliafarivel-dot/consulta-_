import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Frase } from '../components/Frase';
import { COLOR, FUENTE } from '../theme';
import { MOSAICO, ROLES_MONTAJE, TOTAL_MODULOS } from '../timeline';

const COLUMNAS = 5;
const FILAS = 4;
const INICIO_ROLES = 180; // 156 s → frame 180 de la escena

/** Escena 6 (150–162 s): mosaico 5×4, contador a 23 y roles uno por beat. */
export const MontajeModulos: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Una miniatura por beat durante los primeros 6 s.
  const contador = Math.round(
    interpolate(frame, [12, 168], [0, TOTAL_MODULOS], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  const desenfoque = interpolate(frame, [INICIO_ROLES - 12, INICIO_ROLES + 12], [0, 18], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const oscurecer = interpolate(frame, [INICIO_ROLES - 12, INICIO_ROLES + 12], [0.18, 0.72], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const indiceRol = Math.floor((frame - INICIO_ROLES) / 36);
  const acentos = [COLOR.rojo, COLOR.verde, COLOR.amarillo];

  return (
    <AbsoluteFill style={{ background: COLOR.negro }}>
      <AbsoluteFill
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${COLUMNAS}, 1fr)`,
          gridTemplateRows: `repeat(${FILAS}, 1fr)`,
          gap: 12,
          padding: 12,
          filter: desenfoque > 0.4 ? `blur(${desenfoque}px)` : undefined,
        }}
      >
        {MOSAICO.slice(0, COLUMNAS * FILAS).map((captura, i) => {
          const entrada = spring({
            frame: frame - 8 - i * 8,
            fps,
            config: { damping: 16, mass: 0.5, stiffness: 150 },
          });
          return (
            <div
              key={captura}
              style={{
                overflow: 'hidden',
                borderRadius: 10,
                opacity: entrada,
                transform: `scale(${interpolate(entrada, [0, 1], [0.86, 1])})`,
                background: COLOR.lienzo,
              }}
            >
              <Img
                src={staticFile(`capturas/${captura}.png`)}
                style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top left' }}
              />
            </div>
          );
        })}
      </AbsoluteFill>

      <AbsoluteFill style={{ background: COLOR.negro, opacity: oscurecer }} />

      {frame < INICIO_ROLES && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div
            style={{
              fontFamily: FUENTE,
              fontSize: 190,
              fontWeight: 700,
              color: COLOR.blanco,
              letterSpacing: '-0.03em',
              textShadow: '0 12px 60px rgba(0,0,0,0.65)',
            }}
          >
            <span style={{ color: COLOR.amarillo }}>{contador}</span> módulos.
          </div>
        </AbsoluteFill>
      )}

      {frame >= INICIO_ROLES && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Frase
            texto={ROLES_MONTAJE[Math.min(indiceRol, ROLES_MONTAJE.length - 1)]}
            acento={acentos[Math.max(0, indiceRol) % acentos.length]}
            color={COLOR.blanco}
            tamano={126}
          />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
