import { PacienteBeneficiario, ResultadoDerechos } from '../../../core/models/persona.model';
import { beneficiarioConDerecho, pareceDocumento, tituloVeredicto } from './verificar-derechos.util';

const beneficiario = (extra: object = {}): PacienteBeneficiario => ({
  id: 2, rol: 'BENEFICIARIO', estadoRelacion: 'VALIDADA', fechaExtincion: null, vencidoPorEdad: false,
  derechos: { vigente: true, motivo: '', estadoIdentidad: null, estadoAfiliacion: 'ACTIVA' }, ...extra,
} as PacienteBeneficiario);

const enCesantia = { vigente: true, enCesantia: true, motivo: '', estadoIdentidad: null, estadoAfiliacion: 'INACTIVA' };

describe('Vigencia de derechos', () => {
  ['1234567', '1234567-1A', 'CI 1234567', 'AB123456'].forEach(termino =>
    it(`trata "${termino}" como documento`, () => expect(pareceDocumento(termino)).toBeTrue()));

  ['92-0911-QAA', '1992-0911-QAA', '92-0911', 'Ana Quispe', 'QUISPE'].forEach(termino =>
    it(`trata "${termino}" como matrícula o nombre`, () => expect(pareceDocumento(termino)).toBeFalse()));

  it('cubre al beneficiario con vínculo abierto y derechos vigentes', () => {
    expect(beneficiarioConDerecho(beneficiario())).toBeTrue();
  });

  it('no cubre si venció por edad o si el titular no tiene derechos', () => {
    expect(beneficiarioConDerecho(beneficiario({ vencidoPorEdad: true }))).toBeFalse();
    expect(beneficiarioConDerecho(beneficiario({
      derechos: { vigente: false, motivo: '', estadoIdentidad: null, estadoAfiliacion: 'INACTIVA' },
    }))).toBeFalse();
  });

  it('un vínculo cerrado sólo cubre por la cesantía heredada', () => {
    const cerrado = { fechaExtincion: '2026-01-01', estadoRelacion: 'TERMINADA' };
    expect(beneficiarioConDerecho(beneficiario(cerrado))).toBeFalse();
    expect(beneficiarioConDerecho(beneficiario({ ...cerrado, derechos: enCesantia }))).toBeTrue();
    expect(beneficiarioConDerecho(beneficiario({ ...cerrado, rol: 'TITULAR', derechos: enCesantia }))).toBeFalse();
  });

  it('distingue la baja de quien no tiene cobertura', () => {
    const resultado = (vigente: boolean, fechaBaja: string | null) =>
      ({ derechos: { vigente }, paciente: { afiliacionActual: { fechaBaja } } }) as ResultadoDerechos;
    expect(tituloVeredicto(resultado(true, null))).toBe('TIENE DERECHO');
    // En cesantía hay fecha de baja, pero todavía se atiende.
    expect(tituloVeredicto(resultado(true, '2026-12-01'))).toBe('TIENE DERECHO');
    expect(tituloVeredicto(resultado(false, '2017-07-31'))).toBe('DADO DE BAJA');
    expect(tituloVeredicto(resultado(false, null))).toBe('SIN DERECHO');
  });
});
