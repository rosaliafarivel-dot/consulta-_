import { Especialidad } from '../models/medico.model';
import {
  esMedicinaGeneralEsp,
  especialidadesDestinoPermitidas,
  puedeDerivarAExterno
} from './derivaciones-consulta.util';

describe('derivaciones-consulta.util', () => {
  const mkEsp = (id: number, codigo: string, nombre: string): Especialidad => ({
    spc_id: id,
    spc_codigo: codigo,
    spc_nombre: nombre,
    spc_descripcion: nombre,
    spc_duracion_consulta: 20,
    spc_fichas_virtuales: 5,
    spc_fichas_presenciales: 10,
    spc_activa: true
  });

  const mg = mkEsp(1, 'MG', 'Medicina General');
  const mf = mkEsp(13, 'MF', 'Medicina Familiar');
  const mi = mkEsp(26, 'MI', 'Medicina Interna');
  const gin = mkEsp(3, 'GIN', 'Ginecología');
  const odo = mkEsp(15, 'ODO', 'Odontología');
  const car = mkEsp(4, 'CAR', 'Cardiología');
  const neu = mkEsp(5, 'NEU', 'Neurología');
  const psi = mkEsp(27, 'PSI', 'Psiquiatría');
  const end = mkEsp(9, 'END', 'Endocrinología');
  const todas = [mg, mf, mi, gin, odo, car, neu, psi, end];

  it('impide que Medicina General derive a Consultores Externos o a Neurología', () => {
    expect(esMedicinaGeneralEsp(mg)).toBeTrue();
    expect(puedeDerivarAExterno(mg)).toBeFalse();
    expect(especialidadesDestinoPermitidas(todas, mg, 'EXTERNA')).toEqual([]);

    const internasPermitidas = especialidadesDestinoPermitidas(todas, mg, 'INTERNA').map(e => e.spc_codigo);
    expect(internasPermitidas).toContain('MF');
    expect(internasPermitidas).toContain('MI');
    expect(internasPermitidas).toContain('GIN');
    expect(internasPermitidas).toContain('ODO');
    expect(internasPermitidas).toContain('CAR');
    expect(internasPermitidas).not.toContain('NEU');
    expect(internasPermitidas).not.toContain('PSI');
    expect(internasPermitidas).not.toContain('END');
  });

  it('permite que Medicina Interna y Medicina Familiar deriven a Neurología y Consultores Externos', () => {
    expect(puedeDerivarAExterno(mi)).toBeTrue();
    expect(puedeDerivarAExterno(mf)).toBeTrue();

    const desdeMi = especialidadesDestinoPermitidas(todas, mi, 'INTERNA').map(e => e.spc_codigo);
    expect(desdeMi).toContain('NEU');

    const desdeMfExt = especialidadesDestinoPermitidas(todas, mf, 'EXTERNA').map(e => e.spc_codigo);
    expect(desdeMfExt).toContain('PSI');
    expect(desdeMfExt).toContain('END');
  });
});
