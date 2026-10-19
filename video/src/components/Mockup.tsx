import React from 'react';
import { Img, staticFile } from 'remotion';

interface Props {
  captura: string;
  ancho: number;
}

/** Mockup de laptop: bisel, pantalla y base. La captura es 16:9. */
export const Mockup: React.FC<Props> = ({ captura, ancho }) => {
  const bisel = ancho * 0.012;
  const anchoPantalla = ancho - bisel * 2;
  const altoPantalla = (anchoPantalla * 9) / 16;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        style={{
          padding: bisel,
          background: 'linear-gradient(160deg, #2A2F3A 0%, #14171E 100%)',
          borderRadius: ancho * 0.022,
          boxShadow: '0 48px 120px rgba(11, 13, 18, 0.38), 0 8px 24px rgba(11, 13, 18, 0.18)',
        }}
      >
        <div
          style={{
            width: anchoPantalla,
            height: altoPantalla,
            overflow: 'hidden',
            borderRadius: ancho * 0.012,
            background: '#F4F6FB',
          }}
        >
          <Img
            src={staticFile(`capturas/${captura}.png`)}
            style={{ width: anchoPantalla, height: altoPantalla, display: 'block' }}
          />
        </div>
      </div>

      {/* Base de la laptop */}
      <div
        style={{
          width: ancho * 1.08,
          height: ancho * 0.016,
          background: 'linear-gradient(180deg, #3A414F 0%, #1B1F27 100%)',
          borderRadius: `0 0 ${ancho * 0.014}px ${ancho * 0.014}px`,
          boxShadow: '0 18px 40px rgba(11, 13, 18, 0.28)',
        }}
      />
    </div>
  );
};
