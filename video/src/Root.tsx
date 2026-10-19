import React from 'react';
import { Composition } from 'remotion';
import { loadFont } from '@remotion/google-fonts/Inter';
import { Promo } from './Promo';
import { ALTO, ANCHO, DURACION, FPS } from './theme';

// Misma familia que usa la app (assets/fonts/inter).
loadFont('normal', { weights: ['400', '500', '600', '700', '800'] });

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Promo"
    component={Promo}
    durationInFrames={DURACION}
    fps={FPS}
    width={ANCHO}
    height={ALTO}
  />
);
