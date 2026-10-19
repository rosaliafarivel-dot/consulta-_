import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Mockup } from './Mockup';
import { Frase } from './Frase';
import { FUENTE, PALETA, type Acento } from '../theme';
import type { Bloque } from '../timeline';

interface Props {
  bloque: Bloque;
  acento: Acento;
}

/**
 * Un bloque del guion: píldora de rol, mockup con entrada en zoom agresivo
 * (1.6 → 1 con rebote) y zoom suave hacia la zona clave a mitad del bloque.
 * Si el bloque trae varias capturas, se reparten en partes iguales.
 */
export const BloquePantalla: React.FC<Props> = ({ bloque, acento }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { acento: color, texto } = PALETA[acento];

  const porCaptura = bloque.duracion / bloque.capturas.length;
  const indice = Math.min(
    bloque.capturas.length - 1,
    Math.floor(frame / porCaptura),
  );
  const frameLocal = frame - indice * porCaptura;

  // Entrada: escala 1.6 → 1 con rebote, en cada cambio de captura.
  const entrada = spring({
    frame: frameLocal,
    fps,
    config: { damping: 14, mass: 0.7, stiffness: 120 },
  });
  const opacidad = interpolate(frameLocal, [0, 6], [0, 1], {
    extrapolateRight: 'clamp',
  });

  // Push-in suave sobre el mockup completo en la segunda mitad del bloque.
  // Se acerca sin recortar la captura, que de otro modo cortaría la barra lateral.
  const deriva = interpolate(frame, [bloque.duracion * 0.45, bloque.duracion], [1, 1.07], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const escala = interpolate(entrada, [0, 1], [1.6, 1]) * deriva;

  const subrayado = interpolate(frame, [8, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const entradaTexto = spring({
    frame: frame - 4,
    fps,
    config: { damping: 18, mass: 0.6, stiffness: 140 },
  });

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 34,
      }}
    >
      {/* Píldora de rol */}
      <div
        style={{
          fontFamily: FUENTE,
          fontSize: 26,
          fontWeight: 600,
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color,
          border: `2px solid ${color}`,
          borderRadius: 999,
          padding: '12px 32px',
          opacity: entradaTexto,
          transform: `translateY(${(1 - entradaTexto) * -20}px)`,
        }}
      >
        {bloque.rol}
      </div>

      <div style={{ transform: `scale(${escala})`, opacity: opacidad }}>
        <Mockup captura={bloque.capturas[indice]} ancho={1300} />
      </div>

      <div style={{ opacity: entradaTexto, transform: `translateY(${(1 - entradaTexto) * 24}px)` }}>
        <Frase
          texto={bloque.frase}
          acento={color}
          color={texto}
          tamano={78}
          avanceSubrayado={subrayado}
        />
      </div>
    </div>
  );
};
