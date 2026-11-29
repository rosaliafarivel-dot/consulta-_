import { numeroALetras } from './numero-a-letras.util';

describe('numeroALetras util', () => {
  it('convierte 2125.60 al formato del ejemplo oficial', () => {
    const res = numeroALetras(2125.60);
    expect(res).toBe('DOS MIL CIENTO VEINTICINCO 60/100 BS.');
  });

  it('convierte 3300.00 (Salario Mínimo Nacional)', () => {
    const res = numeroALetras(3300.00);
    expect(res).toBe('TRES MIL TRESCIENTOS 00/100 BS.');
  });

  it('convierte 0 a CERO 00/100 BS.', () => {
    expect(numeroALetras(0)).toBe('CERO 00/100 BS.');
  });
});
