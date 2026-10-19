import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Frase } from '../components/Frase';
import { COLOR, FUENTE } from '../theme';

const CENTROS = [
  { x: 260, y: 760 }, { x: 560, y: 830 }, { x: 860, y: 760 },
  { x: 1060, y: 830 }, { x: 1360, y: 760 }, { x: 1660, y: 830 },
];
const GESTORES = [
  { x: 460, y: 540, hijos: [0, 1] },
  { x: 960, y: 540, hijos: [2, 3] },
  { x: 1460, y: 540, hijos: [4, 5] },
];
const RED = { x: 960, y: 250 };

const Nodo: React.FC<{
  x: number; y: number; etiqueta: string; color: string;
  escala: number; radio?: number; pulso?: number;
}> = ({ x, y, etiqueta, color, escala, radio = 34, pulso = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${escala})`} opacity={escala}>
    {pulso > 0 && (
      <circle r={radio + pulso * 40} fill={color} opacity={0.18 * (1 - pulso)} />
    )}
    <circle r={radio} fill={color} />
    <text
      y={radio + 40}
      textAnchor="middle"
      fill={COLOR.blanco}
      fontSize={28}
      fontWeight={600}
      fontFamily={FUENTE}
    >
      {etiqueta}
    </text>
  </g>
);

/** Escena 4 (28–40 s): centros → entes gestores → Integralia. Sin capturas. */
export const ComoFunciona: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const escalaCentro = (i: number) =>
    spring({ frame: frame - i * 8, fps, config: { damping: 14, mass: 0.6, stiffness: 130 } });

  // 32–36 s (frames 120–240 de la escena): líneas hacia los entes gestores.
  const lineaGestor = (i: number) =>
    interpolate(frame, [120 + i * 12, 150 + i * 12], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
  const escalaGestor = (i: number) =>
    spring({ frame: frame - (132 + i * 12), fps, config: { damping: 14, mass: 0.6, stiffness: 130 } });

  // 36–40 s (frames 240–360): convergencia hacia Integralia, que late.
  const lineaRed = interpolate(frame, [240, 280], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const escalaRed = spring({
    frame: frame - 252,
    fps,
    config: { damping: 13, mass: 0.7, stiffness: 120 },
  });
  const latido = frame > 260 ? ((frame - 260) % 30) / 30 : 0;

  const texto1 = interpolate(frame, [130, 150], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const texto2 = interpolate(frame, [255, 275], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const trazo = (desde: { x: number; y: number }, hasta: { x: number; y: number }, avance: number, color: string) => {
    const largo = Math.hypot(hasta.x - desde.x, hasta.y - desde.y);
    return (
      <line
        x1={desde.x} y1={desde.y} x2={hasta.x} y2={hasta.y}
        stroke={color} strokeWidth={3} strokeLinecap="round"
        strokeDasharray={largo} strokeDashoffset={largo * (1 - avance)}
        opacity={0.75}
      />
    );
  };

  return (
    <AbsoluteFill style={{ background: COLOR.grisOscuro }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {GESTORES.map((gestor, i) =>
          gestor.hijos.map(h => (
            <React.Fragment key={`${i}-${h}`}>
              {trazo(CENTROS[h], gestor, lineaGestor(i), COLOR.rojo)}
            </React.Fragment>
          )),
        )}
        {GESTORES.map((gestor, i) => (
          <React.Fragment key={`red-${i}`}>
            {trazo(gestor, RED, lineaRed, COLOR.verde)}
          </React.Fragment>
        ))}

        {CENTROS.map((centro, i) => (
          <Nodo
            key={i}
            x={centro.x}
            y={centro.y}
            etiqueta="Integra"
            color={COLOR.rojo}
            escala={escalaCentro(i)}
            radio={28}
          />
        ))}
        {GESTORES.map((gestor, i) => (
          <Nodo
            key={`g${i}`}
            x={gestor.x}
            y={gestor.y}
            etiqueta="Ente gestor"
            color={COLOR.amarillo}
            escala={escalaGestor(i)}
            radio={34}
          />
        ))}
        <Nodo
          x={RED.x}
          y={RED.y}
          etiqueta="Integralia"
          color={COLOR.verde}
          escala={escalaRed}
          radio={54}
          pulso={latido}
        />
      </svg>

      <div
        style={{
          position: 'absolute',
          bottom: 72,
          width: '100%',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {frame < 250 ? (
          <div style={{ opacity: texto1 }}>
            <Frase texto="Cada centro, **conectado**." acento={COLOR.rojo} color={COLOR.blanco} tamano={64} />
          </div>
        ) : (
          <div style={{ opacity: texto2 }}>
            <Frase texto="Toda la red, **supervisada**." acento={COLOR.verde} color={COLOR.blanco} tamano={64} />
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
