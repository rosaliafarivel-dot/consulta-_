import React from 'react';
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from 'remotion';
import { Frase } from '../components/Frase';
import { COLOR } from '../theme';
import { PREGUNTAS, REMATE_PROBLEMA } from '../timeline';

const DURACION_PREGUNTA = 60; // 2 s
const INICIO_REMATE = PREGUNTAS.length * DURACION_PREGUNTA; // frame 360 de la escena

const Pregunta: React.FC<{ texto: string; giro: number }> = ({ texto, giro }) => {
  const frame = useCurrentFrame();

  // Corte seco: aparece de golpe en el beat, sin fundido de entrada.
  const sacudida = interpolate(frame, [0, 3, 6, 9, 12], [0, -6, 4, -2, 0], {
    extrapolateRight: 'clamp',
  });
  const subrayado = interpolate(frame, [6, 24], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        transform: `rotate(${giro}deg) translateX(${sacudida}px)`,
      }}
    >
      <Frase
        texto={texto}
        acento={COLOR.rojo}
        color={COLOR.blanco}
        tamano={132}
        avanceSubrayado={subrayado}
        style={{ maxWidth: 1600 }}
      />
    </AbsoluteFill>
  );
};

/** Escena 2 (6–20 s): seis preguntas con corte seco, luego el remate. */
export const Problema: React.FC = () => {
  const frame = useCurrentFrame();

  // A partir del frame 360 las preguntas se amontonan y se barren.
  const barrido = interpolate(frame, [INICIO_REMATE, INICIO_REMATE + 18], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const subrayadoRemate = interpolate(frame, [INICIO_REMATE + 20, INICIO_REMATE + 44], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ background: COLOR.grisOscuro }}>
      {frame < INICIO_REMATE + 18 && (
        <AbsoluteFill
          style={{
            opacity: 1 - barrido,
            transform: `translateX(${-barrido * 900}px) scale(${1 - barrido * 0.15})`,
          }}
        >
          {PREGUNTAS.map((pregunta, i) => (
            <Sequence
              key={pregunta}
              from={i * DURACION_PREGUNTA}
              durationInFrames={DURACION_PREGUNTA}
            >
              <Pregunta texto={pregunta} giro={i % 2 === 0 ? -3 : 3} />
            </Sequence>
          ))}
        </AbsoluteFill>
      )}

      <Sequence from={INICIO_REMATE + 12}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Frase
            texto={REMATE_PROBLEMA}
            acento={COLOR.verde}
            color={COLOR.blanco}
            tamano={140}
            avanceSubrayado={subrayadoRemate}
            style={{ maxWidth: 1600 }}
          />
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};
