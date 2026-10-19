import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { Intro } from './scenes/Intro';
import { Problema } from './scenes/Problema';
import { Presentacion } from './scenes/Presentacion';
import { ComoFunciona } from './scenes/ComoFunciona';
import { Capitulos } from './scenes/Capitulos';
import { MontajeModulos } from './scenes/MontajeModulos';
import { Beneficios } from './scenes/Beneficios';
import { Cierre } from './scenes/Cierre';
import { ESCENAS } from './timeline';
import { COLOR } from './theme';

const ORDEN = [
  { clave: 'intro', nombre: '1 · Intro', Componente: Intro },
  { clave: 'problema', nombre: '2 · Problema', Componente: Problema },
  { clave: 'presentacion', nombre: '3 · Presentación', Componente: Presentacion },
  { clave: 'comoFunciona', nombre: '4 · Cómo funciona', Componente: ComoFunciona },
  { clave: 'capitulos', nombre: '5 · Capítulos', Componente: Capitulos },
  { clave: 'montaje', nombre: '6 · Módulos', Componente: MontajeModulos },
  { clave: 'beneficios', nombre: '7 · Beneficios', Componente: Beneficios },
  { clave: 'cierre', nombre: '8 · Cierre', Componente: Cierre },
] as const;

export const Promo: React.FC = () => (
  <AbsoluteFill style={{ background: COLOR.blanco }}>
    {ORDEN.map(({ clave, nombre, Componente }) => {
      const escena = ESCENAS[clave];
      return (
        <Sequence key={clave} from={escena.desde} durationInFrames={escena.duracion} name={nombre}>
          <Componente />
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
