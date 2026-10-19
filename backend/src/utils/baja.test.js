const {
  CAUSALES, CAUSALES_ELEGIBLES, PLAZO_REPORTE_DIAS, MESES_COTIZADOS_MINIMOS,
  evaluarPlazo, calcularCesantia, enCesantia, requisitosFaltantes,
  evaluarLimiteEdad, sumarMeses,
} = require('./baja');

const iso = (d) => d.toISOString().slice(0, 10);

describe('plazo de 30 días para reportar', () => {
  it('dentro del plazo no marca atraso', () => {
    const r = evaluarPlazo('2026-09-01', '2026-09-20');
    expect(r.diasTranscurridos).toBe(19);
    expect(r.fueraDePlazo).toBe(false);
    expect(r.diasDeAtraso).toBe(0);
  });

  it('justo en el día 30 todavía está en plazo', () => {
    expect(evaluarPlazo('2026-09-01', '2026-10-01').fueraDePlazo).toBe(false);
  });

  it('al día 31 ya está fuera de plazo y cuenta el atraso', () => {
    const r = evaluarPlazo('2026-09-01', '2026-10-02');
    expect(r.fueraDePlazo).toBe(true);
    expect(r.diasDeAtraso).toBe(1);
  });

  it('el plazo que informa es el de la norma', () => {
    expect(evaluarPlazo('2026-09-01', '2026-09-02').plazoDias).toBe(PLAZO_REPORTE_DIAS);
  });
});

describe('cesantía', () => {
  it('corre dos meses desde el último día cubierto', () => {
    expect(iso(calcularCesantia('2026-09-15', 12))).toBe('2026-11-15');
  });

  it('no se concede sin los meses cotizados mínimos', () => {
    expect(calcularCesantia('2026-09-15', MESES_COTIZADOS_MINIMOS - 1)).toBeNull();
    expect(calcularCesantia('2026-09-15', 0)).toBeNull();
    expect(calcularCesantia('2026-09-15', null)).toBeNull();
  });

  it('se concede justo en el mínimo', () => {
    expect(calcularCesantia('2026-09-15', MESES_COTIZADOS_MINIMOS)).not.toBeNull();
  });

  it('un día que no existe en el mes destino cae al último, no salta de mes', () => {
    expect(iso(sumarMeses('2026-12-31', 2))).toBe('2027-02-28');
  });

  it('cubre hasta el último día inclusive', () => {
    expect(enCesantia('2026-11-15', new Date('2026-11-15'))).toBe(true);
    expect(enCesantia('2026-11-15', new Date('2026-11-16'))).toBe(false);
    expect(enCesantia(null, new Date('2026-11-15'))).toBe(false);
  });
});

describe('requisitos documentales', () => {
  it('una renuncia sin AVC-04 ni carta queda incompleta', () => {
    expect(requisitosFaltantes('RENUNCIA', [])).toEqual(['AVC_04', 'CARTA_RENUNCIA']);
  });

  it('con los obligatorios presentados no falta nada', () => {
    expect(requisitosFaltantes('RENUNCIA', ['AVC_04', 'CARTA_RENUNCIA'])).toEqual([]);
  });

  it('los documentos opcionales no bloquean', () => {
    const faltan = requisitosFaltantes('RENUNCIA', ['AVC_04', 'CARTA_RENUNCIA']);
    expect(faltan).not.toContain('CARNET_ASEGURADO');
  });

  it('el divorcio exige la sentencia', () => {
    expect(requisitosFaltantes('DIVORCIO', [])).toEqual(['SENTENCIA_DIVORCIO']);
  });

  it('el límite de edad no exige documentos', () => {
    expect(requisitosFaltantes('LIMITE_EDAD', [])).toEqual([]);
  });

  it('el arrastre no es una causal elegible: la genera el sistema', () => {
    expect(CAUSALES_ELEGIBLES).not.toContain('ARRASTRE_TITULAR');
    expect(CAUSALES.ARRASTRE_TITULAR.automatica).toBe(true);
  });
});

describe('límite de edad de los hijos', () => {
  const hoy = new Date('2026-09-28');
  const hijo = (fechaNacimiento, prorroga = null) => evaluarLimiteEdad(
    { parentesco: 'HIJO', fechaNacimiento, prorrogaEstudiosHasta: prorroga }, hoy,
  );

  it('un hijo de 17 no vence ni está por vencer', () => {
    const r = hijo('2009-05-10');
    expect(r.vencido).toBe(false);
    expect(r.porVencer).toBe(false);
  });

  it('cumplidos los 19 sin estudios, vencido', () => {
    expect(hijo('2007-05-10').vencido).toBe(true);
  });

  it('a punto de cumplir 19 avisa antes', () => {
    const r = hijo('2007-10-15');
    expect(r.vencido).toBe(false);
    expect(r.porVencer).toBe(true);
    expect(r.fechaLimite).toBe('2026-10-15');
  });

  it('con prórroga vigente se extiende, y el límite pasa a ser los 25', () => {
    const r = hijo('2007-05-10', '2027-03-01');
    expect(r.vencido).toBe(false);
    expect(r.prorrogaVigente).toBe(true);
    expect(r.fechaLimite).toBe('2032-05-10');
  });

  it('una prórroga ya vencida no salva al hijo', () => {
    expect(hijo('2007-05-10', '2026-01-01').vencido).toBe(true);
  });

  it('pasados los 25 vence aunque la prórroga siga vigente', () => {
    const r = hijo('2000-05-10', '2027-03-01');
    expect(r.vencido).toBe(true);
    expect(r.prorrogaVigente).toBe(false);
  });

  it('los otros parentescos no vencen por edad', () => {
    const r = evaluarLimiteEdad({ parentesco: 'CONYUGE', fechaNacimiento: '1960-01-01' }, hoy);
    expect(r.aplica).toBe(false);
    expect(r.vencido).toBe(false);
  });
});
