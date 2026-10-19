import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { TarjetaCapitulo } from '../components/TarjetaCapitulo';
import { BloquePantalla } from '../components/BloquePantalla';
import { WhipPan } from '../components/WhipPan';
import { PALETA } from '../theme';
import { CAPITULOS, ESCENAS } from '../timeline';

/**
 * Escena 5 (40–150 s). Los frames de timeline.ts son absolutos respecto al
 * video, así que aquí se restan para posicionarlos dentro de la escena.
 */
export const Capitulos: React.FC = () => {
  const origen = ESCENAS.capitulos.desde;

  return (
    <AbsoluteFill>
      {CAPITULOS.map(capitulo => (
        <React.Fragment key={capitulo.numero}>
          <Sequence
            from={capitulo.tarjeta.desde - origen}
            durationInFrames={capitulo.tarjeta.duracion}
            name={`Tarjeta ${capitulo.numero}`}
          >
            <TarjetaCapitulo
              numero={capitulo.numero}
              titulo={capitulo.titulo}
              acento={capitulo.acento}
            />
          </Sequence>

          {capitulo.bloques.map((bloque, i) => (
            <Sequence
              key={bloque.frase}
              from={bloque.desde - origen}
              durationInFrames={bloque.duracion}
              name={`${capitulo.numero} · ${bloque.frase.replace(/\*\*/g, '')}`}
            >
              <AbsoluteFill style={{ background: PALETA[capitulo.acento].fondo }}>
                <WhipPan direccion={i % 2 === 0 ? 1 : -1}>
                  <BloquePantalla bloque={bloque} acento={capitulo.acento} />
                </WhipPan>
              </AbsoluteFill>
            </Sequence>
          ))}
        </React.Fragment>
      ))}
    </AbsoluteFill>
  );
};
