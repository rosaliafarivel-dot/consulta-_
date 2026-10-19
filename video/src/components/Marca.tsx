import React from 'react';
import { COLOR, FUENTE } from '../theme';

interface Props {
  tamano?: number;
  color?: string;
  /** 0 → 1: trazo del pulso que se dibuja. */
  avanceTrazo?: number;
}

/** Réplica del logotipo del producto: ícono de pulso + wordmark espaciado. */
export const Marca: React.FC<Props> = ({
  tamano = 120,
  color = COLOR.marca,
  avanceTrazo = 1,
}) => {
  const largoTrazo = 200;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: tamano * 0.28 }}>
      <svg
        width={tamano * 1.15}
        height={tamano}
        viewBox="0 0 64 56"
        fill="none"
        style={{ overflow: 'visible' }}
      >
        <path
          d="M2 28 H16 L23 10 L33 46 L41 28 H62"
          stroke={color}
          strokeWidth={5.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={largoTrazo}
          strokeDashoffset={largoTrazo * (1 - avanceTrazo)}
        />
      </svg>
      <span
        style={{
          fontFamily: FUENTE,
          fontSize: tamano * 0.78,
          fontWeight: 700,
          letterSpacing: '0.18em',
          color,
        }}
      >
        INTEGRA
      </span>
    </div>
  );
};
