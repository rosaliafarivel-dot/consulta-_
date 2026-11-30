import {
  agruparPorDia, aIso, celdasMes, CitaCalendario, citasDeHora, colorEstado, deIso, desplazar, diasDeSemana,
  esReprogramable, etiquetaEstado, etiquetaHora, filasHorarias, filtrarCitas, hoyIso, inicioSemana, limitar,
  rangoVisible, SIN_FILTROS, sumarDias, sumarMeses, tituloPeriodo,
} from './calendario.util';

/** Aplana semanas → celdas sin `Array.flat` (la `lib` del proyecto es anterior a ES2019). */
const aplanar = <T>(semanas: T[][]): T[] => semanas.reduce<T[]>((acc, s) => acc.concat(s), []);

const cita = (extra: Partial<CitaCalendario> = {}): CitaCalendario => ({
  rsr_fecha: '2026-10-05', rsr_hora: '08:00', rsr_estado: 'confirmada', rsr_medico_id: 1, rsr_especialidad_id: 1,
  rsr_persona_nombre: 'Ana Lopez', rsr_persona_documento: '123', ...extra,
});

describe('calendario.util — fechas locales', () => {
  it('aIso/deIso son inversas y no pasan por UTC', () => {
    expect(aIso(deIso('2026-10-05'))).toBe('2026-10-05');
    // 23:30 local del 30/09 sigue siendo el 30/09 (toISOString daría el 01/10 en UTC-4).
    expect(hoyIso(new Date(2026, 8, 30, 23, 30))).toBe('2026-09-30');
  });

  it('suma días cruzando mes y año', () => {
    expect(sumarDias('2026-10-31', 1)).toBe('2026-11-01');
    expect(sumarDias('2026-01-01', -1)).toBe('2025-12-31');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('suma meses sin desbordar al mes siguiente', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2024-01-31', 1)).toBe('2024-02-29');
    expect(sumarMeses('2026-12-15', 1)).toBe('2027-01-15');
    expect(sumarMeses('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('la semana empieza el lunes', () => {
    expect(inicioSemana('2026-10-05')).toBe('2026-10-05'); // lunes
    expect(inicioSemana('2026-10-11')).toBe('2026-10-05'); // domingo
    expect(inicioSemana('2026-10-07')).toBe('2026-10-05'); // miércoles
    expect(diasDeSemana('2026-10-07')).toEqual([
      '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11',
    ]);
  });
});

describe('calendario.util — mes', () => {
  it('octubre de 2026 ocupa 5 semanas completas desde el lunes 28/09', () => {
    const semanas = celdasMes('2026-10-15', '2026-10-15');
    expect(semanas.length).toBe(5);
    expect(semanas.every(s => s.length === 7)).toBe(true);
    expect(semanas[0][0]).toEqual({ iso: '2026-09-28', dia: 28, delMes: false, esHoy: false });
    expect(semanas[0][3]).toEqual({ iso: '2026-10-01', dia: 1, delMes: true, esHoy: false });
    expect(semanas[4][6].iso).toBe('2026-11-01');
    expect(semanas[4][6].delMes).toBe(false);
  });

  it('marca el día de hoy y solo ese', () => {
    const marcadas = aplanar(celdasMes('2026-10-15', '2026-10-15')).filter(c => c.esHoy);
    expect(marcadas.map(c => c.iso)).toEqual(['2026-10-15']);
  });

  it('un febrero de 28 días que empieza en lunes ocupa exactamente 4 semanas', () => {
    const semanas = celdasMes('2027-02-10');
    expect(semanas.length).toBe(4);
    expect(semanas[0][0].iso).toBe('2027-02-01');
    expect(semanas[3][6].iso).toBe('2027-02-28');
  });

  it('un mes largo puede necesitar 6 semanas', () => {
    expect(celdasMes('2026-08-10').length).toBe(6); // agosto 2026 empieza en sábado
  });

  it('cada día del mes aparece una vez y delMes lo identifica', () => {
    const delMes = aplanar(celdasMes('2026-10-15')).filter(c => c.delMes);
    expect(delMes.length).toBe(31);
  });
});

describe('calendario.util — rango, desplazamiento y título', () => {
  it('rango del mes = de la primera celda a la última', () => {
    expect(rangoVisible('mes', '2026-10-15')).toEqual({ desde: '2026-09-28', hasta: '2026-11-01' });
  });
  it('rango de la semana y del día', () => {
    expect(rangoVisible('semana', '2026-10-07')).toEqual({ desde: '2026-10-05', hasta: '2026-10-11' });
    expect(rangoVisible('dia', '2026-10-07')).toEqual({ desde: '2026-10-07', hasta: '2026-10-07' });
  });

  it('desplaza por vista', () => {
    expect(desplazar('mes', '2026-10-15', 1)).toBe('2026-11-15');
    expect(desplazar('mes', '2026-10-15', -1)).toBe('2026-09-15');
    expect(desplazar('semana', '2026-10-15', 1)).toBe('2026-10-22');
    expect(desplazar('dia', '2026-10-15', -1)).toBe('2026-10-14');
  });

  it('títulos en español', () => {
    expect(tituloPeriodo('mes', '2026-10-15')).toBe('octubre de 2026');
    expect(tituloPeriodo('dia', '2026-10-07')).toBe('miércoles 7 de octubre de 2026');
    expect(tituloPeriodo('semana', '2026-10-07')).toBe('5 oct – 11 oct 2026');
    expect(tituloPeriodo('semana', '2026-12-30')).toBe('28 dic – 3 ene 2027');
  });
});

describe('calendario.util — citas', () => {
  it('agrupa por día y ordena cada día por hora', () => {
    const mapa = agruparPorDia([
      cita({ rsr_hora: '10:00' }), cita({ rsr_hora: '08:30' }), cita({ rsr_fecha: '2026-10-06', rsr_hora: '09:00' }),
    ]);
    expect(mapa.get('2026-10-05')!.map(c => c.rsr_hora)).toEqual(['08:30', '10:00']);
    expect(mapa.get('2026-10-06')!.length).toBe(1);
    expect(mapa.get('2026-10-07')).toBeUndefined();
  });

  it('limitar deja ver N y cuenta el resto para "+N más"', () => {
    expect(limitar([1, 2, 3], 3)).toEqual({ visibles: [1, 2, 3], ocultas: 0 });
    expect(limitar([1, 2, 3, 4, 5], 3)).toEqual({ visibles: [1, 2, 3], ocultas: 2 });
    expect(limitar([], 3)).toEqual({ visibles: [], ocultas: 0 });
  });

  it('las filas horarias cubren 07–18 y se ensanchan si hay citas fuera', () => {
    const base = filasHorarias([]);
    expect(base[0]).toBe(7);
    expect(base[base.length - 1]).toBe(18);
    const ampliado = filasHorarias([cita({ rsr_hora: '06:30' }), cita({ rsr_hora: '20:15' })]);
    expect(ampliado[0]).toBe(6);
    expect(ampliado[ampliado.length - 1]).toBe(20);
  });

  it('una cita de las 08:30 cae en la fila de las 8', () => {
    const dia = [cita({ rsr_hora: '08:30' }), cita({ rsr_hora: '09:00' })];
    expect(citasDeHora(dia, 8).length).toBe(1);
    expect(citasDeHora(dia, 9).length).toBe(1);
    expect(citasDeHora(undefined, 8)).toEqual([]);
    expect(etiquetaHora(8)).toBe('08:00');
  });
});

describe('calendario.util — filtros', () => {
  const citas = [
    cita({ rsr_medico_id: 1, rsr_especialidad_id: 1, rsr_estado: 'confirmada', rsr_persona_nombre: 'María Quispe' }),
    cita({ rsr_medico_id: 2, rsr_especialidad_id: 2, rsr_estado: 'cancelada', rsr_persona_nombre: 'Juan Rojas', rsr_persona_documento: '999' }),
    cita({ rsr_medico_id: 2, rsr_especialidad_id: 2, rsr_estado: 'confirmada', rsr_persona_nombre: null }),
  ];

  it('sin filtros devuelve todo', () => {
    expect(filtrarCitas(citas, SIN_FILTROS).length).toBe(3);
  });
  it('filtra por médico, especialidad y estado', () => {
    expect(filtrarCitas(citas, { ...SIN_FILTROS, medicoId: 2 }).length).toBe(2);
    expect(filtrarCitas(citas, { ...SIN_FILTROS, especialidadId: 1 }).length).toBe(1);
    expect(filtrarCitas(citas, { ...SIN_FILTROS, estado: 'cancelada' }).length).toBe(1);
  });
  it('busca por paciente sin importar tildes ni mayúsculas', () => {
    expect(filtrarCitas(citas, { ...SIN_FILTROS, texto: 'maria' }).length).toBe(1);
    expect(filtrarCitas(citas, { ...SIN_FILTROS, texto: 'QUISPE' }).length).toBe(1);
  });
  it('busca por documento y por nombre del médico', () => {
    expect(filtrarCitas(citas, { ...SIN_FILTROS, texto: '999' }).length).toBe(1);
    expect(filtrarCitas(citas, { ...SIN_FILTROS, texto: 'perez' }, id => (id === 2 ? 'Dr. Pérez' : '')).length).toBe(2);
  });
  it('una cita sin nombre de paciente no rompe la búsqueda', () => {
    expect(() => filtrarCitas(citas, { ...SIN_FILTROS, texto: 'x' })).not.toThrow();
  });
  it('combina filtros', () => {
    expect(filtrarCitas(citas, { ...SIN_FILTROS, medicoId: 2, estado: 'confirmada' }).length).toBe(1);
  });
});

describe('calendario.util — estados', () => {
  it('color y etiqueta por estado', () => {
    expect(colorEstado('confirmada')).toBe('primary');
    expect(colorEstado('cancelada')).toBe('danger');
    expect(colorEstado('raro')).toBe('medium');
    expect(etiquetaEstado('no_asistio')).toBe('No asistió');
    expect(etiquetaEstado('raro')).toBe('raro');
  });
  it('solo pendiente y confirmada se reprograman', () => {
    expect(esReprogramable('pendiente')).toBe(true);
    expect(esReprogramable('confirmada')).toBe(true);
    ['atendida', 'cancelada', 'no_asistio'].forEach(e => expect(esReprogramable(e)).toBe(false));
  });
});
