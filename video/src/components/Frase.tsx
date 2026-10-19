import React from 'react';
import { interpolate } from 'remotion';
import { FUENTE } from '../theme';

interface Props {
  /** Texto con **resaltado** marcado en negrita. */
  texto: string;
  acento: string;
  color?: string;
  tamano?: number;
  peso?: number;
  /** 0 → 1: avance del subrayado animado bajo las palabras resaltadas. */
  avanceSubrayado?: number;
  /** 0 → 1: cuántas palabras se han revelado (para el rebote palabra por palabra). */
  palabrasVisibles?: number;
  style?: React.CSSProperties;
}

interface Segmento {
  texto: string;
  resaltado: boolean;
}

export const partir = (texto: string): Segmento[] =>
  texto
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map(parte =>
      parte.startsWith('**') && parte.endsWith('**')
        ? { texto: parte.slice(2, -2), resaltado: true }
        : { texto: parte, resaltado: false },
    );

export const Frase: React.FC<Props> = ({
  texto,
  acento,
  color = '#0B0D12',
  tamano = 96,
  peso = 700,
  avanceSubrayado = 1,
  palabrasVisibles,
  style,
}) => {
  const segmentos = partir(texto);

  // Se cuentan las palabras de toda la frase para el revelado secuencial.
  let indice = -1;
  const totalPalabras = segmentos.reduce(
    (suma, s) => suma + s.texto.split(/(\s+)/).filter(p => p.trim()).length,
    0,
  );

  return (
    <div
      style={{
        fontFamily: FUENTE,
        fontSize: tamano,
        fontWeight: peso,
        color,
        letterSpacing: '-0.02em',
        lineHeight: 1.1,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'baseline',
        ...style,
      }}
    >
      {segmentos.map((segmento, i) => (
        <span key={i} style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'baseline' }}>
          {segmento.texto.split(/(\s+)/).map((parte, j) => {
            if (!parte.trim()) return <span key={j}>&nbsp;</span>;
            indice += 1;
            const propio = indice;

            let opacidad = 1;
            let desplazamiento = 0;
            if (palabrasVisibles !== undefined) {
              const avance = interpolate(
                palabrasVisibles * totalPalabras,
                [propio, propio + 1],
                [0, 1],
                { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
              );
              opacidad = avance;
              desplazamiento = (1 - avance) * 28;
            }

            return (
              <span
                key={j}
                style={{
                  position: 'relative',
                  display: 'inline-block',
                  color: segmento.resaltado ? acento : undefined,
                  opacity: opacidad,
                  transform: `translateY(${desplazamiento}px)`,
                }}
              >
                {parte}
                {segmento.resaltado && (
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      bottom: -tamano * 0.14,
                      height: Math.max(4, tamano * 0.07),
                      width: `${Math.min(1, avanceSubrayado) * 100}%`,
                      background: acento,
                      borderRadius: 999,
                    }}
                  />
                )}
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
};
